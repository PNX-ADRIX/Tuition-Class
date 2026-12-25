import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { saveAttendance } from "@/features/attendance/service";
import { createEnquiry } from "@/features/enquiries/service";
import { cancelPayment, recordPayment } from "@/features/fees/service";
import { classesToMark, ownerNumbers } from "@/features/numbers/service";
import { addSlotRow, addStudent, smallAcademy, type Academy } from "../helpers/academy";
import { testDb } from "../helpers/db";

let db: Db;
let a: Academy;
let s: Awaited<ReturnType<typeof addStudent>>;
const today = "2026-12-25";
beforeAll(async () => { db = await testDb(); });
beforeEach(async () => { a = await smallAcademy(db); s = await addStudent(db, a, { name: "Asha" }); });

const pay = (rupees: number, receivedOn = today) =>
  recordPayment(db, a.accountant, { planId: s.plan.id, amountPaise: rupees * 100, method: "cash", reference: "", receivedOn }, today);

describe("the owner's numbers", () => {
  it("add up money by month, without cancelled receipts", async () => {
    await pay(1000);
    await pay(500, "2026-12-01");
    await pay(700, "2026-11-30");
    const wrong = await pay(300);
    await cancelPayment(db, a.manager, wrong.id, "Typed twice", today);
    const numbers = await ownerNumbers(db, a.manager, today);
    expect(numbers.money).toMatchObject({ todayPaise: 1000_00, monthPaise: 1500_00, overduePaise: 21_800_00, overdueStudents: 1 });
    expect(numbers.money.months.map((m) => [m.month, m.paise / 100])).toEqual([
      ["2026-07", 0], ["2026-08", 0], ["2026-09", 0], ["2026-10", 0], ["2026-11", 700], ["2026-12", 1500],
    ]);
  });
  it("count students who joined and left this month", async () => {
    await addStudent(db, a, { joinedOn: "2026-12-03" });
    const numbers = await ownerNumbers(db, a.manager, today);
    expect(numbers.students).toEqual({ current: 2, joinedThisMonth: 1, leftThisMonth: 0 });
  });
  it("show today's attendance and the last 30 days", async () => {
    const other = await addStudent(db, a);
    await saveAttendance(db, a.teacher, { date: today, key: `s${a.slot.id}`, topic: "", marks: { [s.student.id]: "present", [other.student.id]: "absent" } }, today);
    const { attendance } = await ownerNumbers(db, a.manager, today);
    expect(attendance.today).toMatchObject({ present: 1, absent: 1, percent: 50 });
    expect(attendance.last30.percent).toBe(50);
  });
  it("show where enquiries come from and how many joined", async () => {
    const enquiry = { branchId: a.branch.id, studentName: "New", parentName: "", phone: "9811111111", classLevel: "Class 10", courseId: null, referredBy: "", message: "" };
    await createEnquiry(db, a.counsellor, { ...enquiry, source: "walk-in" }, today);
    await createEnquiry(db, a.counsellor, { ...enquiry, studentName: "Second", source: "walk-in" }, today);
    await createEnquiry(db, null, { ...enquiry, studentName: "Third", source: "website" }, today);
    const { enquiries } = await ownerNumbers(db, a.manager, today);
    expect(enquiries).toMatchObject({ due: 3, newThisMonth: 3, joinedThisMonth: 0 });
    expect(enquiries.sources).toEqual([{ source: "walk-in", total: 2, joined: 0 }, { source: "website", total: 1, joined: 0 }]);
  });
  it("cover one branch for a manager and every branch for the owner", async () => {
    const elsewhere = await smallAcademy(db);
    await addStudent(db, elsewhere);
    expect((await ownerNumbers(db, a.manager, today)).students.current).toBe(1);
    expect((await ownerNumbers(db, a.owner, today)).students.current).toBeGreaterThan(1);
    expect((await ownerNumbers(db, a.owner, today, elsewhere.branch.id)).students.current).toBe(1);
    await expect(ownerNumbers(db, a.manager, today, elsewhere.branch.id)).rejects.toThrow("Not found");
    await expect(ownerNumbers(db, a.accountant, today)).rejects.toThrow("You don't have access to this.");
  });
});

describe("classes nobody marked", () => {
  it("lists yesterday's and today's finished classes, to the teacher and the manager", async () => {
    await addSlotRow(db, { batchId: a.batch.id, subjectId: a.subject.id, teacherId: a.manager.id, weekday: 4 });
    const keys = async (actor = a.manager, time = "18:00") => (await classesToMark(db, actor, { today, time })).map((c) => c.date);
    expect(await keys()).toEqual(["2026-12-24", "2026-12-25"]);
    expect(await keys(a.manager, "16:30")).toEqual(["2026-12-24"]);
    expect(await keys(a.teacher)).toEqual(["2026-12-25"]);
    await saveAttendance(db, a.teacher, { date: today, key: `s${a.slot.id}`, topic: "", marks: { [s.student.id]: "present" } }, today);
    expect(await keys()).toEqual(["2026-12-24"]);
  });
});
