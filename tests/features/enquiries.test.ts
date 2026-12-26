import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { enquiries, enquiryNotes } from "@/db/schema";
import { assignEnquiry, createEnquiry, enquiryCounts, eraseEnquiry, getEnquiry, listEnquiries, logCall } from "@/features/enquiries/service";
import { addStudent, smallAcademy, type Academy } from "../helpers/academy";
import { testDb } from "../helpers/db";
import { addBranch, addPerson } from "../helpers/people";

let db: Db;
let a: Academy;
const today = "2026-12-25";
beforeAll(async () => { db = await testDb(); });
beforeEach(async () => { a = await smallAcademy(db); });

const asha = () => ({
  branchId: a.branch.id, studentName: "Asha Verma", parentName: "Sunita Verma", phone: "+91 98765-43210",
  classLevel: "Class 10", courseId: null, source: "walk-in" as const, referredBy: "", message: "",
});

describe("a new enquiry", () => {
  it("is stored with a clean number and is due for a call today", async () => {
    const { id } = await createEnquiry(db, a.counsellor, asha(), today);
    const saved = await getEnquiry(db, a.counsellor, id);
    expect(saved).toMatchObject({ phone: "9876543210", status: "new", nextCallOn: today, createdOn: today });
  });
  it("belongs to the counsellor who wrote it, and to nobody when it comes from the website", async () => {
    const typed = await createEnquiry(db, a.counsellor, asha(), today);
    const web = await createEnquiry(db, null, { ...asha(), studentName: "Other Child", source: "website" }, today);
    expect((await getEnquiry(db, a.owner, typed.id)).assignedTo).toBe(a.counsellor.id);
    expect((await getEnquiry(db, a.owner, web.id)).assignedTo).toBeNull();
  });
  it("is added to the open one when the same family asks again", async () => {
    const first = await createEnquiry(db, a.counsellor, asha(), today);
    const again = await createEnquiry(db, null, { ...asha(), studentName: "asha verma ", source: "website", message: "Is there a Sunday batch?" }, today);
    expect(again).toEqual({ id: first.id, already: true });
    const saved = await getEnquiry(db, a.counsellor, first.id);
    expect(saved.notes[0].body).toContain("Is there a Sunday batch?");
  });
  it("tidies the names, and finds the same child again whatever the spaces", async () => {
    const first = await createEnquiry(db, a.counsellor, { ...asha(), studentName: " Asha   Verma ", parentName: "Sunita  Verma" }, today);
    expect(await getEnquiry(db, a.counsellor, first.id)).toMatchObject({ studentName: "Asha Verma", parentName: "Sunita Verma" });
    expect(await createEnquiry(db, a.counsellor, { ...asha(), studentName: "asha\tverma" }, today)).toEqual({ id: first.id, already: true });

    // Names from before they were tidied.
    await db.update(enquiries).set({ studentName: "Asha  Verma " }).where(eq(enquiries.id, first.id));
    expect(await createEnquiry(db, a.counsellor, asha(), today)).toEqual({ id: first.id, already: true });
  });
  it("starts fresh when the earlier one was lost", async () => {
    const first = await createEnquiry(db, a.counsellor, asha(), today);
    await logCall(db, a.counsellor, first.id, { note: "Too far", status: "lost", lostReason: "Too far", nextCallOn: null, demoOn: null }, today);
    expect((await createEnquiry(db, null, asha(), today)).already).toBe(false);
  });
  it("from the website stops at five a day from one number", async () => {
    for (let i = 0; i < 5; i++) await createEnquiry(db, null, { ...asha(), phone: "9876511111", studentName: `Child ${i}` }, today);
    await expect(createEnquiry(db, null, { ...asha(), phone: "9876511111", studentName: "Child 6" }, today))
      .rejects.toThrow("We already have your request. We'll call you soon.");
    await expect(createEnquiry(db, a.counsellor, { ...asha(), phone: "9876511111", studentName: "Child 7" }, today)).resolves.toBeTruthy();
  });
  it("refuses a number that can't be called", async () => {
    await expect(createEnquiry(db, a.counsellor, { ...asha(), phone: "12345" }, today)).rejects.toThrow("Write a 10-digit mobile number.");
  });
});

describe("following up", () => {
  it("keeps the call, the new status and the next date together", async () => {
    const { id } = await createEnquiry(db, a.counsellor, asha(), today);
    await logCall(db, a.counsellor, id, { note: "Wants evening classes", status: "demo", demoOn: "2026-12-28", nextCallOn: "2026-12-27", lostReason: "" }, today);
    const saved = await getEnquiry(db, a.counsellor, id);
    expect(saved).toMatchObject({ status: "demo", demoOn: "2026-12-28", nextCallOn: "2026-12-27" });
    expect(saved.notes[0]).toMatchObject({ body: "Wants evening classes", author: a.counsellor.name });
  });
  it("asks for a date with a demo and a reason with a loss", async () => {
    const { id } = await createEnquiry(db, a.counsellor, asha(), today);
    const call = { note: "Spoke", nextCallOn: null, demoOn: null, lostReason: "" };
    await expect(logCall(db, a.counsellor, id, { ...call, status: "demo" }, today)).rejects.toThrow("Pick the demo class date.");
    await expect(logCall(db, a.counsellor, id, { ...call, status: "demo", demoOn: "2026-12-24" }, today)).rejects.toMatchObject({ message: "The demo class can't be in the past.", field: "demoOn" });
    await expect(logCall(db, a.counsellor, id, { ...call, status: "demo", demoOn: today }, today)).resolves.toBeUndefined();
    // The day of an earlier demo class stays on the record, and isn't in the way of the next call.
    await expect(logCall(db, a.counsellor, id, { ...call, status: "contacted", demoOn: today }, "2026-12-27")).resolves.toBeUndefined();
    expect((await getEnquiry(db, a.counsellor, id)).demoOn).toBe(today);
    await expect(logCall(db, a.counsellor, id, { ...call, status: "lost" }, today)).rejects.toThrow("Write why they didn't join.");
  });
  it("stops asking for calls once an enquiry is lost", async () => {
    const { id } = await createEnquiry(db, a.counsellor, asha(), today);
    await logCall(db, a.counsellor, id, { note: "No", status: "lost", lostReason: "Fees", nextCallOn: "2026-12-30", demoOn: null }, today);
    expect((await getEnquiry(db, a.counsellor, id)).nextCallOn).toBeNull();
  });
  it("won't mark someone joined without an admission", async () => {
    const { id } = await createEnquiry(db, a.counsellor, asha(), today);
    await expect(logCall(db, a.counsellor, id, { note: "x", status: "joined", nextCallOn: null, demoOn: null, lostReason: "" }, today))
      .rejects.toThrow("Use Admit to turn this enquiry into a student.");
  });
  it("doesn't undo what a colleague did while the call was being saved", async () => {
    const { id } = await createEnquiry(db, a.counsellor, asha(), today);
    const call = { note: "Sunita will think about it", status: "contacted" as const, nextCallOn: null, demoOn: null, lostReason: "" };
    const meanwhile = (change: () => PromiseLike<unknown>): Db => Object.assign(Object.create(db), {
      transaction: async (work: Parameters<Db["transaction"]>[0]) => { await change(); return db.transaction(work); },
    });
    const admitted = meanwhile(() => db.update(enquiries).set({ status: "joined" }).where(eq(enquiries.id, id)));
    await expect(logCall(admitted, a.counsellor, id, call, today)).rejects.toThrow("This student has already joined.");

    await db.update(enquiries).set({ status: "lost" }).where(eq(enquiries.id, id));
    const removed = meanwhile(() => eraseEnquiry(db, a.owner, id));
    await expect(logCall(removed, a.counsellor, id, call, today)).rejects.toThrow("This family's details were removed.");
    expect(await getEnquiry(db, a.counsellor, id)).toMatchObject({ studentName: "Removed", status: "lost", notes: [] });
  });
});

describe("a family that only asked and wants to be forgotten", () => {
  const lose = (id: number) => logCall(db, a.counsellor, id, { note: "Too far for them", status: "lost", lostReason: "Too far", nextCallOn: null, demoOn: null }, today);

  it("leaves nothing behind but a row without a name, which still counts", async () => {
    const zoya = { ...asha(), studentName: "Zoya Fernandes", parentName: "Glenda Fernandes", phone: "9811122233", referredBy: "Rita Pinto", message: "Call Glenda after five" };
    const { id } = await createEnquiry(db, a.counsellor, zoya, today);
    await logCall(db, a.counsellor, id, { note: "Glenda will ask her husband", status: "lost", lostReason: "Glenda is moving to Goa", nextCallOn: null, demoOn: null }, today);
    const counts = await enquiryCounts(db, a.counsellor, today);
    await eraseEnquiry(db, a.owner, id);

    const everything = JSON.stringify([await db.select().from(enquiries), await db.select().from(enquiryNotes)]);
    expect(everything).not.toMatch(/zoya|glenda|fernandes|rita|pinto|9811122233|husband|after five/i);
    expect(await getEnquiry(db, a.counsellor, id)).toMatchObject({ studentName: "Removed", status: "lost", source: "walk-in", classLevel: "Class 10", createdOn: today, notes: [] });
    expect(await enquiryCounts(db, a.counsellor, today)).toEqual(counts);
  });
  it("is done by the owner, after the family said no, and never for one that joined", async () => {
    const { id } = await createEnquiry(db, a.counsellor, asha(), today);
    await expect(eraseEnquiry(db, a.owner, id)).rejects.toThrow("Mark it as not joining first.");
    await lose(id);
    await expect(eraseEnquiry(db, a.manager, id)).rejects.toThrow("You don't have access to this.");
    const { student } = await addStudent(db, a);
    await db.update(enquiries).set({ status: "joined", studentId: student.id }).where(eq(enquiries.id, id));
    await expect(eraseEnquiry(db, a.owner, id)).rejects.toThrow("This family has joined. Remove the student's details instead.");
    expect((await getEnquiry(db, a.counsellor, id)).studentName).toBe("Asha Verma");
  });
  it("can't be called or given to someone afterwards, and asking again starts fresh", async () => {
    const { id } = await createEnquiry(db, a.counsellor, asha(), today);
    await lose(id);
    await eraseEnquiry(db, a.owner, id);
    await expect(logCall(db, a.counsellor, id, { note: "Hello", status: "contacted", lostReason: "", nextCallOn: null, demoOn: null }, today)).rejects.toThrow("This family's details were removed.");
    await expect(assignEnquiry(db, a.counsellor, id, a.counsellor.id)).rejects.toThrow("This family's details were removed.");

    const find = async (search: string) => (await listEnquiries(db, a.counsellor, { view: "all", search }, today)).map((row) => [row.id, row.studentName, row.phone]);
    expect([await find("98765 43210"), await find("Verma")]).toEqual([[], []]);
    expect(await find("removed")).toEqual([[id, "Removed", ""]]);
    expect(await listEnquiries(db, a.counsellor, { view: "due" }, today)).toEqual([]);
    expect(await createEnquiry(db, null, asha(), today)).toMatchObject({ already: false });
  });
});

describe("the list", () => {
  it("puts late calls first and counts what is due", async () => {
    const late = await createEnquiry(db, a.counsellor, { ...asha(), studentName: "Late" }, "2026-12-20");
    await createEnquiry(db, a.counsellor, { ...asha(), studentName: "Today" }, today);
    const later = await createEnquiry(db, a.counsellor, { ...asha(), studentName: "Later" }, today);
    await logCall(db, a.counsellor, later.id, { note: "Call after exams", status: "contacted", nextCallOn: "2027-01-10", demoOn: null, lostReason: "" }, today);

    const list = await listEnquiries(db, a.counsellor, { view: "due" }, today);
    expect(list.map((row) => row.studentName)).toEqual(["Late", "Today"]);
    expect(list[0].id).toBe(late.id);
    expect(await enquiryCounts(db, a.counsellor, today)).toMatchObject({ due: 2, open: 3, joined: 0, lost: 0 });
  });
  it("finds a person by part of a name or number", async () => {
    await createEnquiry(db, a.counsellor, asha(), today);
    expect(await listEnquiries(db, a.counsellor, { view: "all", search: "ash" }, today)).toHaveLength(1);
    for (const search of ["98765 43", "+91 98765 43210", "098765", "98765-432"]) expect(await listEnquiries(db, a.counsellor, { view: "all", search }, today), search).toHaveLength(1);
    expect(await listEnquiries(db, a.counsellor, { view: "all", search: "100%" }, today)).toHaveLength(0);
  });
  it("stays inside the person's branch", async () => {
    const { id } = await createEnquiry(db, a.counsellor, asha(), today);
    const other = await addPerson(db, "counsellor", (await addBranch(db)).id);
    expect(await listEnquiries(db, other, { view: "all" }, today)).toHaveLength(0);
    await expect(getEnquiry(db, other, id)).rejects.toThrow("Not found");
    await expect(listEnquiries(db, a.teacher, { view: "all" }, today)).rejects.toThrow("You don't have access to this.");
  });
});
