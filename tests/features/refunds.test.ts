import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { settings, users } from "@/db/schema";
import { addCharge, giveDiscount, payRefund, recordPayment, studentFees } from "@/features/fees/service";
import { enrolStudent, markLeft } from "@/features/students/service";
import type { Actor } from "@/lib/permissions";
import { addBatch, addStudent, smallAcademy, type Academy } from "../helpers/academy";
import { testDb } from "../helpers/db";
import { addBranch, addPerson } from "../helpers/people";

let db: Db;
let a: Academy;
let s: Awaited<ReturnType<typeof addStudent>>;
const today = "2026-12-25";
const cash = { method: "cash" as const, reference: "" };
beforeAll(async () => { db = await testDb(); await db.insert(settings).values({}); });
beforeEach(async () => { a = await smallAcademy(db); s = await addStudent(db, a); });

const leave = () => markLeft(db, a.manager, { studentId: s.student.id, leftOn: today, reason: "Moved" }, today);
const newestPlan = async () => (await studentFees(db, a.manager, s.student.id, today))[0];
const join = (actor: Actor, batchId: number, discountPaise = 0) => enrolStudent(db, actor, {
  studentId: s.student.id, batchId, joinedOn: today, discountPaise, discountReason: "Sister studies here", instalments: 1, firstDueOn: today,
}, today);

describe("paying a refund", () => {
  let id: number;
  // The whole fee was paid, and then the student left early.
  beforeEach(async () => {
    await recordPayment(db, a.accountant, { ...cash, planId: s.plan.id, amountPaise: 24_000_00, receivedOn: today }, today);
    await leave();
    id = (await newestPlan()).refunds[0].id;
  });

  it("leaves nothing to pay back, and keeps who paid it and when", async () => {
    await payRefund(db, a.manager, id, cash, today);
    const { ledger, refunds } = await newestPlan();
    expect(ledger.refundDuePaise).toBe(0);
    expect(refunds).toMatchObject([{ method: "cash", paidOn: today, paidBy: a.manager.id }]);
  });
  it("works once", async () => {
    await payRefund(db, a.manager, id, cash, today);
    await expect(payRefund(db, a.owner, id, cash, today)).rejects.toThrow("This refund is already paid.");
  });
  it("is for the owner and the branch's own managers", async () => {
    await expect(payRefund(db, a.accountant, id, cash, today)).rejects.toThrow("You don't have access to this.");
    const stranger = await addPerson(db, "manager", (await addBranch(db)).id);
    await expect(payRefund(db, stranger, id, cash, today)).rejects.toThrow("Not found");
  });
  it("needs a reference for anything but cash", async () => {
    await expect(payRefund(db, a.manager, id, { method: "upi", reference: " " }, today)).rejects.toThrow("Write the UPI reference number.");
  });
});

describe("the fee plan of a student who left", () => {
  beforeEach(leave);

  it("takes no new charge", async () => {
    await expect(addCharge(db, a.accountant, { planId: s.plan.id, kind: "late", note: "", amountPaise: 200_00, dueOn: today }, today))
      .rejects.toThrow("This student has left, so nothing can be added.");
  });
  it("takes no discount", async () => {
    await expect(giveDiscount(db, a.manager, { planId: s.plan.id, amountPaise: 200_00, reason: "Merit" }, today))
      .rejects.toThrow("This student has left, so the fee can't change.");
  });
});

describe("another course, or coming back after leaving", () => {
  it("gets a discount only from a manager", async () => {
    await expect(join(a.counsellor, (await addBatch(db, a.branch.id)).id, 1_000_00)).rejects.toThrow("Ask a manager to give a discount.");
    await leave();
    await expect(join(a.counsellor, a.batch.id, 1_000_00)).rejects.toThrow("Ask a manager to give a discount.");
    await join(a.manager, a.batch.id, 1_000_00);
    expect((await newestPlan()).discountPaise).toBe(1_000_00);
  });
  it("switches the student's sign-in on again", async () => {
    const canSignIn = async () => (await db.select().from(users).where(eq(users.id, s.login.id)))[0].active;
    await leave();
    expect(await canSignIn()).toBe(false);
    await join(a.counsellor, a.batch.id);
    expect(await canSignIn()).toBe(true);
  });
});
