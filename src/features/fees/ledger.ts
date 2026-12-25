import { addDays, addMonths, daysBetween } from "@/lib/dates";
import { UserError } from "@/lib/errors";
import { splitEvenly } from "@/lib/money";

/* Every fee sum in the system comes from here. Nothing in this file touches the database. */

export type Instalment = { id: number; dueOn: string; amountPaise: number };
export type LedgerInput = {
  instalments: Instalment[];
  charges: (Instalment & { label: string; cancelledOn: string | null })[];
  payments: { amountPaise: number; cancelledOn: string | null }[];
  refunds: { amountPaise: number; paidOn: string | null }[];
};
export type LineStatus = "paid" | "part" | "overdue" | "today" | "upcoming";
export type LedgerLine = Instalment & {
  kind: "instalment" | "charge"; label: string; paidPaise: number; leftPaise: number; status: LineStatus; daysLate: number;
};
export type Ledger = {
  payablePaise: number; paidPaise: number; balancePaise: number; overduePaise: number; dueNowPaise: number;
  /** Money the academy owes the family. */
  refundDuePaise: number;
  lines: LedgerLine[];
  /** The oldest line that still needs money. */
  next: LedgerLine | null;
};

const sum = (list: { amountPaise: number }[]) => list.reduce((total, item) => total + item.amountPaise, 0);

/** Payments fill the oldest line first, whichever instalment they were meant for. */
export function buildLedger(input: LedgerInput, today: string): Ledger {
  const items = [
    ...byDate(input.instalments).map((item, i) => ({ ...item, kind: "instalment" as const, label: `Instalment ${i + 1}` })),
    ...input.charges.filter((c) => !c.cancelledOn).map(({ id, dueOn, amountPaise, label }) => ({ id, dueOn, amountPaise, label, kind: "charge" as const })),
  ];
  const payablePaise = sum(items);
  const paidPaise = sum(input.payments.filter((p) => !p.cancelledOn)) - sum(input.refunds.filter((r) => r.paidOn));

  let left = paidPaise;
  const lines = byDate(items).map((item): LedgerLine => {
    const filled = Math.min(item.amountPaise, Math.max(left, 0));
    left -= filled;
    const leftPaise = item.amountPaise - filled;
    return { ...item, paidPaise: filled, leftPaise, status: statusOf(leftPaise, filled, item.dueOn, today), daysLate: leftPaise ? Math.max(0, daysBetween(item.dueOn, today)) : 0 };
  });
  const unpaid = (test: (line: LedgerLine) => boolean) => lines.filter(test).reduce((total, line) => total + line.leftPaise, 0);
  return {
    payablePaise, paidPaise, lines,
    balancePaise: Math.max(0, payablePaise - paidPaise),
    refundDuePaise: Math.max(0, paidPaise - payablePaise),
    overduePaise: unpaid((line) => line.dueOn < today),
    dueNowPaise: unpaid((line) => line.dueOn <= today),
    next: lines.find((line) => line.leftPaise > 0) ?? null,
  };
}

type OpenLine = { dueOn: string; amountPaise: number };

/** What still needs money. Payments the office is still checking count as paid. */
export function openLines(ledger: Ledger, checkingPaise: number): OpenLine[] {
  let checking = checkingPaise;
  return ledger.lines.map((line) => {
    const covered = Math.min(line.leftPaise, checking);
    checking -= covered;
    return { dueOn: line.dueOn, amountPaise: line.leftPaise - covered };
  }).filter((line) => line.amountPaise > 0);
}

/** What a family would pay next, over all its fee plans: everything due by today, or else what falls on the next date. */
export function payNext(lines: OpenLine[], today: string): OpenLine | null {
  if (!lines.length) return null;
  const dueOn = lines.map((line) => line.dueOn).sort()[0];
  const until = dueOn > today ? dueOn : today;
  return { dueOn, amountPaise: sum(lines.filter((line) => line.dueOn <= until)) };
}

function statusOf(left: number, filled: number, dueOn: string, today: string): LineStatus {
  if (left === 0) return "paid";
  if (dueOn < today) return "overdue";
  if (dueOn === today) return "today";
  return filled > 0 ? "part" : "upcoming";
}

const byDate = <T extends { dueOn: string }>(list: T[]) => [...list].sort((a, b) => a.dueOn.localeCompare(b.dueOn));

export function monthlyInstalments(paise: number, count: number, firstDueOn: string): Omit<Instalment, "id">[] {
  if (paise <= 0) return [];
  const parts = Math.max(1, Math.min(count, Math.floor(paise / 100)));
  return splitEvenly(paise, parts).map((amountPaise, i) => ({ dueOn: addMonths(firstDueOn, i), amountPaise }));
}

/** A discount given later comes off the last instalments, never off money already paid. */
export function lowerInstalments(instalments: Instalment[], paidPaise: number, discountPaise: number): Instalment[] {
  if (discountPaise > sum(instalments) - paidPaise) throw new UserError("The discount is more than the balance.", "amountPaise");
  let left = discountPaise;
  return byDate(instalments).reverse().map((item) => {
    const cut = Math.min(item.amountPaise, left);
    left -= cut;
    return { ...item, amountPaise: item.amountPaise - cut };
  }).filter((item) => item.amountPaise > 0).reverse();
}

export function refundOnLeaving(input: {
  startsOn: string; endsOn: string; leftOn: string; feePaise: number; chargesPaise: number; paidPaise: number;
}) {
  const totalDays = daysBetween(input.startsOn, addDays(input.endsOn, 1));
  const usedDays = Math.min(totalDays, Math.max(0, daysBetween(input.startsOn, input.leftOn)));
  const usedFeePaise = usedDays === totalDays ? input.feePaise : Math.floor((input.feePaise * usedDays) / totalDays / 100) * 100;
  return { usedFeePaise, refundPaise: Math.max(0, input.paidPaise - usedFeePaise - input.chargesPaise) };
}

/** Keeps the earliest instalments up to the used fee. Whatever is left is due by the leaving date. */
export function closeInstalments(instalments: Instalment[], usedFeePaise: number, leftOn: string): Instalment[] {
  let left = usedFeePaise;
  return byDate(instalments).map((item) => {
    const amountPaise = Math.min(item.amountPaise, left);
    left -= amountPaise;
    return { ...item, amountPaise, dueOn: item.dueOn > leftOn ? leftOn : item.dueOn };
  }).filter((item) => item.amountPaise > 0);
}

/** Coaching fees carry 18% GST, already included in what families pay. */
export function gstInside(paise: number) {
  const taxablePaise = Math.round((paise * 100) / 118);
  const cgstPaise = Math.floor((paise - taxablePaise) / 2);
  return { taxablePaise, cgstPaise, sgstPaise: paise - taxablePaise - cgstPaise };
}

const LAST_REMINDER_KEEPS = 7;

/** The one reminder each unpaid line needs today. A day the office was closed is caught up, not skipped. */
export function remindersDue(lines: LedgerLine[], offsets: number[], today: string) {
  const days = [...offsets].sort((a, b) => a - b);
  return lines.flatMap((line) => {
    const since = daysBetween(line.dueOn, today);
    const offset = days.filter((day) => day <= since).at(-1);
    const tooLate = since >= days[days.length - 1] + LAST_REMINDER_KEEPS;
    return line.leftPaise === 0 || offset === undefined || tooLate ? [] : [{ line, offset }];
  });
}
