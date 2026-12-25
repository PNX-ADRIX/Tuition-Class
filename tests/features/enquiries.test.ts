import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { createEnquiry, enquiryCounts, getEnquiry, listEnquiries, logCall } from "@/features/enquiries/service";
import { smallAcademy, type Academy } from "../helpers/academy";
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
    expect(await listEnquiries(db, a.counsellor, { view: "all", search: "98765 43" }, today)).toHaveLength(1);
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
