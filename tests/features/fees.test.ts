import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { feePlans, instalments, refunds, settings } from "@/db/schema";
import { Receipt } from "@/features/fees/receipt";
import {
  addCharge, cancelCharge, cancelPayment, collectedBetween, feesDue, getReceipt, giveDiscount, payRefund, planLedger, recordPayment, studentFees, takingsBetween,
  writeFeeReminders,
} from "@/features/fees/service";
import { listMessages, markSent } from "@/features/messages/service";
import { markLeft } from "@/features/students/service";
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
  it("takes off what was paid back in those days, so the cash drawer can be counted", async () => {
    await recordPayment(db, a.accountant, cash(1000), today);
    await recordPayment(db, a.accountant, cash(500, { method: "bank", reference: "NEFT 1" }), today);
    const wrong = await recordPayment(db, a.accountant, cash(700), today);
    await cancelPayment(db, a.manager, wrong.id, "Typed twice", today);
    const owed = { planId: s.plan.id, dueOn: "2026-12-01" };
    const [back, before] = await db.insert(refunds).values([{ ...owed, amountPaise: rupees(1200) }, { ...owed, amountPaise: rupees(20) }, { ...owed, amountPaise: rupees(50) }]).returning();
    await payRefund(db, a.manager, back.id, { method: "cash", reference: "" }, today);
    await payRefund(db, a.manager, before.id, { method: "cash", reference: "" }, "2026-12-24");
    const list = await takingsBetween(db, a.accountant, { from: today, to: today });
    expect(list.receipts).toHaveLength(3);
    expect(list.refunds).toEqual([expect.objectContaining({ studentName: "Asha", amountPaise: rupees(1200), paidOn: today, method: "cash", givenBy: a.manager.name })]);
    expect(list.collected).toEqual({ totalPaise: rupees(1500), byMethod: { cash: rupees(1000), bank: rupees(500) } });
    expect(list.paidBack).toEqual({ totalPaise: rupees(1200), byMethod: { cash: rupees(1200) } });
    expect(list.remaining).toEqual({ totalPaise: rupees(300), byMethod: { cash: rupees(-200), bank: rupees(500) } });
    const elsewhere = await smallAcademy(db);
    expect((await takingsBetween(db, elsewhere.accountant, { from: today, to: today })).refunds).toEqual([]);
    await expect(takingsBetween(db, a.teacher, { from: today, to: today })).rejects.toThrow("You don't have access to this.");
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
  it("speak about their own course, because another one may still be unpaid", async () => {
    const [jee] = await db.insert(feePlans).values({ studentId: s.student.id, courseId: a.course.id, title: "JEE Main", feePaise: rupees(9000), startsOn: "2026-04-01", endsOn: "2027-03-31" }).returning();
    await db.insert(instalments).values({ planId: jee.id, dueOn: "2026-12-01", amountPaise: rupees(9000) });
    const print = async (paymentId: number, planId: number) => renderToStaticMarkup(createElement(Receipt, {
      receipt: await getReceipt(db, s.parent, paymentId), academy: { name: "Ingenious Academy", phone: "", feePolicy: "" }, balancePaise: (await planLedger(db, planId, today)).balancePaise, today,
    })).replace(/<[^>]*>/g, "");
    const full = await recordPayment(db, a.accountant, cash(9000, { planId: jee.id }), today);
    const part = await recordPayment(db, a.accountant, cash(6000), today);
    expect(await print(full.id, jee.id)).toContain("JEE Main is fully paid.");
    expect(await print(part.id, s.plan.id)).toContain(`On 25 Dec 2026, ₹18,000 is left for ${a.course.name}.`);
    const [first, second] = (await listMessages(db, a.accountant, "waiting")).filter((m) => m.kind === "receipt").map((m) => m.body);
    expect(first).toContain("JEE Main is fully paid.");
    expect(second).toContain(`₹18,000 is left for ${a.course.name}.`);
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

describe("a fee reminder nobody has sent yet", () => {
  const due = "2026-04-01";
  let one: Awaited<ReturnType<typeof addStudent>>;
  beforeEach(async () => {
    one = await addStudent(db, a, { instalments: [6000, 6000] });
    await writeFeeReminders(db, due);
  });
  const own = async (status: "waiting" | "sent" = "waiting") =>
    (await listMessages(db, a.accountant, status)).filter((m) => m.kind === "fee" && m.studentId === one.student.id);
  const asksFor = async (status?: "waiting" | "sent") => (await own(status)).map((m) => m.body.match(/fee of (\S+)/)![1]);
  const pay = (amount: number) => recordPayment(db, a.accountant, cash(amount, { planId: one.plan.id, receivedOn: due }), due);
  const charge = (amount: number, dueOn: string) => addCharge(db, a.accountant, { planId: one.plan.id, kind: "late", note: "", amountPaise: rupees(amount), dueOn }, due);

  it("asks for what is left after a part payment, and for all of it when that receipt is cancelled", async () => {
    expect(await asksFor()).toEqual(["₹6,000"]);
    const part = await pay(2000);
    expect(await asksFor()).toEqual(["₹4,000"]);
    await cancelPayment(db, a.manager, part.id, "Cheque bounced", due);
    expect(await asksFor()).toEqual(["₹6,000"]);
  });
  it("is taken back once that instalment is paid", async () => {
    await pay(6000);
    expect(await asksFor()).toEqual([]);
  });
  it("comes back when the receipt that stopped it is cancelled, unless the student has left", async () => {
    const first = await pay(6000);
    await cancelPayment(db, a.manager, first.id, "Cheque bounced", due);
    expect(await asksFor()).toEqual(["₹6,000"]);
    const second = await pay(6000);
    await markLeft(db, a.manager, { studentId: one.student.id, leftOn: "2026-04-03", reason: "Moved" }, "2026-04-03");
    await cancelPayment(db, a.manager, second.id, "Cheque bounced", "2026-04-03");
    expect(await asksFor()).toEqual([]);
  });
  it("follows a discount, also when nothing of the instalment is left", async () => {
    const less = (amount: number) => giveDiscount(db, a.manager, { planId: one.plan.id, amountPaise: rupees(amount), reason: "Merit" }, due);
    await less(7000);
    expect(await asksFor()).toEqual(["₹5,000"]);
    await less(5000);
    expect(await asksFor()).toEqual([]);
  });
  it("follows a charge that takes the money first because it was due earlier", async () => {
    await pay(1000);
    const { id } = await charge(500, "2026-03-10");
    expect(await asksFor()).toEqual(["₹5,500"]);
    await cancelCharge(db, a.manager, id, "First time", due);
    expect(await asksFor()).toEqual(["₹5,000"]);
  });
  it("for a charge is taken back with the charge", async () => {
    const { id } = await charge(500, due);
    await writeFeeReminders(db, due);
    expect(await asksFor()).toEqual(["₹6,000", "₹500"]);
    await cancelCharge(db, a.manager, id, "First time", due);
    expect(await asksFor()).toEqual(["₹6,000"]);
  });
  it("is taken back when the student leaves", async () => {
    await markLeft(db, a.manager, { studentId: one.student.id, leftOn: "2026-04-03", reason: "Moved" }, "2026-04-03");
    expect(await asksFor()).toEqual([]);
  });
  it("stays as it was once it has gone out", async () => {
    await markSent(db, a.accountant, (await own())[0].id);
    await pay(2000);
    expect(await asksFor("sent")).toEqual(["₹6,000"]);
    expect(await asksFor()).toEqual([]);
  });
});
