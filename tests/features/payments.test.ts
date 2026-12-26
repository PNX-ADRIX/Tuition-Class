import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { messages, payments, settings } from "@/db/schema";
import { cancelPayment, getReceipt, payRefund, planLedger, recordPayment, studentFees } from "@/features/fees/service";
import { listMessages } from "@/features/messages/service";
import { markLeft } from "@/features/students/service";
import { addStudent, smallAcademy, type Academy } from "../helpers/academy";
import { testDb } from "../helpers/db";
import { addBranch, addPerson } from "../helpers/people";

let db: Db;
let a: Academy;
let s: Awaited<ReturnType<typeof addStudent>>;
const today = "2026-12-25";
const rupees = (n: number) => n * 100;
beforeAll(async () => { db = await testDb(); await db.insert(settings).values({ phone: "0755 000 000" }); });
beforeEach(async () => { a = await smallAcademy(db); s = await addStudent(db, a, { name: "Asha", parentName: "Sunita" }); });

const cash = (amount: number, values = {}) => ({ planId: s.plan.id, amountPaise: rupees(amount), method: "cash" as const, reference: "", receivedOn: today, ...values });

describe("taking a payment", () => {
  it("makes the next receipt in the year and lowers the balance", async () => {
    const first = await recordPayment(db, a.accountant, cash(6000), today);
    const second = await recordPayment(db, a.accountant, cash(1500), today);
    const serial = (no: string) => Number(no.split("/")[2]);
    expect(first.receiptNo).toMatch(/^IA\/2026-27\/\d{4}$/);
    expect(serial(second.receiptNo)).toBe(serial(first.receiptNo) + 1);
    expect((await planLedger(db, s.plan.id, today)).balancePaise).toBe(rupees(16500));
  });
  it("starts a new series on 1 April, by the day the money came in", async () => {
    const april = await recordPayment(db, a.accountant, cash(100, { receivedOn: "2027-04-02" }), "2027-04-02");
    const late = await recordPayment(db, a.accountant, cash(100, { receivedOn: "2027-03-31" }), "2027-04-02");
    expect(april.receiptNo).toBe("IA/2027-28/0001");
    expect(late.receiptNo).toMatch(/^IA\/2026-27\//);
  });
  it("keeps the balance and numbers right when two people take money at the same moment", async () => {
    const results = await Promise.allSettled([1, 2, 3].map(() => recordPayment(db, a.accountant, cash(10000), today)));
    expect(results.map((r) => r.status).sort()).toEqual(["fulfilled", "fulfilled", "rejected"]);
    const rows = await db.select().from(payments).where(eq(payments.planId, s.plan.id));
    expect(new Set(rows.map((r) => r.receiptNo)).size).toBe(2);
    expect((await planLedger(db, s.plan.id, today)).balancePaise).toBe(rupees(4000));
    const next = await recordPayment(db, a.accountant, cash(1), today);
    expect(Number(next.receiptNo.slice(-4))).toBe(Math.max(...rows.map((r) => r.serial)) + 1);
  });
  it("refuses more than the balance, nothing at all, and a date that hasn't come", async () => {
    await expect(recordPayment(db, a.accountant, cash(24001), today)).rejects.toThrow("The balance is ₹24,000. You can't take more than that.");
    await expect(recordPayment(db, a.accountant, cash(0), today)).rejects.toThrow("Write an amount above ₹0.");
    await expect(recordPayment(db, a.accountant, cash(100, { receivedOn: "2026-12-26" }), today)).rejects.toThrow("The payment date can't be in the future.");
  });
  it("refuses a date more than 90 days ago, which is nearly always a mistyped year", async () => {
    await expect(recordPayment(db, a.accountant, cash(100, { receivedOn: "2025-12-25" }), today)).rejects.toMatchObject({ message: "This date is more than 90 days ago. Check the year.", field: "receivedOn" });
    await expect(recordPayment(db, a.accountant, cash(100, { receivedOn: "2026-09-25" }), today)).rejects.toThrow("This date is more than 90 days ago.");
    await expect(recordPayment(db, a.accountant, cash(100, { receivedOn: "2026-09-26" }), today)).resolves.toBeTruthy();
  });
  it("needs a reference for anything but cash, and won't use one UPI reference twice", async () => {
    await expect(recordPayment(db, a.accountant, cash(100, { method: "cheque" }), today)).rejects.toThrow("Write the cheque number.");
    const upi = cash(100, { method: "upi", reference: `4${s.plan.id}00000000001`.slice(0, 12) });
    const { receiptNo } = await recordPayment(db, a.accountant, upi, today);
    await expect(recordPayment(db, a.accountant, upi, today)).rejects.toThrow(`This UPI payment is already on receipt ${receiptNo}.`);
  });
  it("knows a UPI reference again when it's typed in groups, and keeps other references as they are", async () => {
    const number = `5${String(s.plan.id).padStart(11, "0")}`;
    const first = await recordPayment(db, a.accountant, cash(100, { method: "upi", reference: ` ${number.slice(0, 4)} ${number.slice(4, 8)}  ${number.slice(8)} ` }), today);
    await expect(recordPayment(db, a.accountant, cash(100, { method: "upi", reference: number }), today)).rejects.toThrow(`This UPI payment is already on receipt ${first.receiptNo}.`);
    expect((await getReceipt(db, a.accountant, first.id)).reference).toBe(number);
    const cheque = await recordPayment(db, a.accountant, cash(100, { method: "cheque", reference: " SBI 004512 " }), today);
    expect((await getReceipt(db, a.accountant, cheque.id)).reference).toBe("SBI 004512");
  });
  it("writes the parent a WhatsApp message with the new balance", async () => {
    const { receiptNo } = await recordPayment(db, a.accountant, cash(6000), today);
    const [message] = await listMessages(db, a.accountant, "waiting");
    expect(message.body).toContain("Sunita ji");
    expect(message.body).toContain("₹6,000");
    expect(message.body).toContain(receiptNo);
    expect(message.body).toContain("₹18,000");
  });
  it("belongs to people who handle fees in this branch", async () => {
    const other = await addPerson(db, "accountant", (await addBranch(db)).id);
    await expect(recordPayment(db, other, cash(100), today)).rejects.toThrow("Not found");
    await expect(recordPayment(db, a.teacher, cash(100), today)).rejects.toThrow("You don't have access to this.");
    await expect(recordPayment(db, a.counsellor, cash(100), today)).rejects.toThrow("You don't have access to this.");
  });
});

describe("cancelling a receipt", () => {
  it("keeps the receipt and its number, and puts the money back on the balance", async () => {
    const paid = await recordPayment(db, a.accountant, cash(6000), today);
    await cancelPayment(db, a.manager, paid.id, "Cheque bounced", today);
    expect((await planLedger(db, s.plan.id, today)).balancePaise).toBe(rupees(24000));
    expect(await getReceipt(db, a.manager, paid.id)).toMatchObject({ receiptNo: paid.receiptNo, cancelledOn: today, cancelReason: "Cheque bounced" });
    const next = await recordPayment(db, a.accountant, cash(100), today);
    expect(next.receiptNo).not.toBe(paid.receiptNo);
  });
  it("takes back a WhatsApp message that hasn't gone out", async () => {
    const paid = await recordPayment(db, a.accountant, cash(6000), today);
    await cancelPayment(db, a.manager, paid.id, "Wrong student", today);
    const [row] = await db.select().from(messages).where(eq(messages.eventKey, `receipt:${paid.id}`));
    expect(row.status).toBe("withdrawn");
  });
  it("needs a reason and a manager, and works once", async () => {
    const paid = await recordPayment(db, a.accountant, cash(6000), today);
    await expect(cancelPayment(db, a.accountant, paid.id, "x", today)).rejects.toThrow("You don't have access to this.");
    await expect(cancelPayment(db, a.manager, paid.id, "  ", today)).rejects.toThrow("Write why this receipt is cancelled.");
    await cancelPayment(db, a.manager, paid.id, "Typed twice", today);
    await expect(cancelPayment(db, a.manager, paid.id, "Again", today)).rejects.toThrow("This receipt is already cancelled.");
  });
});

describe("paying money back", () => {
  it("keeps its UPI reference without spaces too", async () => {
    await recordPayment(db, a.accountant, cash(24000), today);
    await markLeft(db, a.manager, { studentId: s.student.id, leftOn: today, reason: "Moved" }, today);
    const refunds = async () => (await studentFees(db, a.manager, s.student.id, today))[0].refunds;
    await payRefund(db, a.manager, (await refunds())[0].id, { method: "upi", reference: "7777 8888 9999" }, today);
    expect(await refunds()).toMatchObject([{ paidOn: today, method: "upi", reference: "777788889999" }]);
  });
});
