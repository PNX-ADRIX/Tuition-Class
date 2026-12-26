import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { enrolments, settings, users } from "@/db/schema";
import { claimPayment } from "@/features/fees/claims";
import { planLedger, recordPayment, studentFees } from "@/features/fees/service";
import { enrolStudent, eraseStudent, getStudent, lastDayProblem, leavingPreview, listStudents, markLeft, moveToBatch } from "@/features/students/service";
import { addBatch, addCourse, addStudent, smallAcademy, type Academy } from "../helpers/academy";
import { testDb } from "../helpers/db";

let db: Db;
let a: Academy;
let s: Awaited<ReturnType<typeof addStudent>>;
const today = "2026-12-25";
beforeAll(async () => { db = await testDb(); await db.insert(settings).values({}); });
beforeEach(async () => { a = await smallAcademy(db); s = await addStudent(db, a, { name: "Asha", parentName: "Sunita" }); });

const cash = (rupees: number) => ({ planId: s.plan.id, amountPaise: rupees * 100, method: "cash" as const, reference: "", receivedOn: today });

const names = async (actor = a.counsellor, filter = {}) => (await listStudents(db, actor, { view: "current", ...filter })).map((row) => row.name);

describe("batches a student is in", () => {
  it("moves on a date and keeps the old days", async () => {
    const evening = await addBatch(db, a.branch.id, { courseId: a.course.id, name: `Evening ${a.branch.id}` });
    await moveToBatch(db, a.counsellor, { studentId: s.student.id, fromBatchId: a.batch.id, toBatchId: evening.id, onDate: "2027-01-02" });
    const rows = await db.select().from(enrolments).where(eq(enrolments.studentId, s.student.id));
    expect(rows.map((row) => [row.batchId, row.joinedOn, row.leftOn])).toEqual([[a.batch.id, "2026-04-01", "2027-01-02"], [evening.id, "2027-01-02", null]]);
  });
  it("only moves within the same course, into a batch with a seat", async () => {
    const other = await addBatch(db, a.branch.id);
    const full = await addBatch(db, a.branch.id, { courseId: a.course.id, seats: 1 });
    await addStudent(db, { ...a, batch: full });
    const move = (toBatchId: number) => moveToBatch(db, a.counsellor, { studentId: s.student.id, fromBatchId: a.batch.id, toBatchId, onDate: today });
    await expect(move(other.id)).rejects.toThrow("That batch is for another course.");
    await expect(move(full.id)).rejects.toThrow("is full (1 of 1 seats)");
    await expect(move(a.batch.id)).rejects.toThrow("already in");
  });
  it("doesn't charge twice for the same course", async () => {
    const other = await addBatch(db, a.branch.id, { courseId: a.course.id });
    await expect(enrolStudent(db, a.counsellor, { studentId: s.student.id, batchId: other.id, joinedOn: today, discountPaise: 0, discountReason: "", instalments: 1, firstDueOn: today }, today))
      .rejects.toThrow("Asha already takes this course. Move them to the other batch instead.");
  });
  it("adds a second course with its own fee plan", async () => {
    const crash = await addCourse(db, { feePaise: 5_000_00 });
    const batch = await addBatch(db, a.branch.id, { courseId: crash.id });
    await enrolStudent(db, a.counsellor, { studentId: s.student.id, batchId: batch.id, joinedOn: today, discountPaise: 0, discountReason: "", instalments: 1, firstDueOn: today }, today);
    const plans = await studentFees(db, a.manager, s.student.id, today);
    expect(plans.map((plan) => plan.ledger.payablePaise)).toEqual([5_000_00, 24_000_00]);
  });
});

describe("leaving early", () => {
  it("waits until a UPI payment has been checked", async () => {
    await claimPayment(db, s.parent, { planId: s.plan.id, amountPaise: 6000_00, reference: "300000000001" }, today);
    await expect(markLeft(db, a.manager, { studentId: s.student.id, leftOn: today, reason: "Moved" }, today)).rejects.toThrow("Check this family's waiting UPI payment first.");
  });
  it("can be followed by coming back, with a new fee plan", async () => {
    await markLeft(db, a.manager, { studentId: s.student.id, leftOn: today, reason: "Moved" }, today);
    await enrolStudent(db, a.counsellor, { studentId: s.student.id, batchId: a.batch.id, joinedOn: today, discountPaise: 0, discountReason: "", instalments: 1, firstDueOn: today }, today);
    expect(await names(a.counsellor)).toEqual(["Asha"]);
    expect(await studentFees(db, a.manager, s.student.id, today)).toHaveLength(2);
  });
  it("shows the refund first, then closes the plan and gives a date to pay it by", async () => {
    await recordPayment(db, a.accountant, cash(24000), today);
    // 1 April to 24 December is 268 of 365 days: 24000 * 268 / 365 = 17621.9
    const [preview] = await leavingPreview(db, a.manager, s.student.id, today);
    expect(preview).toMatchObject({ usedFeePaise: 17_621_00, refundPaise: 6_379_00, stillOwedPaise: 0 });

    await markLeft(db, a.manager, { studentId: s.student.id, leftOn: today, reason: "Moved city" }, today);
    const [plan] = await studentFees(db, a.manager, s.student.id, today);
    expect(plan.refunds).toEqual([expect.objectContaining({ amountPaise: 6_379_00, dueOn: "2027-01-04", paidOn: null })]);
    expect(plan.ledger).toMatchObject({ balancePaise: 0, refundDuePaise: 6_379_00 });
    expect(await names(a.counsellor)).toEqual([]);
    expect(await names(a.counsellor, { view: "left" })).toEqual(["Asha"]);
    const [login] = await db.select().from(users).where(eq(users.id, s.login.id));
    expect(login.active).toBe(false);
  });
  it("keeps what the family still owes for the days used", async () => {
    await markLeft(db, a.manager, { studentId: s.student.id, leftOn: today, reason: "Moved city" }, today);
    const ledger = await planLedger(db, s.plan.id, today);
    expect(ledger.balancePaise).toBe(17_621_00);
    expect(ledger.refundDuePaise).toBe(0);
  });
  it("is for managers, once, with a reason", async () => {
    const leave = { studentId: s.student.id, leftOn: today, reason: "Moved" };
    await expect(markLeft(db, a.counsellor, leave, today)).rejects.toThrow("You don't have access to this.");
    await expect(markLeft(db, a.manager, { ...leave, reason: "" }, today)).rejects.toThrow("Write why the student is leaving.");
    await expect(markLeft(db, a.manager, { ...leave, leftOn: "2027-02-01" }, today)).rejects.toThrow("The leaving date can't be in the future.");
    await markLeft(db, a.manager, leave, today);
    await expect(markLeft(db, a.manager, leave, today)).rejects.toThrow("This student has already left.");
  });
});

describe("the last day", () => {
  it("lies between the day they joined and today, and anything else gets a reason", async () => {
    expect(lastDayProblem("2026-04-01", "2026-04-01", today)).toBeNull();
    expect(lastDayProblem("2026-04-01", today, today)).toBeNull();
    expect(lastDayProblem("2026-04-01", "2026-12-26", today)).toBe("The leaving date can't be in the future.");
    expect(lastDayProblem("2027-01-04", today, today)).toBe("The student joins on 4 Jan 2027, and can't be marked as left before that day.");
    const early = "The student joined after this date, on 1 Apr 2026.";
    expect(lastDayProblem("2026-04-01", "2026-03-31", today)).toBe(early);
    await expect(markLeft(db, a.manager, { studentId: s.student.id, leftOn: "2026-03-31", reason: "Moved" }, today)).rejects.toMatchObject({ message: early, field: "leftOn" });
  });
});

describe("erasing a student who left", () => {
  it("removes the person and keeps the money records", async () => {
    await expect(eraseStudent(db, a.owner, s.student.id, today)).rejects.toThrow("Mark the student as left first.");
    await recordPayment(db, a.accountant, cash(17621), today);
    await markLeft(db, a.manager, { studentId: s.student.id, leftOn: today, reason: "Moved" }, today);
    await eraseStudent(db, a.owner, s.student.id, today);
    const record = await getStudent(db, a.owner, s.student.id);
    expect(record).toMatchObject({ name: "Removed student", school: "", dateOfBirth: null });
    expect(record.contact?.guardians).toEqual([]);
    const [parent] = await db.select().from(users).where(eq(users.id, s.parent.id));
    expect(parent).toMatchObject({ name: "Removed", phone: null, active: false });
    expect((await studentFees(db, a.owner, s.student.id, today))[0].payments).toHaveLength(1);
  });
  it("leaves a parent alone while another child still studies here", async () => {
    await addStudent(db, a, { name: "Rohan", parentPhone: s.parentPhone });
    await recordPayment(db, a.accountant, cash(17621), today);
    await markLeft(db, a.manager, { studentId: s.student.id, leftOn: today, reason: "Moved" }, today);
    await eraseStudent(db, a.owner, s.student.id, today);
    const [parent] = await db.select().from(users).where(eq(users.id, s.parent.id));
    expect(parent).toMatchObject({ name: "Sunita", active: true });
  });
  it("waits until money is settled", async () => {
    await markLeft(db, a.manager, { studentId: s.student.id, leftOn: today, reason: "Moved" }, today);
    await expect(eraseStudent(db, a.owner, s.student.id, today)).rejects.toThrow("Settle the fees or refund first.");
    await expect(eraseStudent(db, a.manager, s.student.id, today)).rejects.toThrow("You don't have access to this.");
  });
});

