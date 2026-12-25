import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { settings } from "@/db/schema";
import {
  addCharge, cancelCharge, cancelPayment, collectedBetween, feesDue, getReceipt, giveDiscount, planLedger, recordPayment, studentFees, writeFeeReminders,
} from "@/features/fees/service";
import { listMessages } from "@/features/messages/service";
import { addStudent, smallAcademy, type Academy } from "../helpers/academy";
import { testDb } from "../helpers/db";

let db: Db;
let a: Academy;
let s: Awaited<ReturnType<typeof addStudent>>;
const today = "2026-12-25";
const rupees = (n: number) => n * 100;
beforeAll(async () => { db = await testDb(); await db.insert(settings).values({ phone: "0755 000 000" }); });
beforeEach(async () => { a = await smallAcademy(db); s = await addStudent(db, a, { name: "Asha", parentName: "Sunita" }); });

const cash = (amount: number, values = {}) => ({ planId: s.plan.id, amountPaise: rupees(amount), method: "cash" as const, reference: "", receivedOn: today, ...values });

describe("charges and discounts", () => {
  it("adds a late fee to what is owed, and can cancel it", async () => {
    const { id } = await addCharge(db, a.accountant, { planId: s.plan.id, kind: "late", note: "", amountPaise: rupees(200), dueOn: today }, today);
    expect((await planLedger(db, s.plan.id, today)).balancePaise).toBe(rupees(24200));
    await expect(cancelCharge(db, a.accountant, id, "x", today)).rejects.toThrow("You don't have access to this.");
    await cancelCharge(db, a.manager, id, "First time", today);
    expect((await planLedger(db, s.plan.id, today)).balancePaise).toBe(rupees(24000));
  });
  it("won't cancel a charge that is already paid for", async () => {
    const { id } = await addCharge(db, a.accountant, { planId: s.plan.id, kind: "books", note: "Physics set", amountPaise: rupees(500), dueOn: today }, today);
    await recordPayment(db, a.accountant, cash(24500), today);
    await expect(cancelCharge(db, a.manager, id, "x", today)).rejects.toThrow("This charge is already paid.");
  });
  it("lowers the last instalments when a discount is given later", async () => {
    await recordPayment(db, a.accountant, cash(6000), today);
    await expect(giveDiscount(db, a.accountant, { planId: s.plan.id, amountPaise: rupees(1000), reason: "x" }, today)).rejects.toThrow("You don't have access to this.");
    await giveDiscount(db, a.manager, { planId: s.plan.id, amountPaise: rupees(7000), reason: "Merit" }, today);
    const ledger = await planLedger(db, s.plan.id, today);
    expect(ledger.lines.map((l) => l.amountPaise / 100)).toEqual([6000, 6000, 5000]);
    expect(ledger.balancePaise).toBe(rupees(11000));
    await expect(giveDiscount(db, a.manager, { planId: s.plan.id, amountPaise: rupees(11001), reason: "x" }, today)).rejects.toThrow("The discount is more than the balance.");
  });
});

describe("lists", () => {
  it("shows who owes money, the longest overdue first", async () => {
    const recent = await addStudent(db, a, { name: "Recent" });
    await recordPayment(db, a.accountant, cash(18000, { planId: recent.plan.id }), today);
    const settled = await addStudent(db, a, { name: "Settled" });
    await recordPayment(db, a.accountant, cash(24000, { planId: settled.plan.id }), today);
    const list = await feesDue(db, a.accountant, { view: "overdue" }, today);
    expect(list.map((row) => [row.studentName, row.overduePaise / 100])).toEqual([["Asha", 24000], ["Recent", 6000]]);
    expect(list[0]).toMatchObject({ parentName: "Sunita", daysLate: 268, batchNames: a.batch.name });
    expect(await feesDue(db, a.accountant, { view: "overdue", search: "rec" }, today)).toHaveLength(1);
  });
  it("adds up what came in, by method, without cancelled receipts", async () => {
    await recordPayment(db, a.accountant, cash(1000), today);
    await recordPayment(db, a.accountant, cash(500, { method: "bank", reference: "NEFT 1" }), today);
    const wrong = await recordPayment(db, a.accountant, cash(700), today);
    await cancelPayment(db, a.manager, wrong.id, "Typed twice", today);
    const list = await collectedBetween(db, a.accountant, { from: today, to: today });
    expect(list.totalPaise).toBe(rupees(1500));
    expect(list.byMethod).toEqual({ cash: rupees(1000), bank: rupees(500) });
    expect(list.rows).toHaveLength(3);
  });
  it("shows a student's plans with every receipt", async () => {
    await recordPayment(db, a.accountant, cash(1000), today);
    const [plan] = await studentFees(db, a.accountant, s.student.id, today);
    expect(plan.ledger.balancePaise).toBe(rupees(23000));
    expect(plan.payments).toHaveLength(1);
  });
});

describe("receipts", () => {
  it("keep the GST number they were made with", async () => {
    await db.update(settings).set({ gstin: "23AAAAA0000A1Z5" });
    const paid = await recordPayment(db, a.accountant, cash(1180), today);
    await db.update(settings).set({ gstin: "" });
    const receipt = await getReceipt(db, a.accountant, paid.id);
    expect(receipt.gstin).toBe("23AAAAA0000A1Z5");
    expect(receipt.gst).toEqual({ taxablePaise: rupees(1000), cgstPaise: rupees(90), sgstPaise: rupees(90) });
  });
  it("open for the family they belong to and nobody else's", async () => {
    const paid = await recordPayment(db, a.accountant, cash(1000), today);
    const stranger = await addStudent(db, a);
    expect((await getReceipt(db, s.parent, paid.id)).studentName).toBe("Asha");
    expect((await getReceipt(db, s.login, paid.id)).gst).toBeNull();
    await expect(getReceipt(db, stranger.parent, paid.id)).rejects.toThrow("Not found");
    await expect(getReceipt(db, a.teacher, paid.id)).rejects.toThrow("Not found");
  });
});

describe("fee reminders", () => {
  it("are written once for each date, replace the older one, and stop when the money comes", async () => {
    const one = await addStudent(db, a, { instalments: [1000] });
    const waiting = async (day: string) => {
      await writeFeeReminders(db, day);
      return (await listMessages(db, a.accountant, "waiting")).filter((m) => m.kind === "fee" && m.studentId === one.student.id).map((m) => m.body);
    };
    expect(await waiting("2026-03-29")).toEqual([expect.stringContaining("₹1,000 is due on 1 Apr 2026")]);
    expect(await waiting("2026-03-29")).toHaveLength(1);
    expect(await waiting("2026-04-01")).toEqual([expect.stringContaining("₹1,000 is due today")]);
    expect(await waiting("2026-04-04")).toEqual([expect.stringContaining("₹1,000 was due on 1 Apr 2026")]);
    await recordPayment(db, a.accountant, cash(1000, { planId: one.plan.id, receivedOn: "2026-04-05" }), "2026-04-05");
    expect(await waiting("2026-04-08")).toEqual([]);
  });
});
