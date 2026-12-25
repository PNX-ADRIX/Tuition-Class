import { and, asc, eq, isNull, ne, sum } from "drizzle-orm";
import type { Db } from "@/db/client";
import { ownBranch } from "@/db/filters";
import { claims, feePlans, payments, students, users } from "@/db/schema";
import { getSettings } from "@/features/settings/service";
import { requireChild } from "@/features/students/access";
import { NotFoundError, UserError } from "@/lib/errors";
import { formatRupees } from "@/lib/money";
import { requireBranch, requirePermission, type Actor } from "@/lib/permissions";
import { planLedger, takePayment } from "./service";

/** The parent's UPI app opens with the academy, the amount and a note filled in. */
export function upiLink(academy: { upiId: string; name: string }, pay: { amountPaise: number; note: string }): string {
  const fields = { pa: academy.upiId, pn: academy.name, am: (pay.amountPaise / 100).toFixed(2), cu: "INR", tn: pay.note };
  // Some UPI apps don't read "+" as a space or "%40" as "@".
  return `upi://pay?${Object.entries(fields).map(([name, value]) => `${name}=${encodeURIComponent(value).replace("%40", "@")}`).join("&")}`;
}

/** "I've paid": waits until someone from the office has seen the money in the bank. */
export async function claimPayment(db: Db, actor: Actor, input: { planId: number; amountPaise: number; reference: string }, today: string) {
  const reference = input.reference.replace(/\s/g, "");
  return db.transaction(async (tx) => {
    const [plan] = await tx.select().from(feePlans).where(eq(feePlans.id, input.planId)).for("update");
    if (!plan) throw new NotFoundError();
    await requireChild(tx, actor, plan.studentId);
    if (input.amountPaise <= 0) throw new UserError("Write an amount above ₹0.", "amountPaise");
    if (!/^\d{12}$/.test(reference)) throw new UserError("Write the 12-digit UPI reference from your payment app.", "reference");

    const [[claimed], [received], [checking], ledger] = await Promise.all([
      tx.select({ id: claims.id }).from(claims).where(and(eq(claims.reference, reference), ne(claims.status, "rejected"))),
      tx.select({ id: payments.id }).from(payments).where(and(eq(payments.method, "upi"), eq(payments.reference, reference), isNull(payments.cancelledOn))),
      tx.select({ paise: sum(claims.amountPaise).mapWith(Number) }).from(claims).where(and(eq(claims.planId, plan.id), eq(claims.status, "waiting"))),
      planLedger(tx, plan.id, today),
    ]);
    if (claimed || received) throw new UserError("This UPI reference was already sent.", "reference");
    const left = ledger.balancePaise - (checking.paise ?? 0);
    if (input.amountPaise > left) throw new UserError(`The balance is ${formatRupees(left)}. You can't pay more than that.`, "amountPaise");
    const [row] = await tx.insert(claims).values({ ...input, reference, claimedBy: actor.id, claimedOn: today }).returning({ id: claims.id });
    return row;
  });
}

export async function waitingClaims(db: Db, actor: Actor) {
  requirePermission(actor, "fees.collect");
  return db.select({
    id: claims.id, amountPaise: claims.amountPaise, reference: claims.reference, claimedOn: claims.claimedOn, claimedBy: users.name,
    studentId: students.id, studentName: students.name, admissionNo: students.admissionNo, title: feePlans.title,
  })
    .from(claims).innerJoin(feePlans, eq(feePlans.id, claims.planId)).innerJoin(students, eq(students.id, feePlans.studentId))
    .innerJoin(users, eq(users.id, claims.claimedBy))
    .where(and(eq(claims.status, "waiting"), ownBranch(actor, students.branchId)))
    .orderBy(asc(claims.id));
}

/** The money is in the bank: this makes the receipt. */
export async function confirmClaim(db: Db, actor: Actor, claimId: number, today: string) {
  requirePermission(actor, "fees.collect");
  const academy = await getSettings(db);
  return db.transaction(async (tx) => {
    const claim = await lockWaitingClaim(tx, actor, claimId);
    const payment = await takePayment(tx, actor, {
      planId: claim.planId, amountPaise: claim.amountPaise, method: "upi", reference: claim.reference, receivedOn: claim.claimedOn,
    }, academy, today);
    await tx.update(claims).set({ status: "confirmed", decidedBy: actor.id, paymentId: payment.id }).where(eq(claims.id, claimId));
    return payment;
  });
}

export async function rejectClaim(db: Db, actor: Actor, claimId: number, reason: string) {
  requirePermission(actor, "fees.collect");
  await db.transaction(async (tx) => {
    await lockWaitingClaim(tx, actor, claimId);
    if (!reason.trim()) throw new UserError("Write why, so the parent knows what to do.", "reason");
    await tx.update(claims).set({ status: "rejected", decidedBy: actor.id, rejectReason: reason.trim() }).where(eq(claims.id, claimId));
  });
}

async function lockWaitingClaim(tx: Db, actor: Actor, claimId: number) {
  const [claim] = await tx.select().from(claims).where(eq(claims.id, claimId)).for("update");
  if (!claim) throw new NotFoundError();
  const [student] = await tx.select({ branchId: students.branchId }).from(feePlans)
    .innerJoin(students, eq(students.id, feePlans.studentId)).where(eq(feePlans.id, claim.planId));
  requireBranch(actor, student.branchId);
  if (claim.status !== "waiting") throw new UserError("This payment was already checked.");
  return claim;
}
