"use server";

import { redirect } from "next/navigation";
import { CONSENT_KINDS, DOCUMENT_KINDS } from "@/db/schema";
import { resetFamilyPassword } from "@/features/setup/service";
import { choice, choices, day, id, maybeDay, maybeId, maybeRupees, needed, tick, whole, words } from "@/lib/forms";
import { action } from "@/server/action";
import { admitStudent } from "./admission";
import {
  addGuardian, enrolStudent, eraseStudent, markLeft, moveToBatch, removeGuardian, saveDocuments, setConsent, setMainGuardian, updateGuardian, updateStudent,
} from "./service";

const details = {
  name: needed("Write the student's name.", 80), classLevel: needed("Write the class, like Class 10.", 40), school: words(120), dateOfBirth: maybeDay, phone: words(20), address: words(300),
};
const parent = { name: needed("Write the parent's name.", 80), phone: needed("Write the parent's mobile number.", 20), relation: needed("Pick one.", 20) };
const joining = {
  batchId: id("Pick a batch."), joinedOn: day("Pick the day they join."), discountPaise: maybeRupees, discountReason: words(200),
  instalments: whole("Pick how they pay.", 1, 24), firstDueOn: day("Pick when the first payment is due."),
};
const one = { studentId: id(), userId: id() };

export const admit = action({
  ...details, ...joining, enquiryId: maybeId, parentName: parent.name, parentPhone: parent.phone, relation: parent.relation, sameParent: maybeId,
  dataConsent: tick, whatsappConsent: tick, documents: choices(DOCUMENT_KINDS),
}, async (input, { db, actor, today }) => {
  const made = await admitStudent(db, actor, input, today);
  return {
    done: "",
    data: {
      studentId: made.studentId, admissionNo: made.admissionNo, student: input.name, studentPassword: made.student.password,
      parent: made.parent.name, phone: made.parent.loginId, parentPassword: made.parent.password, whatsapp: input.whatsappConsent,
    },
  };
});

export const editStudent = action({ ...details, studentId: id() }, async ({ studentId, ...input }, { db, actor, today }) => {
  await updateStudent(db, actor, studentId, input, today);
});

export const editParent = action({ ...one, ...parent }, async (input, { db, actor }) => {
  await updateGuardian(db, actor, input);
});

export const addParent = action({ studentId: id(), ...parent, sameParent: maybeId }, async (input, { db, actor }) => {
  const made = await addGuardian(db, actor, input);
  return { done: "Parent added.", data: { name: made.name, loginId: made.loginId, password: made.password } };
});

export const makeMain = action(one, async (input, { db, actor }) => {
  await setMainGuardian(db, actor, input);
  return { done: "Messages go to this parent now." };
});

export const removeParent = action(one, async (input, { db, actor }) => {
  await removeGuardian(db, actor, input);
  return { done: "This parent can't see the student any more." };
});

export const newPassword = action(one, async (input, { db, actor }) => {
  const made = await resetFamilyPassword(db, actor, input);
  return { done: "", data: { name: made.name, loginId: made.loginId, password: made.password } };
});

export const consent = action({ studentId: id(), kind: choice(CONSENT_KINDS), given: tick, by: words(80) }, async (input, { db, actor, today }) => {
  await setConsent(db, actor, input, today);
});

export const papers = action({ studentId: id(), kinds: choices(DOCUMENT_KINDS) }, async (input, { db, actor, today }) => {
  await saveDocuments(db, actor, input, today);
});

export const move = action({ studentId: id(), fromBatchId: id(), toBatchId: id("Pick the new batch."), onDate: day() }, async (input, { db, actor }) => {
  await moveToBatch(db, actor, input);
  return { done: "Moved to the new batch." };
});

export const enrol = action({ studentId: id(), ...joining }, async (input, { db, actor, today }) => {
  await enrolStudent(db, actor, input, today);
  return { done: "Added, with its own fee plan." };
});

export const leave = action({ studentId: id(), leftOn: day(), reason: needed("Write why the student is leaving.") }, async (input, { db, actor, today }) => {
  await markLeft(db, actor, input, today);
  redirect(`/office/students/${input.studentId}/fees`);
});

export const erase = action({ studentId: id() }, async ({ studentId }, { db, actor, today }) => {
  await eraseStudent(db, actor, studentId, today);
  return { done: "Personal details removed." };
});
