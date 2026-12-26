"use server";

import { redirect } from "next/navigation";
import { ENQUIRY_SOURCES } from "@/db/schema";
import { choice, id, maybeDay, maybeId, needed, words } from "@/lib/forms";
import { action } from "@/server/action";
import { assignEnquiry, createEnquiry, eraseEnquiry, logCall } from "./service";

export const addEnquiry = action({
  branchId: id("Pick a branch."), studentName: needed("Write the student's name.", 80), parentName: words(80), phone: needed("Write a mobile number.", 20),
  classLevel: needed("Write the class, like Class 10.", 40), courseId: maybeId, source: choice(ENQUIRY_SOURCES, "Pick how they found you."), referredBy: words(80), message: words(500),
}, async (input, { db, actor, today }) => {
  const made = await createEnquiry(db, actor, input, today);
  redirect(`/office/enquiries/${made.id}${made.already ? "?again=1" : ""}`);
});

export const saveCall = action({
  id: id(), note: words(1000), status: choice(["contacted", "demo", "lost"], "Pick where this stands now."), nextCallOn: maybeDay, demoOn: maybeDay, lostReason: words(200),
}, async ({ id: enquiryId, ...call }, { db, actor, today }) => {
  await logCall(db, actor, enquiryId, call, today);
});

export const erase = action({ id: id() }, async (input, { db, actor }) => {
  await eraseEnquiry(db, actor, input.id);
  return { done: "Personal details removed." };
});

export const assign = action({ id: id(), assignedTo: maybeId }, async ({ id: enquiryId, assignedTo }, { db, actor }) => {
  await assignEnquiry(db, actor, enquiryId, assignedTo);
});
