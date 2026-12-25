import { describe, expect, it } from "vitest";
import {
  buildLedger, closeInstalments, gstInside, lowerInstalments, monthlyInstalments, openLines, payNext, refundOnLeaving, remindersDue, type LedgerInput,
} from "@/features/fees/ledger";

const today = "2026-12-25";
const rupees = (n: number) => n * 100;

/** Four instalments of ₹6,000: one long past, one last week, one today, one next month. */
const input = (values: Partial<LedgerInput> = {}): LedgerInput => ({
  instalments: [
    { id: 1, dueOn: "2026-11-01", amountPaise: rupees(6000) }, { id: 2, dueOn: "2026-12-18", amountPaise: rupees(6000) },
    { id: 3, dueOn: today, amountPaise: rupees(6000) }, { id: 4, dueOn: "2027-01-20", amountPaise: rupees(6000) },
  ],
  charges: [], payments: [], refunds: [], ...values,
});
const paid = (amount: number, cancelledOn: string | null = null) => ({ amountPaise: rupees(amount), cancelledOn });

describe("buildLedger", () => {
  it("fills the oldest instalment first and says where each one stands", () => {
    const ledger = buildLedger(input({ payments: [paid(6000), paid(2500)] }), today);
    expect(ledger.lines.map((l) => [l.paidPaise / 100, l.leftPaise / 100, l.status, l.daysLate])).toEqual([
      [6000, 0, "paid", 0], [2500, 3500, "overdue", 7], [0, 6000, "today", 0], [0, 6000, "upcoming", 0],
    ]);
    expect(ledger).toMatchObject({ payablePaise: rupees(24000), paidPaise: rupees(8500), balancePaise: rupees(15500), overduePaise: rupees(3500), dueNowPaise: rupees(9500), refundDuePaise: 0 });
    expect(ledger.next?.id).toBe(2);
  });
  it("ignores cancelled payments and cancelled charges", () => {
    const ledger = buildLedger(input({
      payments: [paid(6000), paid(6000, today)],
      charges: [
        { id: 9, dueOn: "2026-12-01", amountPaise: rupees(200), label: "Late fee", cancelledOn: null },
        { id: 10, dueOn: "2026-12-01", amountPaise: rupees(999), label: "Books", cancelledOn: today },
      ],
    }), today);
    expect(ledger.payablePaise).toBe(rupees(24200));
    expect(ledger.balancePaise).toBe(rupees(18200));
    expect(ledger.lines.map((l) => l.label)).toEqual(["Instalment 1", "Late fee", "Instalment 2", "Instalment 3", "Instalment 4"]);
  });
  it("shows a part-paid instalment that isn't due yet", () => {
    const ledger = buildLedger(input({ payments: [paid(18500)] }), today);
    expect(ledger.lines[3]).toMatchObject({ status: "part", leftPaise: rupees(5500) });
    expect(ledger.overduePaise).toBe(0);
  });
  it("has nothing next once everything is paid", () => {
    const ledger = buildLedger(input({ payments: [paid(24000)] }), today);
    expect(ledger.next).toBeNull();
    expect(ledger.balancePaise).toBe(0);
  });
  it("shows money owed back to the family, until it's paid back", () => {
    const closed = { instalments: [{ id: 1, dueOn: "2026-11-01", amountPaise: rupees(6000) }], payments: [paid(10000)] };
    expect(buildLedger(input(closed), today)).toMatchObject({ balancePaise: 0, refundDuePaise: rupees(4000) });
    expect(buildLedger(input({ ...closed, refunds: [{ amountPaise: rupees(4000), paidOn: null }] }), today).refundDuePaise).toBe(rupees(4000));
    expect(buildLedger(input({ ...closed, refunds: [{ amountPaise: rupees(4000), paidOn: today }] }), today).refundDuePaise).toBe(0);
  });
});

describe("instalment plans", () => {
  it("spreads a fee by month and keeps the total exact", () => {
    expect(monthlyInstalments(rupees(10000), 3, "2026-12-31")).toEqual([
      { dueOn: "2026-12-31", amountPaise: rupees(3334) }, { dueOn: "2027-01-31", amountPaise: rupees(3333) }, { dueOn: "2027-02-28", amountPaise: rupees(3333) },
    ]);
  });
  it("has no instalments for a free course and never one of ₹0", () => {
    expect(monthlyInstalments(0, 4, today)).toEqual([]);
    expect(monthlyInstalments(rupees(2), 4, today).map((i) => i.amountPaise)).toEqual([rupees(1), rupees(1)]);
  });
  it("takes a later discount off the last instalments first", () => {
    const list = input().instalments;
    expect(lowerInstalments(list, 0, rupees(7000)).map((i) => [i.id, i.amountPaise / 100])).toEqual([[1, 6000], [2, 6000], [3, 5000]]);
  });
  it("never lowers an instalment below what was already paid into it", () => {
    const list = input().instalments;
    expect(lowerInstalments(list, rupees(20000), rupees(4000)).map((i) => i.amountPaise / 100)).toEqual([6000, 6000, 6000, 2000]);
    expect(() => lowerInstalments(list, rupees(20000), rupees(4001))).toThrow("more than the balance");
  });
});

describe("leaving early", () => {
  const year = { startsOn: "2026-04-01", endsOn: "2027-03-31" };
  it("returns the unused part by days, with the used part rounded down to a rupee", () => {
    // 1 April to 30 June is 91 of 365 days: 24000 * 91 / 365 = 5983.56
    expect(refundOnLeaving({ ...year, leftOn: "2026-07-01", feePaise: rupees(24000), chargesPaise: 0, paidPaise: rupees(12000) }))
      .toEqual({ usedFeePaise: rupees(5983), refundPaise: rupees(6017) });
  });
  it("keeps charges, and never asks for money back from the family", () => {
    expect(refundOnLeaving({ ...year, leftOn: "2026-07-01", feePaise: rupees(24000), chargesPaise: rupees(500), paidPaise: rupees(6000) }))
      .toEqual({ usedFeePaise: rupees(5983), refundPaise: 0 });
  });
  it("returns everything before the course starts and nothing after it ends", () => {
    expect(refundOnLeaving({ ...year, leftOn: "2026-03-20", feePaise: rupees(24000), chargesPaise: 0, paidPaise: rupees(6000) })).toEqual({ usedFeePaise: 0, refundPaise: rupees(6000) });
    expect(refundOnLeaving({ ...year, leftOn: "2027-06-01", feePaise: rupees(24000), chargesPaise: 0, paidPaise: rupees(24000) })).toEqual({ usedFeePaise: rupees(24000), refundPaise: 0 });
  });
  it("cuts the instalments down to the used fee, due by the leaving date", () => {
    expect(closeInstalments(input().instalments, rupees(13000), "2026-12-20")).toEqual([
      { id: 1, dueOn: "2026-11-01", amountPaise: rupees(6000) }, { id: 2, dueOn: "2026-12-18", amountPaise: rupees(6000) }, { id: 3, dueOn: "2026-12-20", amountPaise: rupees(1000) },
    ]);
    expect(closeInstalments(input().instalments, 0, today)).toEqual([]);
  });
});

describe("GST inside an amount", () => {
  it("splits 18% that is already included, to the paisa", () => {
    expect(gstInside(rupees(11800))).toEqual({ taxablePaise: rupees(10000), cgstPaise: rupees(900), sgstPaise: rupees(900) });
    const odd = gstInside(9_999_99);
    expect(odd.taxablePaise + odd.cgstPaise + odd.sgstPaise).toBe(9_999_99);
  });
});

describe("remindersDue", () => {
  const days = [-3, 0, 3, 7];
  const on = (date: string, values: Partial<LedgerInput> = {}) =>
    remindersDue(buildLedger(input({ instalments: [{ id: 7, dueOn: "2026-12-25", amountPaise: rupees(6000) }], ...values }), date).lines, days, date).map((r) => r.offset);

  it("writes one three days before, on the day, and 3 and 7 days after", () => {
    expect([on("2026-12-21"), on("2026-12-22"), on("2026-12-25"), on("2026-12-28"), on("2027-01-01")]).toEqual([[], [-3], [0], [3], [7]]);
  });
  it("catches up after a closed day instead of skipping the reminder", () => {
    expect(on("2026-12-26")).toEqual([0]);
    expect(on("2026-12-29")).toEqual([3]);
  });
  it("stops a week after the last one, and when the instalment is paid", () => {
    expect(on("2027-01-07")).toEqual([7]);
    expect(on("2027-01-08")).toEqual([]);
    expect(on("2026-12-25", { payments: [paid(6000)] })).toEqual([]);
  });
});

describe("payNext", () => {
  const open = (values: Partial<LedgerInput>, checking = 0) => openLines(buildLedger(input(values), today), rupees(checking));
  const amount = (pay: ReturnType<typeof payNext>) => pay && [pay.amountPaise / 100, pay.dueOn];
  const next = (values: Partial<LedgerInput>, checking = 0) => amount(payNext(open(values, checking), today));
  it("is everything due by today, with the oldest date", () => {
    expect(next({})).toEqual([18000, "2026-11-01"]);
    expect(next({ payments: [paid(8500)] })).toEqual([9500, "2026-12-18"]);
  });
  it("is the next instalment when nothing is due yet", () => {
    expect(next({ payments: [paid(18000)] })).toEqual([6000, "2027-01-20"]);
    expect(next({ payments: [paid(20000)] })).toEqual([4000, "2027-01-20"]);
  });
  it("leaves out what the office is still checking", () => {
    expect(next({ payments: [paid(6000)] }, 6000)).toEqual([6000, today]);
    expect(next({ payments: [paid(6000)] }, 12000)).toEqual([6000, "2027-01-20"]);
    expect(next({ payments: [paid(6000)] }, 15000)).toEqual([3000, "2027-01-20"]);
  });
  it("puts what is late on one fee plan before what is ahead on another", () => {
    const ahead = open({ payments: [paid(18000)] });
    expect(amount(payNext([...ahead, ...open({ payments: [paid(12000)] })], today))).toEqual([6000, today]);
    expect(amount(payNext([...ahead, ...ahead], today))).toEqual([12000, "2027-01-20"]);
  });
  it("is nothing when all is paid or being checked", () => {
    expect(next({ payments: [paid(24000)] })).toBeNull();
    expect(next({ payments: [paid(18000)] }, 6000)).toBeNull();
  });
});
