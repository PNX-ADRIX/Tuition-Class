import { and, asc, between, desc, eq, inArray, isNull, or, sql, type SQL } from "drizzle-orm";
import type { Db } from "@/db/client";
import { nextNumber } from "@/db/counters";
import { contains, ownBranch } from "@/db/filters";
import {
  batches, branches, charges, claims, courses, enrolments, feePlans, guardians, instalments, messages, payments, refunds, settings, students, users,
  type ChargeKind, type PaymentMethod,
} from "@/db/schema";
import { recordChange } from "@/features/changes";
import { queueMessages, withdrawMessages } from "@/features/messages/service";
import { feeText, receiptCancelledText, receiptText } from "@/features/messages/texts";
import { getSettings, type Settings } from "@/features/settings/service";
import { requireStaffOrFamily } from "@/features/students/access";
import { addDays, financialYear } from "@/lib/dates";
import { NotFoundError, UserError } from "@/lib/errors";
import { CHARGE_NAMES } from "@/lib/labels";
import { formatRupees } from "@/lib/money";
import { requireBranch, requirePermission, type Actor } from "@/lib/permissions";
import { phoneDigits } from "@/lib/phone";
import { buildLedger, gstInside, lowerInstalments, remindersDue, type Ledger, type LedgerLine } from "./ledger";
import { upiReference } from "./upi";

/* ---------- Reading ---------- */

type Money = {
  ledger: Ledger;
  charges: (typeof charges.$inferSelect)[];
  payments: (typeof payments.$inferSelect)[];
  refunds: (typeof refunds.$inferSelect)[];
};

/** Ledgers for many plans in five queries. */
async function loadMoney(db: Db, planIds: number[], today: string): Promise<Map<number, Money>> {
  if (!planIds.length) return new Map();
  const [plans, parts, extra, paid, returned] = await Promise.all([
    db.select({ planId: feePlans.id, amountPaise: feePlans.openingPaidPaise }).from(feePlans).where(inArray(feePlans.id, planIds)),
    db.select().from(instalments).where(inArray(instalments.planId, planIds)).orderBy(asc(instalments.dueOn), asc(instalments.id)),
    db.select().from(charges).where(inArray(charges.planId, planIds)).orderBy(asc(charges.id)),
    db.select().from(payments).where(inArray(payments.planId, planIds)).orderBy(desc(payments.receivedOn), desc(payments.id)),
    db.select().from(refunds).where(inArray(refunds.planId, planIds)).orderBy(asc(refunds.id)),
  ]);
  const of = <T extends { planId: number }>(list: T[], id: number) => list.filter((row) => row.planId === id);
  return new Map(planIds.map((id) => {
    const own = { charges: of(extra, id), payments: of(paid, id), refunds: of(returned, id) };
    const labelled = own.charges.map((c) => ({ ...c, label: c.note ? `${CHARGE_NAMES[c.kind]}: ${c.note}` : CHARGE_NAMES[c.kind] }));
    const opening = of(plans, id).map((plan) => ({ amountPaise: plan.amountPaise, cancelledOn: null }));
    return [id, { ...own, ledger: buildLedger({ instalments: of(parts, id), charges: labelled, payments: [...opening, ...own.payments], refunds: own.refunds }, today) }];
  }));
}

/** No access check: callers have already found the plan for this person. */
export async function planLedger(db: Db, planId: number, today: string): Promise<Ledger> {
  return (await loadMoney(db, [planId], today)).get(planId)!.ledger;
}

export async function studentFees(db: Db, actor: Actor, studentId: number, today: string) {
  await requireStaffOrFamily(db, actor, "fees.view", studentId);
  const plans = await db.select().from(feePlans).where(eq(feePlans.studentId, studentId)).orderBy(desc(feePlans.id));
  const ids = plans.map((plan) => plan.id);
  const [money, sent] = await Promise.all([
    loadMoney(db, ids, today),
    ids.length ? db.select().from(claims).where(inArray(claims.planId, ids)).orderBy(desc(claims.id)) : [],
  ]);
  return plans.map((plan) => {
    const own = sent.filter((claim) => claim.planId === plan.id);
    const checkingPaise = own.reduce((total, claim) => total + (claim.status === "waiting" ? claim.amountPaise : 0), 0);
    return { ...plan, ...money.get(plan.id)!, claims: claimNews(own, money.get(plan.id)!, today), checkingPaise };
  });
}

/** What a family still has to hear about its UPI payments: the ones being checked, and a refusal until money came in after it. */
function claimNews(own: (typeof claims.$inferSelect)[], plan: Money, today: string) {
  return own.filter((claim) => claim.status === "waiting" || (
    claim.status === "rejected" && plan.ledger.balancePaise > 0 && claim.claimedOn >= addDays(today, -30)
    && !own.some((other) => other.status === "confirmed" && other.id > claim.id)
    && !plan.payments.some((payment) => !payment.cancelledOn && payment.receivedOn > claim.claimedOn)
  ));
}

export type DueView = "overdue" | "all" | "refunds";

type PlanFilter = { search?: string; branchId?: number };

/** Every fee plan this person may see, with what is still owed either way. */
export async function planBalances(db: Db, actor: Actor, filter: PlanFilter, today: string) {
  requirePermission(actor, "fees.view");
  const digits = phoneDigits(filter.search ?? "");
  const search = filter.search?.trim()
    ? or(contains(students.name, filter.search), contains(students.admissionNo, filter.search), contains(users.name, filter.search), digits.length >= 3 ? contains(users.phone, digits) : undefined)
    : undefined;
  const plans = await listPlans(db, and(ownBranch(actor, students.branchId), filter.branchId === undefined ? undefined : eq(students.branchId, filter.branchId), search));
  const money = await loadMoney(db, plans.map((plan) => plan.planId), today);
  return plans.map((plan) => {
    const { ledger } = money.get(plan.planId)!;
    return {
      ...plan, balancePaise: ledger.balancePaise, overduePaise: ledger.overduePaise, refundDuePaise: ledger.refundDuePaise,
      next: ledger.next && { dueOn: ledger.next.dueOn, leftPaise: ledger.next.leftPaise }, daysLate: ledger.next?.daysLate ?? 0,
    };
  });
}

export async function feesDue(db: Db, actor: Actor, filter: PlanFilter & { view: DueView }, today: string) {
  return (await planBalances(db, actor, filter, today))
    .filter((row) => (filter.view === "overdue" ? row.overduePaise : filter.view === "refunds" ? row.refundDuePaise : row.balancePaise) > 0)
    .sort((x, y) => y.daysLate - x.daysLate || y.overduePaise - x.overduePaise || x.studentName.localeCompare(y.studentName));
}

function listPlans(db: Db, where: SQL | undefined) {
  return db.select({
    planId: feePlans.id, title: feePlans.title, studentId: students.id, studentName: students.name, admissionNo: students.admissionNo,
    leftOn: students.leftOn, parentName: users.name, parentPhone: users.phone,
    batchNames: sql<string>`coalesce((select string_agg(${batches.name}, ', ' order by ${batches.name}) from ${enrolments} join ${batches} on ${batches.id} = ${enrolments.batchId} where ${enrolments.studentId} = ${students.id} and ${enrolments.leftOn} is null), '')`,
  })
    .from(feePlans)
    .innerJoin(students, eq(students.id, feePlans.studentId))
    .leftJoin(guardians, and(eq(guardians.studentId, students.id), eq(guardians.isMain, true)))
    .leftJoin(users, eq(users.id, guardians.userId))
    .where(where);
}

export async function collectedBetween(db: Db, actor: Actor, range: { from: string; to: string }) {
  requirePermission(actor, "fees.view");
  const rows = await db.select({
    id: payments.id, receiptNo: payments.receiptNo, receivedOn: payments.receivedOn, amountPaise: payments.amountPaise, method: payments.method,
    reference: payments.reference, cancelledOn: payments.cancelledOn, cancelReason: payments.cancelReason, takenBy: users.name,
    studentId: students.id, studentName: students.name, admissionNo: students.admissionNo, title: feePlans.title, branchId: students.branchId,
  })
    .from(payments)
    .innerJoin(feePlans, eq(feePlans.id, payments.planId))
    .innerJoin(students, eq(students.id, feePlans.studentId))
    .leftJoin(users, eq(users.id, payments.receivedBy))
    .where(and(between(payments.receivedOn, range.from, range.to), ownBranch(actor, students.branchId)))
    .orderBy(desc(payments.receivedOn), desc(payments.id));
  return { rows, ...sumUp(rows) };
}

/** What came in, what was paid back to families, and what that leaves, for the person who counts the cash drawer. */
export async function takingsBetween(db: Db, actor: Actor, range: { from: string; to: string }) {
  const { rows: receipts, ...collected } = await collectedBetween(db, actor, range);
  const paid = await db.select({
    id: refunds.id, paidOn: refunds.paidOn, amountPaise: refunds.amountPaise, method: refunds.method, reference: refunds.reference, givenBy: users.name,
    studentId: students.id, studentName: students.name, title: feePlans.title,
  })
    .from(refunds)
    .innerJoin(feePlans, eq(feePlans.id, refunds.planId))
    .innerJoin(students, eq(students.id, feePlans.studentId))
    .leftJoin(users, eq(users.id, refunds.paidBy))
    .where(and(between(refunds.paidOn, range.from, range.to), ownBranch(actor, students.branchId)))
    .orderBy(desc(refunds.paidOn), desc(refunds.id));
  // A refund gets its date and its method together, when it's paid.
  const returned = paid.map((row) => ({ ...row, paidOn: row.paidOn!, method: row.method! }));
  const remaining = sumUp([...receipts, ...returned.map((row) => ({ ...row, amountPaise: -row.amountPaise }))]);
  return { receipts, refunds: returned, collected, paidBack: sumUp(returned), remaining };
}

/** Cancelled receipts don't count. */
function sumUp(rows: { method: PaymentMethod; amountPaise: number; cancelledOn?: string | null }[]) {
  const byMethod: Partial<Record<PaymentMethod, number>> = {};
  let totalPaise = 0;
  for (const row of rows) {
    if (row.cancelledOn) continue;
    totalPaise += row.amountPaise;
    byMethod[row.method] = (byMethod[row.method] ?? 0) + row.amountPaise;
  }
  return { totalPaise, byMethod };
}

export async function getReceipt(db: Db, actor: Actor, paymentId: number) {
  const parent = db.select({ studentId: guardians.studentId, name: users.name }).from(guardians)
    .innerJoin(users, eq(users.id, guardians.userId)).where(eq(guardians.isMain, true)).as("parent");
  const [row] = await db.select({
    payment: payments, title: feePlans.title, studentId: students.id, studentName: students.name, admissionNo: students.admissionNo,
    classLevel: students.classLevel, parentName: parent.name, courseName: courses.name, takenBy: users.name, branch: branches,
  })
    .from(payments)
    .innerJoin(feePlans, eq(feePlans.id, payments.planId)).innerJoin(courses, eq(courses.id, feePlans.courseId))
    .innerJoin(students, eq(students.id, feePlans.studentId)).innerJoin(branches, eq(branches.id, students.branchId))
    .leftJoin(parent, eq(parent.studentId, students.id)).leftJoin(users, eq(users.id, payments.receivedBy))
    .where(eq(payments.id, paymentId));
  if (!row) throw new NotFoundError();
  await requireStaffOrFamily(db, actor, "fees.view", row.studentId);
  const { payment, ...rest } = row;
  return { ...rest, ...payment, gst: payment.gstin ? gstInside(payment.amountPaise) : null };
}

/* ---------- Taking money ---------- */

export type NewPayment = { planId: number; amountPaise: number; method: PaymentMethod; reference: string; receivedOn: string };

const OLDEST_PAYMENT_DAYS = 90;

/** Money taken at the desk. A parent's UPI payment keeps its own day however long it waited, so it goes to takePayment instead. */
export async function recordPayment(db: Db, actor: Actor, input: NewPayment, today: string) {
  requirePermission(actor, "fees.collect");
  if (input.receivedOn < addDays(today, -OLDEST_PAYMENT_DAYS)) throw new UserError(`This date is more than ${OLDEST_PAYMENT_DAYS} days ago. Check the year.`, "receivedOn");
  const academy = await getSettings(db);
  return db.transaction((tx) => takePayment(tx, actor, input, academy, today));
}

/** Holds the plan and, further on, the receipt counter until the transaction ends. */
export async function takePayment(tx: Db, actor: Actor, input: NewPayment, academy: Settings, today: string) {
  const plan = await lockPlan(tx, actor, input.planId);
  if (input.amountPaise <= 0) throw new UserError("Write an amount above ₹0.", "amountPaise");
  if (input.receivedOn > today) throw new UserError("The payment date can't be in the future.", "receivedOn");
  const reference = cleanReference(input);
  const { balancePaise } = await planLedger(tx, plan.id, today);
  if (input.amountPaise > balancePaise) {
    throw new UserError(`The balance is ${formatRupees(balancePaise)}. You can't take more than that.`, "amountPaise");
  }
  if (input.method === "upi") {
    const [used] = await tx.select({ receiptNo: payments.receiptNo }).from(payments)
      .where(and(eq(payments.method, "upi"), eq(payments.reference, reference), isNull(payments.cancelledOn)));
    if (used) throw new UserError(`This UPI payment is already on receipt ${used.receiptNo}.`, "reference");
  }

  const year = financialYear(input.receivedOn);
  const serial = await nextNumber(tx, `receipt:${year}`);
  const receiptNo = `${academy.code}/${year}/${String(serial).padStart(4, "0")}`;
  const [payment] = await tx.insert(payments)
    .values({ ...input, reference, receivedBy: actor.id, financialYear: year, serial, receiptNo, gstin: academy.gstin })
    .returning({ id: payments.id, receiptNo: payments.receiptNo });

  const after = await planLedger(tx, plan.id, today);
  await queueMessages(tx, [{
    studentId: plan.studentId, kind: "receipt", eventKey: `receipt:${payment.id}`,
    body: receiptText(academy, { course: plan.title, amountPaise: input.amountPaise, receiptNo, receivedOn: input.receivedOn, balancePaise: after.balancePaise }),
  }], today);
  await refreshReminders(tx, plan, today);
  return payment;
}

const NEEDS_REFERENCE: Record<Exclude<PaymentMethod, "cash">, string> = {
  cheque: "Write the cheque number.", upi: "Write the UPI reference number.", card: "Write the card slip number.", bank: "Write the bank reference number.",
};

function cleanReference({ method, reference }: { method: PaymentMethod; reference: string }): string {
  const clean = method === "upi" ? upiReference(reference) : reference.trim();
  if (!clean && method !== "cash") throw new UserError(NEEDS_REFERENCE[method], "reference");
  return clean;
}

async function lockPlan(tx: Db, actor: Actor, planId: number) {
  const [plan] = await tx.select().from(feePlans).where(eq(feePlans.id, planId)).for("update");
  if (!plan) throw new NotFoundError();
  const [student] = await tx.select({ branchId: students.branchId }).from(students).where(eq(students.id, plan.studentId));
  requireBranch(actor, student.branchId);
  return plan;
}

export async function cancelPayment(db: Db, actor: Actor, paymentId: number, reason: string, today: string) {
  requirePermission(actor, "fees.adjust");
  const why = reason.trim();
  const academy = await getSettings(db);
  await db.transaction(async (tx) => {
    const [found] = await tx.select({ planId: payments.planId }).from(payments).where(eq(payments.id, paymentId));
    if (!found) throw new NotFoundError();
    const plan = await lockPlan(tx, actor, found.planId);
    const [payment] = await tx.select().from(payments).where(eq(payments.id, paymentId));
    if (payment.cancelledOn) throw new UserError("This receipt is already cancelled.");
    if (!why) throw new UserError("Write why this receipt is cancelled.", "reason");
    await tx.update(payments).set({ cancelledOn: today, cancelledBy: actor.id, cancelReason: why }).where(eq(payments.id, paymentId));
    await tx.update(claims).set({ status: "rejected", rejectReason: `Receipt cancelled: ${why}` }).where(eq(claims.paymentId, paymentId));
    // If the parent already has the receipt message, they hear about the change too.
    const alreadySent = await withdrawMessages(tx, [`receipt:${paymentId}`]);
    if (alreadySent.length) {
      await queueMessages(tx, [{
        studentId: plan.studentId, kind: "receipt", eventKey: `receipt-cancelled:${paymentId}`,
        body: receiptCancelledText(academy, { amountPaise: payment.amountPaise, receiptNo: payment.receiptNo, reason: why }),
      }], today);
    }
    await refreshReminders(tx, plan, today);
    // Reminders this receipt had stopped are due again.
    await writeFeeReminders(tx, today, plan.id);
    await recordChange(tx, actor, "cancelled receipt", "payment", paymentId, { receiptNo: payment.receiptNo, amountPaise: payment.amountPaise, reason: why });
  });
}

/* ---------- Charges, discounts, refunds ---------- */

export async function addCharge(db: Db, actor: Actor, input: { planId: number; kind: ChargeKind; note: string; amountPaise: number; dueOn: string }, today: string) {
  requirePermission(actor, "fees.collect");
  if (input.amountPaise <= 0) throw new UserError("Write an amount above ₹0.", "amountPaise");
  if (input.kind === "other" && !input.note.trim()) throw new UserError("Write what this charge is for.", "note");
  return db.transaction(async (tx) => {
    const plan = await lockPlan(tx, actor, input.planId);
    if (plan.closedOn) throw new UserError("This student has left, so nothing can be added.");
    const [row] = await tx.insert(charges).values({ ...input, note: input.note.trim(), addedBy: actor.id }).returning({ id: charges.id });
    // A charge due earlier takes money that covered later lines.
    await refreshReminders(tx, plan, today);
    await recordChange(tx, actor, "added charge", "fee plan", plan.id, { kind: input.kind, amountPaise: input.amountPaise, on: today });
    return row;
  });
}

export async function cancelCharge(db: Db, actor: Actor, chargeId: number, reason: string, today: string) {
  requirePermission(actor, "fees.adjust");
  await db.transaction(async (tx) => {
    const [charge] = await tx.select().from(charges).where(eq(charges.id, chargeId));
    if (!charge) throw new NotFoundError();
    const plan = await lockPlan(tx, actor, charge.planId);
    if (charge.cancelledOn) throw new UserError("This charge is already cancelled.");
    if (!reason.trim()) throw new UserError("Write why this charge is cancelled.", "reason");
    const { balancePaise } = await planLedger(tx, plan.id, today);
    if (balancePaise < charge.amountPaise) throw new UserError("This charge is already paid.");
    await tx.update(charges).set({ cancelledOn: today, cancelReason: reason.trim() }).where(eq(charges.id, chargeId));
    await refreshReminders(tx, plan, today, [{ kind: "charge", id: chargeId }]);
    await recordChange(tx, actor, "cancelled charge", "fee plan", plan.id, { amountPaise: charge.amountPaise, reason: reason.trim() });
  });
}

export async function giveDiscount(db: Db, actor: Actor, input: { planId: number; amountPaise: number; reason: string }, today: string) {
  requirePermission(actor, "fees.adjust");
  if (input.amountPaise <= 0) throw new UserError("Write an amount above ₹0.", "amountPaise");
  if (!input.reason.trim()) throw new UserError("Write the reason for the discount.", "reason");
  await db.transaction(async (tx) => {
    const plan = await lockPlan(tx, actor, input.planId);
    if (plan.closedOn) throw new UserError("This student has left, so the fee can't change.");
    const ledger = await planLedger(tx, plan.id, today);
    const own = ledger.lines.filter((line) => line.kind === "instalment");
    const lowered = lowerInstalments(own, own.reduce((total, line) => total + line.paidPaise, 0), input.amountPaise);
    await replaceInstalments(tx, own, lowered);
    await refreshReminders(tx, plan, today, own);
    await tx.update(feePlans).set({
      discountPaise: plan.discountPaise + input.amountPaise,
      discountReason: [plan.discountReason, input.reason.trim()].filter(Boolean).join("; "),
    }).where(eq(feePlans.id, plan.id));
    await recordChange(tx, actor, "gave discount", "fee plan", plan.id, { amountPaise: input.amountPaise, reason: input.reason.trim() });
  });
}

/** Saves changed amounts and dates, and removes instalments that are no longer there. */
export async function replaceInstalments(tx: Db, before: { id: number }[], after: { id: number; dueOn: string; amountPaise: number }[]) {
  const kept = new Set(after.map((item) => item.id));
  const gone = before.filter((item) => !kept.has(item.id)).map((item) => item.id);
  for (const item of after) {
    await tx.update(instalments).set({ amountPaise: item.amountPaise, dueOn: item.dueOn }).where(eq(instalments.id, item.id));
  }
  if (gone.length) await tx.delete(instalments).where(inArray(instalments.id, gone));
}

export async function payRefund(db: Db, actor: Actor, refundId: number, input: { method: PaymentMethod; reference: string }, today: string) {
  requirePermission(actor, "fees.adjust");
  await db.transaction(async (tx) => {
    const [refund] = await tx.select().from(refunds).where(eq(refunds.id, refundId));
    if (!refund) throw new NotFoundError();
    const plan = await lockPlan(tx, actor, refund.planId);
    const [fresh] = await tx.select().from(refunds).where(eq(refunds.id, refundId));
    if (fresh.paidOn) throw new UserError("This refund is already paid.");
    await tx.update(refunds).set({ paidOn: today, method: input.method, reference: cleanReference(input), paidBy: actor.id }).where(eq(refunds.id, refundId));
    await recordChange(tx, actor, "paid refund", "fee plan", plan.id, { amountPaise: refund.amountPaise });
  });
}

/* ---------- Reminders ---------- */

/** Writes today's fee reminders for every branch, or for one plan. Safe to run again: one event writes one message. */
export async function writeFeeReminders(db: Db, today: string, planId?: number) {
  const academy = await getSettings(db);
  const plans = await db.select({ id: feePlans.id, studentId: feePlans.studentId }).from(feePlans)
    .innerJoin(students, eq(students.id, feePlans.studentId))
    .where(and(isNull(feePlans.closedOn), isNull(students.leftOn), planId === undefined ? undefined : eq(feePlans.id, planId)));
  const money = await loadMoney(db, plans.map((plan) => plan.id), today);
  const due = plans.flatMap((plan) => remindersDue(money.get(plan.id)!.ledger.lines, academy.reminderDays, today).map((item) => ({ ...item, studentId: plan.studentId })));
  if (!due.length) return;
  await db.transaction(async (tx) => {
    // A newer reminder replaces an older one that nobody sent.
    await withdrawReminders(tx, due.map((item) => item.line), due.map((item) => reminderKey(item.line, item.offset)));
    await queueMessages(tx, due.map(({ line, offset, studentId }) => reminder(academy, studentId, line, reminderKey(line, offset), today)), today);
  });
}

/** Once a day, when someone from the office opens the system. */
export async function writeTodaysReminders(db: Db, today: string) {
  const academy = await getSettings(db);
  if (academy.remindersWrittenOn === today) return;
  await writeFeeReminders(db, today);
  await db.update(settings).set({ remindersWrittenOn: today });
}

type LineRef = { kind: "instalment" | "charge"; id: number };
const lineKey = (line: LineRef) => `${line.kind}:${line.id}`;
const reminderKey = (line: LineRef, offset: number) => `fee:${lineKey(line)}:${offset}`;
const reminder = (academy: Settings, studentId: number, line: LedgerLine, eventKey: string, today: string) =>
  ({ studentId, kind: "fee" as const, eventKey, body: feeText(academy, { amountPaise: line.leftPaise, dueOn: line.dueOn }, today) });

/** After every change to a plan: a reminder nobody has sent yet asks for what its line owes now, or is taken back. "gone" are lines that were removed. */
async function refreshReminders(tx: Db, plan: { id: number; studentId: number }, today: string, gone: LineRef[] = []) {
  const { lines } = await planLedger(tx, plan.id, today);
  const waiting = await withdrawReminders(tx, [...lines, ...gone]);
  if (!waiting.length) return;
  const academy = await getSettings(tx);
  await queueMessages(tx, waiting.flatMap((eventKey) => {
    const line = lines.find((item) => item.leftPaise > 0 && eventKey.startsWith(`fee:${lineKey(item)}:`));
    return line ? [reminder(academy, plan.studentId, line, eventKey, today)] : [];
  }), today);
}

/** Takes back the waiting reminders of these lines, and says which ones they were. */
async function withdrawReminders(tx: Db, lines: LineRef[], except: string[] = []): Promise<string[]> {
  if (!lines.length) return [];
  const line = sql`split_part(${messages.eventKey}, ':', 2) || ':' || split_part(${messages.eventKey}, ':', 3)`;
  const taken = await tx.update(messages).set({ status: "withdrawn" }).where(and(
    eq(messages.kind, "fee"), eq(messages.status, "waiting"),
    inArray(line, lines.map(lineKey)),
    except.length ? sql`${messages.eventKey} not in ${except}` : undefined,
  )).returning({ eventKey: messages.eventKey });
  return taken.map((row) => row.eventKey);
}
