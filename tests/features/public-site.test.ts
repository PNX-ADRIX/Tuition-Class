import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { batches, branches, classes, courses, siteResults, teacherProfiles } from "@/db/schema";
import { saveSettings, type SettingsDetails } from "@/features/settings/service";
import { saveTeacherProfile } from "@/features/setup/service";
import { markLeft, moveToBatch } from "@/features/students/service";
import { addExtraClass, addSlot, cancelClass, endSlot } from "@/features/timetable/service";
import { nextClasses, publicSite } from "@/features/website/public";
import { saveResult } from "@/features/website/service";
import { addBatch, addCourse, addSlotRow, addStudent, smallAcademy, type Academy } from "../helpers/academy";
import { testDb } from "../helpers/db";
import { addBranch } from "../helpers/people";

let db: Db;
let a: Academy;
const today = "2026-12-25"; // Friday
beforeAll(async () => { db = await testDb(); });
beforeEach(async () => {
  // The website shows the whole academy, so whatever earlier tests left behind goes off first.
  await db.update(branches).set({ active: false });
  await db.update(courses).set({ onWebsite: false });
  await db.update(teacherProfiles).set({ onWebsite: false });
  await db.update(siteResults).set({ onWebsite: false });
  a = await smallAcademy(db);
  await db.update(courses).set({ onWebsite: true }).where(eq(courses.id, a.course.id));
});

const details = (values: Partial<SettingsDetails> = {}): SettingsDetails => ({
  name: "Ingenious Academy", code: "IA", headline: "Maths and science for Class 9 to 12", about: "", phone: "0755 400 1234", whatsapp: "98765 43210",
  email: "office@academy.example", officeHours: "Monday to Saturday, 9 am to 8 pm", upiId: "academy@upi", gstin: "23AAAAA0000A1Z5",
  reminderDays: [0], refundWithinDays: 7, minimumAge: 14, feePolicy: "", ...values,
});

describe("the academy on its website", () => {
  it("shows its name, how to reach it and its rules", async () => {
    await saveSettings(db, a.owner, details());
    expect(await publicSite(db, today)).toMatchObject({
      name: "Ingenious Academy", headline: "Maths and science for Class 9 to 12", phone: "0755 400 1234", whatsapp: "9876543210",
      email: "office@academy.example", officeHours: "Monday to Saturday, 9 am to 8 pm", refundWithinDays: 7, minimumAge: 14, isSample: false,
    });
  });
  it("splits a long text into paragraphs wherever a line is left empty", async () => {
    // Browsers send a line break as two characters, and people leave spaces on empty lines.
    await saveSettings(db, a.owner, details({
      about: "\r\n  We teach small batches.\r\nEvery test is discussed.\r\n\r\nनया बैच अप्रैल से।\r\n   \r\n\r\n", feePolicy: "Pay by the 5th.\n\n\nUnused fees come back.",
    }));
    const site = await publicSite(db, today);
    expect(site.about).toEqual(["We teach small batches.\r\nEvery test is discussed.", "नया बैच अप्रैल से।"]);
    expect(site.feePolicy).toEqual(["Pay by the 5th.", "Unused fees come back."]);
  });
  it("says whether families can pay by UPI", async () => {
    await saveSettings(db, a.owner, details());
    expect((await publicSite(db, today)).paysByUpi).toBe(true);
    await saveSettings(db, a.owner, details({ upiId: "" }));
    expect((await publicSite(db, today)).paysByUpi).toBe(false);
  });
});

describe("branches on the website", () => {
  it("are the open ones, by name, with their address and phone", async () => {
    await db.update(branches).set({ name: "Station Road", area: "Opposite the station", city: "Bhopal", phone: "9876500001" }).where(eq(branches.id, a.branch.id));
    const main = await addBranch(db, "Main Road");
    await db.insert(branches).values({ name: "Closed branch", active: false });
    expect((await publicSite(db, today)).branches).toEqual([
      { id: main.id, name: "Main Road", area: "", city: "", phone: "" },
      { id: a.branch.id, name: "Station Road", area: "Opposite the station", city: "Bhopal", phone: "9876500001" },
    ]);
  });
});

describe("courses on the website", () => {
  it("are the ones the owner shows, by name, and stay there while they have no batch", async () => {
    await db.update(courses).set({ onWebsite: false });
    const offer = { classLevel: "Class 12", teaches: "Physics, Chemistry, Maths", summary: "Timed papers every week.", months: 10, feePaise: 60_000_00 };
    const neet = await addCourse(db, { ...offer, name: "NEET", onWebsite: true });
    const jee = await addCourse(db, { ...offer, name: "JEE Main", onWebsite: true });
    await addCourse(db, { ...offer, name: "Kept off the website" });
    await addCourse(db, { ...offer, name: "No longer taught", onWebsite: true, active: false });
    expect((await publicSite(db, today)).courses).toEqual([
      { id: jee.id, name: "JEE Main", ...offer, batches: [] },
      { id: neet.id, name: "NEET", ...offer, batches: [] },
    ]);
  });
});

const lesson = () => ({ batchId: a.batch.id, subjectId: a.subject.id, teacherId: a.teacher.id });

describe("batches on the website", () => {
  const shown = async () => (await publicSite(db, today)).courses.flatMap((course) => course.batches);

  it("are listed under their course, by name, with their branch, dates and seats", async () => {
    await db.update(batches).set({ name: "Morning" }).where(eq(batches.id, a.batch.id));
    const second = await addBranch(db);
    const evening = await addBatch(db, second.id, { courseId: a.course.id, name: "Evening", seats: 12, startsOn: "2026-06-01", endsOn: "2027-02-28" });
    const site = await publicSite(db, today);
    expect(site.courses.map((course) => course.id)).toEqual([a.course.id]);
    expect(site.courses[0].batches).toMatchObject([
      { id: evening.id, name: "Evening", branchId: second.id, branchName: second.name, startsOn: "2026-06-01", endsOn: "2027-02-28", seats: 12 },
      { id: a.batch.id, name: "Morning", branchId: a.branch.id, branchName: a.branch.name, startsOn: "2026-04-01", endsOn: "2027-03-31", seats: 30 },
    ]);
  });
  it("stay until their last day is over", async () => {
    await db.update(batches).set({ endsOn: today }).where(eq(batches.id, a.batch.id));
    await addBatch(db, a.branch.id, { courseId: a.course.id, endsOn: "2026-12-24" });
    expect((await shown()).map((batch) => batch.id)).toEqual([a.batch.id]);
  });
  it("go when their branch closes, while the course stays", async () => {
    await db.update(branches).set({ active: false }).where(eq(branches.id, a.branch.id));
    const site = await publicSite(db, today);
    expect(site.branches).toEqual([]);
    expect(site.courses).toMatchObject([{ id: a.course.id, batches: [] }]);
  });
  it("have an open seat again when a student leaves a full one", async () => {
    await db.update(batches).set({ seats: 2 }).where(eq(batches.id, a.batch.id));
    const { student } = await addStudent(db, a);
    await addStudent(db, a);
    expect(await shown()).toMatchObject([{ seats: 2, open: 0 }]);
    await markLeft(db, a.manager, { studentId: student.id, leftOn: today, reason: "Moved to Pune" }, today);
    expect(await shown()).toMatchObject([{ seats: 2, open: 1 }]);
  });
  it("keep a student's seat until the day they move, and hold one in the new batch from now on", async () => {
    const next = await addBatch(db, a.branch.id, { courseId: a.course.id, name: "New batch", seats: 10 });
    const { student } = await addStudent(db, a);
    await moveToBatch(db, a.manager, { studentId: student.id, fromBatchId: a.batch.id, toBatchId: next.id, onDate: "2027-01-04" });
    expect(await shown()).toMatchObject([{ id: a.batch.id, seats: 30, open: 29 }, { id: next.id, seats: 10, open: 9 }]);
  });
  it("never have fewer than no open seats", async () => {
    await addStudent(db, a);
    await addStudent(db, a);
    await db.update(batches).set({ seats: 1 }).where(eq(batches.id, a.batch.id));
    expect(await shown()).toMatchObject([{ seats: 1, open: 0 }]);
  });
  it("show their own weekly times, as a parent reads them", async () => {
    const other = await addBatch(db, a.branch.id, { courseId: a.course.id, name: "Other batch" });
    await addSlotRow(db, { ...lesson(), startTime: "17:00", endTime: "18:00" });
    await addSlotRow(db, { ...lesson(), batchId: other.id, weekday: 6, startTime: "10:00", endTime: "11:30" });
    expect(await shown()).toMatchObject([
      { id: a.batch.id, times: [{ days: "Fri", from: "16:00", to: "18:00" }], weekdays: [5] },
      { id: other.id, times: [{ days: "Sat", from: "10:00", to: "11:30" }], weekdays: [6] },
    ]);
  });
  it("name each day of the week once, in order, for the row of days", async () => {
    await addSlotRow(db, { ...lesson(), startTime: "17:00", endTime: "18:00" });
    await addSlotRow(db, { ...lesson(), weekday: 1 });
    expect(await shown()).toMatchObject([{ weekdays: [1, 5] }]);
  });
  it("list each class of the week with its subject, and nobody's name", async () => {
    await addSlotRow(db, { ...lesson(), weekday: 1, startTime: "17:00", endTime: "18:00" });
    expect((await shown())[0].classes).toEqual([
      { weekday: 1, from: "17:00", to: "18:00", subject: a.subject.name }, { weekday: 5, from: "16:00", to: "17:00", subject: a.subject.name },
    ]);
  });
  it("show the new times on the day the timetable changes", async () => {
    await endSlot(db, a.manager, a.slot.id, today);
    await addSlot(db, a.manager, { ...lesson(), weekday: 6, startTime: "09:00", endTime: "10:00", roomId: null }, today);
    expect(await shown()).toMatchObject([{ times: [{ days: "Sat", from: "09:00", to: "10:00" }] }]);
  });
  it("don't show a class before the first day it runs", async () => {
    await addSlotRow(db, { ...lesson(), weekday: 6, fromDate: "2026-12-26" });
    expect(await shown()).toMatchObject([{ times: [{ days: "Fri", from: "16:00", to: "17:00" }] }]);
  });
  it("that start next month already show the times of their first day", async () => {
    const soon = await addBatch(db, a.branch.id, { courseId: a.course.id, name: "New year batch", startsOn: "2027-01-18", endsOn: "2027-12-31" });
    await addSlot(db, a.manager, { ...lesson(), batchId: soon.id, weekday: 1, startTime: "07:00", endTime: "08:00", roomId: null }, today);
    // Runs today, but will have stopped by the time the batch begins.
    await addSlotRow(db, { ...lesson(), batchId: soon.id, weekday: 2, toDate: "2027-01-17" });
    expect(await shown()).toMatchObject([{ id: a.batch.id }, { id: soon.id, startsOn: "2027-01-18", times: [{ days: "Mon", from: "07:00", to: "08:00" }] }]);
  });
});

describe("people on the website", () => {
  it("are the teachers and results the owner put there", async () => {
    await saveTeacherProfile(db, a.owner, a.teacher.id, { qualification: "M.Sc. Physics", teaches: "Physics", about: "Teaches with models.", onWebsite: true });
    await saveResult(db, a.owner, null, { studentName: "आशा वर्मा", exam: "Class 10 board exam", score: "94%", resultOn: "2026-05-15", consentOn: "2026-05-20", onWebsite: true }, today);
    const site = await publicSite(db, today);
    expect(site.teachers).toEqual([{ name: a.teacher.name, qualification: "M.Sc. Physics", teaches: "Physics", about: "Teaches with models." }]);
    expect(site.results).toEqual([{ studentName: "आशा वर्मा", exam: "Class 10 board exam", score: "94%", resultOn: "2026-05-15" }]);
  });
  it("never include a student, a parent or a teacher who isn't shown, and nothing else the office keeps to itself", async () => {
    await saveSettings(db, a.owner, details({ about: "Small batches.", feePolicy: "Pay by the 5th." }));
    await addStudent(db, a);
    // The whole answer, so anything added to it by accident fails here: the UPI ID, the GST number, a name.
    expect(await publicSite(db, today)).toEqual({
      name: "Ingenious Academy", headline: "Maths and science for Class 9 to 12", about: ["Small batches."], phone: "0755 400 1234", whatsapp: "9876543210",
      email: "office@academy.example", officeHours: "Monday to Saturday, 9 am to 8 pm", paysByUpi: true, refundWithinDays: 7, minimumAge: 14,
      feePolicy: ["Pay by the 5th."], isSample: false, teachers: [], results: [],
      branches: [{ id: a.branch.id, name: a.branch.name, area: "", city: "", phone: "" }],
      courses: [{
        id: a.course.id, name: a.course.name, classLevel: "Class 10", teaches: "", summary: "", months: 12, feePaise: 24_000_00,
        batches: [{
          id: a.batch.id, name: a.batch.name, branchId: a.branch.id, branchName: a.branch.name, startsOn: "2026-04-01", endsOn: "2027-03-31",
          seats: 30, open: 29, times: [{ days: "Fri", from: "16:00", to: "17:00" }], weekdays: [5],
          classes: [{ weekday: 5, from: "16:00", to: "17:00", subject: a.subject.name }],
        }],
      }],
    });
  });
});

describe("the next classes", () => {
  it("are one for each batch, the soonest first, with the seats it has open", async () => {
    const other = await addBatch(db, a.branch.id, { courseId: a.course.id, name: "A batch that meets on Monday", seats: 12 });
    await addSlotRow(db, { ...lesson(), batchId: other.id, weekday: 1, startTime: "07:00", endTime: "08:00" });
    await addSlotRow(db, { ...lesson(), batchId: other.id, weekday: 2 });
    await addStudent(db, a);
    expect(await nextClasses(db, today, "09:00")).toMatchObject([
      { batchName: a.batch.name, date: today, open: 29 }, { batchName: other.name, date: "2026-12-28", from: "07:00", open: 12 },
    ]);
  });
});

describe("the next class", () => {
  const nextClass = async (now: string) => (await nextClasses(db, today, now))[0] ?? null;
  const friday = () => ({ from: "16:00", to: "17:00", subjectName: a.subject.name, batchName: a.batch.name, branchName: a.branch.name, open: 30 });

  it("is the one later today, with its subject, batch and branch but no teacher's name", async () => {
    expect(await nextClass("15:59")).toEqual({ date: today, ...friday() });
  });
  it("moves on to the next one as soon as today's starts, up to a week later", async () => {
    expect(await nextClass("16:00")).toEqual({ date: "2027-01-01", ...friday() });
    await addSlotRow(db, { ...lesson(), weekday: 1, startTime: "07:00", endTime: "08:00" });
    expect(await nextClass("16:00")).toMatchObject({ date: "2026-12-28", from: "07:00" });
  });
  it("skips one that is cancelled for the day, while the weekly times stay", async () => {
    await cancelClass(db, a.manager, { date: today, key: `s${a.slot.id}`, reason: "Teacher is ill" });
    expect(await nextClass("09:00")).toMatchObject({ date: "2027-01-01" });
    expect((await publicSite(db, today)).courses[0].batches[0].times).toEqual([{ days: "Fri", from: "16:00", to: "17:00" }]);
  });
  it("is empty when no class is planned in the next seven days", async () => {
    await endSlot(db, a.manager, a.slot.id, today);
    await addSlotRow(db, { ...lesson(), weekday: 6, fromDate: "2027-01-02" });
    expect(await nextClass("09:00")).toBeNull();
  });
  it("leaves out a course that was switched off or hidden after its batch began", async () => {
    await db.update(courses).set({ active: false }).where(eq(courses.id, a.course.id));
    expect(await nextClass("09:00")).toBeNull();
    expect((await publicSite(db, today)).courses).toEqual([]);
    await db.update(courses).set({ active: true, onWebsite: false }).where(eq(courses.id, a.course.id));
    expect(await nextClass("09:00")).toBeNull();
  });
  it("leaves out a branch that closed", async () => {
    await db.update(branches).set({ active: false }).where(eq(branches.id, a.branch.id));
    expect(await nextClass("09:00")).toBeNull();
  });
  it("follows a class that was moved to another day", async () => {
    await cancelClass(db, a.manager, { date: today, key: `s${a.slot.id}`, reason: "Moved to Sunday" });
    await addExtraClass(db, a.manager, { ...lesson(), date: "2026-12-27", startTime: "10:00", endTime: "11:30", roomId: null });
    expect(await nextClass("09:00")).toEqual({ ...friday(), date: "2026-12-27", from: "10:00", to: "11:30" });
  });
  it("follows a class that was moved to another time that day", async () => {
    await db.insert(classes).values({ ...lesson(), slotId: a.slot.id, onDate: today, startTime: "18:00", endTime: "19:00" });
    expect(await nextClass("16:30")).toEqual({ ...friday(), date: today, from: "18:00", to: "19:00" });
  });
});
