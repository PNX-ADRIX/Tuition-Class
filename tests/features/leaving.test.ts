import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { enrolments, settings, users } from "@/db/schema";
import { saveBatch } from "@/features/batches/service";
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

describe("the days a fee pays for", () => {
  const second = { discountPaise: 0, discountReason: "", instalments: 1, firstDueOn: "2026-07-01" };
  /** The plans of the student, the newest first. */
  const periods = async () => (await studentFees(db, a.manager, s.student.id, today)).map((plan) => `${plan.startsOn} to ${plan.endsOn}`);
  const correct = (batch: Academy["batch"], dates: { startsOn?: string; endsOn?: string }) => {
    const { branchId, courseId, name, seats, startsOn, endsOn } = { ...batch, ...dates };
    return saveBatch(db, a.manager, batch.id, { branchId, courseId, name, seats, startsOn, endsOn }, today);
  };

  it("follow the batch when its dates are put right", async () => {
    const wrong = await addBatch(db, a.branch.id, { endsOn: "2027-01-31" });
    await enrolStudent(db, a.counsellor, { ...second, studentId: s.student.id, batchId: wrong.id, joinedOn: "2026-07-01" }, today);
    const used = async () => (await leavingPreview(db, a.manager, s.student.id, "2026-12-26"))[1].usedFeePaise;
    // 178 of 215 days, then 178 of 335.
    expect(await used()).toBe(19_869_00);
    await correct(wrong, { endsOn: "2027-05-31" });
    expect(await used()).toBe(12_752_00);
    expect(await periods()).toEqual(["2026-07-01 to 2027-05-31", "2026-04-01 to 2027-03-31"]);
  });
  it("start when the batch starts, or later for a student who joined later", async () => {
    await correct(a.batch, { startsOn: "2026-06-01" });
    expect(await periods()).toEqual(["2026-06-01 to 2027-03-31"]);
    await correct({ ...a.batch, startsOn: "2026-06-01" }, { startsOn: "2026-03-01" });
    expect(await periods()).toEqual(["2026-04-01 to 2027-03-31"]);
  });
  it("go on to the end of the new batch after a move, from the same first day", async () => {
    const longer = await addBatch(db, a.branch.id, { courseId: a.course.id, startsOn: "2026-06-01", endsOn: "2027-05-31" });
    await moveToBatch(db, a.counsellor, { studentId: s.student.id, fromBatchId: a.batch.id, toBatchId: longer.id, onDate: "2026-12-01" });
    expect(await periods()).toEqual(["2026-04-01 to 2027-05-31"]);
    await correct(longer, { startsOn: "2026-05-01", endsOn: "2027-06-30" });
    expect(await periods()).toEqual(["2026-04-01 to 2027-06-30"]);
  });
  it("stay as they were for another year, and for a fee that was settled", async () => {
    const nextYear = await addBatch(db, a.branch.id, { courseId: a.course.id, startsOn: "2027-04-01", endsOn: "2028-03-31" });
    await enrolStudent(db, a.counsellor, { ...second, studentId: s.student.id, batchId: nextYear.id, joinedOn: "2027-04-01" }, today);
    await correct(nextYear, { endsOn: "2028-05-31" });
    expect(await periods()).toEqual(["2027-04-01 to 2028-05-31", "2026-04-01 to 2027-03-31"]);

    const back = await addStudent(db, a);
    await markLeft(db, a.manager, { studentId: back.student.id, leftOn: "2026-10-01", reason: "Moved" }, today);
    await enrolStudent(db, a.counsellor, { ...second, studentId: back.student.id, batchId: a.batch.id, joinedOn: "2026-12-01" }, today);
    await correct(a.batch, { endsOn: "2027-04-30" });
    const plans = await studentFees(db, a.manager, back.student.id, today);
    expect(plans.map((plan) => [plan.startsOn, plan.endsOn, plan.closedOn])).toEqual([["2026-12-01", "2027-04-30", null], ["2026-04-01", "2027-03-31", "2026-10-01"]]);
  });
  it("can't end before a student has joined", async () => {
    const other = await addBatch(db, a.branch.id);
    await enrolStudent(db, a.counsellor, { ...second, studentId: s.student.id, batchId: other.id, joinedOn: "2027-02-01" }, today);
    await expect(correct(other, { endsOn: "2027-01-31" })).rejects.toThrow("1 student joins after this date.");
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

