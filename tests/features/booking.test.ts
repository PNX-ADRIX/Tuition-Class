import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { branches, courses, enquiries } from "@/db/schema";
import { getEnquiry, listEnquiries } from "@/features/enquiries/service";
import { bookDemo, type BookingRequest } from "@/features/website/booking";
import { addCourse, smallAcademy, type Academy } from "../helpers/academy";
import { testDb } from "../helpers/db";
import { addBranch } from "../helpers/people";

let db: Db;
let a: Academy;
let phone = 9_400_000_000;
const today = "2026-12-25";
beforeAll(async () => { db = await testDb(); });
beforeEach(async () => {
  // Only this test's branch is open.
  await db.update(branches).set({ active: false });
  a = await smallAcademy(db);
  await db.update(courses).set({ onWebsite: true }).where(eq(courses.id, a.course.id));
});

/** What the form on the website sends. Every family has its own number, because one number may only ask five times a day. */
const request = (values: Partial<BookingRequest> = {}): BookingRequest => ({
  studentName: "Asha Verma", classLevel: "Class 10", parentName: "Sunita Verma", phone: String(++phone), courseId: a.course.id, branchId: a.branch.id, message: "", website: "", ...values,
});
const callList = () => listEnquiries(db, a.counsellor, { view: "due" }, today);

describe("asking for a demo class on the website", () => {
  it("puts the family on the office's call list for today, given to nobody yet", async () => {
    await bookDemo(db, request({ phone: "+91 98765-43210" }), today);
    const list = await callList();
    expect(list).toMatchObject([{
      studentName: "Asha Verma", parentName: "Sunita Verma", phone: "9876543210", classLevel: "Class 10", courseName: a.course.name,
      source: "website", status: "new", nextCallOn: today, createdOn: today, assignedName: null,
    }]);
    expect(await getEnquiry(db, a.counsellor, list[0].id)).toMatchObject({ branchId: a.branch.id, source: "website", nextCallOn: today, assignedTo: null, notes: [] });
  });
  it("passes on what the family wrote to the office", async () => {
    await bookDemo(db, request({ message: "Please call after 6 pm." }), today);
    const [row] = await callList();
    expect((await getEnquiry(db, a.counsellor, row.id)).message).toBe("Please call after 6 pm.");
  });
  it("keeps names in Hindi as the family wrote them", async () => {
    await bookDemo(db, request({ studentName: "आरव शर्मा", parentName: "सुनीता शर्मा", classLevel: "कक्षा 10" }), today);
    expect(await callList()).toMatchObject([{ studentName: "आरव शर्मा", parentName: "सुनीता शर्मा", classLevel: "कक्षा 10" }]);
  });
  it("joins a second request to the first, so the office calls once", async () => {
    const asked = request();
    await bookDemo(db, asked, today);
    await bookDemo(db, { ...asked, studentName: " asha verma ", phone: `+91 ${asked.phone}` }, today);
    const list = await callList();
    expect(list).toHaveLength(1);
    expect((await getEnquiry(db, a.counsellor, list[0].id)).notes).toMatchObject([{ body: "Asked again on the website." }]);
  });
  it("points at a number that can't be right", async () => {
    await expect(bookDemo(db, request({ phone: "12345" }), today)).rejects.toMatchObject({ message: "Write a 10-digit mobile number.", field: "phone" });
  });
  it("takes five requests a day from one number, then says the office will call", async () => {
    const number = request().phone;
    for (const studentName of ["One", "Two", "Three", "Four", "Five"]) await bookDemo(db, request({ studentName, phone: number }), today);
    await expect(bookDemo(db, request({ studentName: "Six", phone: number }), today)).rejects.toThrow("We already have your request. We'll call you soon.");
    expect(await callList()).toHaveLength(5);
  });
});

describe("the branch", () => {
  it("is the only open one when the family wasn't asked to pick", async () => {
    await bookDemo(db, request({ branchId: null }), today);
    const [row] = await callList();
    expect((await getEnquiry(db, a.counsellor, row.id)).branchId).toBe(a.branch.id);
  });
  it("has to be picked when several are open", async () => {
    await addBranch(db);
    await expect(bookDemo(db, request({ branchId: null }), today)).rejects.toMatchObject({ message: "Pick a branch.", field: "branchId" });
    expect(await callList()).toEqual([]);
  });
  it("can't be one that has closed since the page was opened", async () => {
    const open = await addBranch(db);
    await db.update(branches).set({ active: false }).where(eq(branches.id, a.branch.id));
    await expect(bookDemo(db, request(), today)).rejects.toMatchObject({ message: "Pick a branch.", field: "branchId" });
    expect(await listEnquiries(db, a.owner, { view: "all", search: String(phone) }, today)).toEqual([]);
    await expect(bookDemo(db, request({ branchId: open.id }), today)).resolves.toBeUndefined();
  });
  it("sends the family to the phone while none is open", async () => {
    await db.update(branches).set({ active: false });
    const nothingOpen = { message: "We can't take requests here right now. Please call the academy.", field: undefined };
    await expect(bookDemo(db, request({ branchId: null }), today)).rejects.toMatchObject(nothingOpen);
    await expect(bookDemo(db, request(), today)).rejects.toMatchObject(nothingOpen);
  });
});

describe("the course", () => {
  it("may be left open by a family that isn't sure yet", async () => {
    await bookDemo(db, request({ courseId: null }), today);
    expect(await callList()).toMatchObject([{ studentName: "Asha Verma", courseName: null }]);
  });
  it("has to be one the website offers", async () => {
    const hidden = await addCourse(db, { onWebsite: false });
    const stopped = await addCourse(db, { onWebsite: true, active: false });
    for (const courseId of [hidden.id, stopped.id, 999_999]) {
      await expect(bookDemo(db, request({ courseId }), today), String(courseId)).rejects.toMatchObject({ message: "Pick a course from the list.", field: "courseId" });
    }
    expect(await callList()).toEqual([]);
  });
});

describe("a program that fills in every field", () => {
  it("is told nothing, and nothing is saved", async () => {
    const spam = request({ website: "https://cheap-pills.example" });
    await expect(bookDemo(db, spam, today)).resolves.toBeUndefined();
    await expect(bookDemo(db, { ...spam, phone: "12345", branchId: 999_999, courseId: 999_999 }, today)).resolves.toBeUndefined();
    expect(await db.select().from(enquiries).where(eq(enquiries.branchId, a.branch.id))).toEqual([]);
  });
});
