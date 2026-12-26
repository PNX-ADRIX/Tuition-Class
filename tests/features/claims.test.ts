import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { settings } from "@/db/schema";
import { claimPayment, confirmClaim, rejectClaim, waitingClaims } from "@/features/fees/claims";
import { upiLink } from "@/features/fees/upi";
import { cancelPayment, getReceipt, planLedger, recordPayment, studentFees } from "@/features/fees/service";
import { addStudent, smallAcademy, type Academy } from "../helpers/academy";
import { testDb } from "../helpers/db";
import { addBranch, addPerson } from "../helpers/people";

let db: Db;
let a: Academy;
let s: Awaited<ReturnType<typeof addStudent>>;
const today = "2026-12-25";
const rupees = (n: number) => n * 100;
let serial = 100_000_000_000;
const utr = () => String(++serial);
beforeAll(async () => { db = await testDb(); await db.insert(settings).values({ upiId: "academy@upi" }); });
beforeEach(async () => { a = await smallAcademy(db); s = await addStudent(db, a); });

const claim = (values = {}) => ({ planId: s.plan.id, amountPaise: rupees(6000), reference: utr(), ...values });

describe("a parent paying by UPI", () => {
  it("shows as being checked until the office decides", async () => {
    const checking = async () => (await studentFees(db, s.parent, s.student.id, today))[0].checkingPaise / 100;
    const first = await claimPayment(db, s.parent, claim(), today);
    const second = await claimPayment(db, s.parent, claim({ amountPaise: rupees(500) }), today);
    expect(await checking()).toBe(6500);
    await rejectClaim(db, a.accountant, second.id, "Not in our bank statement");
    expect(await checking()).toBe(6000);
    await confirmClaim(db, a.accountant, first.id, today);
    expect(await checking()).toBe(0);
  });
  it("doesn't change the balance until the office confirms, which makes the receipt", async () => {
    const { id } = await claimPayment(db, s.parent, claim(), today);
    expect((await planLedger(db, s.plan.id, today)).balancePaise).toBe(rupees(24000));
    expect((await waitingClaims(db, a.accountant)).map((c) => c.id)).toEqual([id]);

    const payment = await confirmClaim(db, a.accountant, id, today);
    expect(payment.receiptNo).toMatch(/^IA\/2026-27\//);
    expect((await planLedger(db, s.plan.id, today)).balancePaise).toBe(rupees(18000));
    expect(await waitingClaims(db, a.accountant)).toHaveLength(0);
    await expect(confirmClaim(db, a.accountant, id, today)).rejects.toThrow("This payment was already checked.");
  });
  it("can still be confirmed after waiting for months, with the day the parent paid", async () => {
    const { id } = await claimPayment(db, s.parent, claim(), "2026-04-10");
    const payment = await confirmClaim(db, a.accountant, id, today);
    expect(await getReceipt(db, a.accountant, payment.id)).toMatchObject({ receivedOn: "2026-04-10" });
  });
  it("is confirmed once even when two people click together", async () => {
    const { id } = await claimPayment(db, s.parent, claim(), today);
    const results = await Promise.allSettled([confirmClaim(db, a.accountant, id, today), confirmClaim(db, a.manager, id, today)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect((await planLedger(db, s.plan.id, today)).balancePaise).toBe(rupees(18000));
  });
  it("tells the parent why when the office can't find the money, and lets them try again", async () => {
    const input = claim();
    const { id } = await claimPayment(db, s.parent, input, today);
    await expect(rejectClaim(db, a.accountant, id, " ")).rejects.toThrow("Write why, so the parent knows what to do.");
    await rejectClaim(db, a.accountant, id, "Not in our bank statement");
    const [plan] = await studentFees(db, s.parent, s.student.id, today);
    expect(plan.claims[0]).toMatchObject({ status: "rejected", rejectReason: "Not in our bank statement" });
    await expect(claimPayment(db, s.parent, input, today)).resolves.toBeTruthy();
  });
  it("stops being told about a refusal once money came in after it", async () => {
    const news = async (day = today) => (await studentFees(db, s.parent, s.student.id, day))[0].claims.map((row) => row.status);
    const refuse = async () => rejectClaim(db, a.accountant, (await claimPayment(db, s.parent, claim(), today)).id, "Not in our bank statement");
    await refuse();
    expect(await news()).toEqual(["rejected"]);
    const second = await claimPayment(db, s.parent, claim({ amountPaise: rupees(1000) }), today);
    expect(await news()).toEqual(["waiting", "rejected"]);
    await confirmClaim(db, a.accountant, second.id, today);
    expect(await news()).toEqual([]);
    // Paid at the counter instead: on the same day it may have come before the refusal, on a later day it can't.
    await refuse();
    const counter = (receivedOn: string) => recordPayment(db, a.accountant, { planId: s.plan.id, amountPaise: rupees(100), method: "cash", reference: "", receivedOn }, "2026-12-26");
    await counter(today);
    expect(await news()).toEqual(["rejected"]);
    await counter("2026-12-26");
    expect(await news()).toEqual([]);
  });
  it("stops being told about a refusal after a month, or when nothing is owed any more", async () => {
    await rejectClaim(db, a.accountant, (await claimPayment(db, s.parent, claim(), today)).id, "Not in our bank statement");
    const news = async (day: string) => (await studentFees(db, s.parent, s.student.id, day))[0].claims.length;
    expect([await news("2027-01-24"), await news("2027-01-25")]).toEqual([1, 0]);
    await recordPayment(db, a.accountant, { planId: s.plan.id, amountPaise: rupees(24000), method: "cash", reference: "", receivedOn: today }, today);
    expect(await news(today)).toBe(0);
  });
  it("can't use one reference twice, however it is typed", async () => {
    const at = (reference: string) => recordPayment(db, a.accountant, { planId: s.plan.id, amountPaise: rupees(100), method: "upi", reference, receivedOn: today }, today);
    const number = utr();
    const { receiptNo } = await at(number);
    await expect(at(`${number.slice(0, 4)}-${number.slice(4, 8)}-${number.slice(8)}`)).rejects.toThrow(`already on receipt ${receiptNo}`);
    await at("ybl9f3c21");
    await expect(at("YBL/9F3C21")).rejects.toThrow("already on receipt");
    await expect(at(" - ")).rejects.toThrow("Write the UPI reference number.");
  });
  it("needs the 12-digit reference, used only once", async () => {
    await expect(claimPayment(db, s.parent, claim({ reference: "12345" }), today)).rejects.toThrow("Write the 12-digit UPI reference from your payment app.");
    const reference = utr();
    await claimPayment(db, s.parent, claim({ reference }), today);
    await expect(claimPayment(db, s.parent, claim({ reference }), today)).rejects.toThrow("This UPI reference was already sent.");
    const counter = utr();
    await recordPayment(db, a.accountant, { planId: s.plan.id, amountPaise: rupees(100), method: "upi", reference: counter, receivedOn: today }, today);
    await expect(claimPayment(db, s.parent, claim({ reference: counter }), today)).rejects.toThrow("This UPI reference was already sent.");
    const grouped = utr();
    await recordPayment(db, a.accountant, { planId: s.plan.id, amountPaise: rupees(100), method: "upi", reference: `${grouped.slice(0, 4)} ${grouped.slice(4)}`, receivedOn: today }, today);
    await expect(claimPayment(db, s.parent, claim({ reference: grouped }), today)).rejects.toThrow("This UPI reference was already sent.");
  });
  it("can't be for more than what's left after the payments still being checked", async () => {
    await claimPayment(db, s.parent, claim({ amountPaise: rupees(20000) }), today);
    await expect(claimPayment(db, s.parent, claim({ amountPaise: rupees(4001) }), today)).rejects.toThrow("The balance is ₹4,000.");
    await expect(claimPayment(db, s.parent, claim({ amountPaise: 0 }), today)).rejects.toThrow("Write an amount above ₹0.");
  });
  it("is only for your own child, and only checked in the child's branch", async () => {
    const stranger = await addStudent(db, a);
    await expect(claimPayment(db, stranger.parent, claim(), today)).rejects.toThrow("Not found");
    const { id } = await claimPayment(db, s.login, claim(), today);
    const other = await addPerson(db, "accountant", (await addBranch(db)).id);
    expect(await waitingClaims(db, other)).toHaveLength(0);
    await expect(confirmClaim(db, other, id, today)).rejects.toThrow("Not found");
    await expect(rejectClaim(db, a.counsellor, id, "x")).rejects.toThrow("You don't have access to this.");
  });
  it("goes back to the parent when its receipt is cancelled", async () => {
    const { id } = await claimPayment(db, s.parent, claim(), today);
    const payment = await confirmClaim(db, a.accountant, id, today);
    await cancelPayment(db, a.manager, payment.id, "Bank returned it", today);
    const [plan] = await studentFees(db, s.parent, s.student.id, today);
    expect(plan.claims[0].rejectReason).toBe("Receipt cancelled: Bank returned it");
  });
});

describe("the UPI link", () => {
  it("carries the academy, the amount in rupees and what it's for", () => {
    const link = new URL(upiLink({ upiId: "academy@upi", name: "Ingenious Academy" }, { amountPaise: 6_000_50, note: "IA-2026-0001" }));
    expect(link.protocol).toBe("upi:");
    expect(Object.fromEntries(link.searchParams)).toEqual({ pa: "academy@upi", pn: "Ingenious Academy", am: "6000.50", cu: "INR", tn: "IA-2026-0001" });
  });
});
