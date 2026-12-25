"use server";

import { redirect } from "next/navigation";
import { CHARGE_KINDS, PAYMENT_METHODS } from "@/db/schema";
import { choice, day, id, needed, rupees, words } from "@/lib/forms";
import { formatRupees } from "@/lib/money";
import { action } from "@/server/action";
import { claimPayment, confirmClaim, rejectClaim } from "./claims";
import { addCharge, cancelCharge, cancelPayment, giveDiscount, payRefund, recordPayment } from "./service";

const amountPaise = rupees("Write the amount, like 5500.");
const why = needed("Write the reason.", 200);

export const takeFee = action({
  planId: id(), amountPaise, method: choice(PAYMENT_METHODS, "Pick how they paid."), reference: words(60), receivedOn: day(),
}, async (input, { db, actor, today }) => {
  const made = await recordPayment(db, actor, input, today);
  redirect(`/office/receipts/${made.id}`);
});

export const cancelReceipt = action({ id: id(), reason: why }, async (input, { db, actor, today }) => {
  await cancelPayment(db, actor, input.id, input.reason, today);
  return { done: "Receipt cancelled." };
});

export const newCharge = action({ planId: id(), kind: choice(CHARGE_KINDS), note: words(80), amountPaise, dueOn: day() }, async (input, { db, actor, today }) => {
  await addCharge(db, actor, input, today);
  return { done: "Charge added." };
});

export const dropCharge = action({ id: id(), reason: why }, async (input, { db, actor, today }) => {
  await cancelCharge(db, actor, input.id, input.reason, today);
  return { done: "Charge cancelled." };
});

export const discount = action({ planId: id(), amountPaise, reason: why }, async (input, { db, actor, today }) => {
  await giveDiscount(db, actor, input, today);
  return { done: `Discount of ${formatRupees(input.amountPaise)} given.` };
});

export const refund = action({ id: id(), method: choice(PAYMENT_METHODS, "Pick how you paid."), reference: words(60) }, async (input, { db, actor, today }) => {
  await payRefund(db, actor, input.id, input, today);
  return { done: "Refund marked as paid." };
});

export const confirm = action({ id: id() }, async (input, { db, actor, today }) => {
  const made = await confirmClaim(db, actor, input.id, today);
  return { done: `Receipt ${made.receiptNo} made.` };
});

export const reject = action({ id: id(), reason: why }, async (input, { db, actor }) => {
  await rejectClaim(db, actor, input.id, input.reason);
  return { done: "The parent will see your reason." };
});

/** Sent by a parent. */
export const claim = action({ planId: id(), amountPaise, reference: needed("Write the 12-digit UPI reference from your payment app.", 40) }, async (input, { db, actor, today }) => {
  await claimPayment(db, actor, input, today);
  return { done: "Sent. You'll see the receipt once the office has checked it." };
});
