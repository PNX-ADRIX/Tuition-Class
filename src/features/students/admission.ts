import { and, count, eq, gt, isNull, or, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { nextNumber } from "@/db/counters";
import {
  batches, consents, courses, documents, enquiries, enquiryNotes, enrolments, feePlans, guardians, instalments, students, users, type DocumentKind,
} from "@/db/schema";
import { recordChange } from "@/features/changes";
import { monthlyInstalments } from "@/features/fees/ledger";
import { getSettings, type Settings } from "@/features/settings/service";
import { oneTimeLogin, readPhone } from "@/lib/auth/accounts";
import { addMonths } from "@/lib/dates";
import { KnownPersonError, NotFoundError, UserError } from "@/lib/errors";
import { can, requireBranch, requirePermission, type Actor } from "@/lib/permissions";

export type Admission = {
  enquiryId: number | null;
  name: string; classLevel: string; school: string; dateOfBirth: string | null; phone: string; address: string;
  parentName: string; parentPhone: string; relation: string;
  /** The account the office says is this same parent, under another name. */
  sameParent?: number | null;
  dataConsent: boolean; whatsappConsent: boolean; documents: DocumentKind[];
} & Joining;

/** A place in a batch, and how its fee will be paid. */
export type Joining = {
  batchId: number; joinedOn: string;
  discountPaise: number; discountReason: string; instalments: number; firstDueOn: string;
  /** Only when an academy brings students from an older system. */
  openingPaidPaise?: number;
};

export const tidyName = (name: string) => name.trim().replace(/\s+/g, " ");
export const sameName = (one: string, other: string) => tidyName(one).toLowerCase() === tidyName(other).toLowerCase();

/** Nobody joins the account of someone with another name because of one wrong digit. The tick holds only for the person it was given for. */
export function checkSamePerson(account: { id: number; name: string }, name: string, sameParent: number | null | undefined, field: string) {
  if (!sameName(account.name, name) && sameParent !== account.id) throw new KnownPersonError(account, field);
}

export const BORN_LATER = "The date of birth can't be in the future.";
export function checkBirth(dateOfBirth: string | null, today: string) {
  if (dateOfBirth && dateOfBirth > today) throw new UserError(BORN_LATER, "dateOfBirth");
}

type Fit = { id: number; courseId: number; branchId: number; seats: number; taken: number };

/** The batch an enquiry can only mean. With two or more the office has to pick, so none is suggested. */
export function fittingBatch(asked: { courseId: number | null; branchId: number }, batches: Fit[]): number | undefined {
  const fitting = batches.filter((batch) => batch.courseId === asked.courseId && batch.branchId === asked.branchId && batch.taken < batch.seats);
  return fitting.length === 1 ? fitting[0].id : undefined;
}

/** Everything an admission needs, saved together or not at all. */
export async function admitStudent(db: Db, actor: Actor, input: Admission, today: string) {
  requirePermission(actor, "admissions");
  const ready = await prepareAdmission(actor, input, await getSettings(db), today);
  return db.transaction((tx) => saveAdmission(tx, actor, ready, today));
}

/** The checks that need no database, and the slow password hashing. Do this before the transaction. */
export async function prepareAdmission(actor: Actor, input: Admission, academy: Settings, today: string) {
  if (!input.dataConsent) throw new UserError("The parent has to agree before you can keep this record.", "dataConsent");
  const parentPhone = readPhone(input.parentPhone, "parentPhone");
  const phone = input.phone.trim() ? readPhone(input.phone) : null;
  const name = tidyName(input.name);
  const parentName = tidyName(input.parentName);
  checkDiscount(actor, input);
  checkBirth(input.dateOfBirth, today);
  checkAge(academy.minimumAge, input.dateOfBirth, input.joinedOn);
  const [parentLogin, studentLogin] = await Promise.all([oneTimeLogin(), oneTimeLogin()]);
  return { input, academy, parentPhone, phone, name, parentName, parentLogin, studentLogin };
}

export async function saveAdmission(tx: Db, actor: Actor, ready: Awaited<ReturnType<typeof prepareAdmission>>, today: string) {
  const { input, academy, parentPhone, phone, name, parentName, parentLogin, studentLogin } = ready;
  const batch = await lockBatch(tx, actor, input.batchId);
  await checkSeat(tx, batch, today > input.joinedOn ? today : input.joinedOn);
  await checkNotAdmitted(tx, name, parentPhone);
  const [known] = await tx.select({ id: users.id, name: users.name }).from(users).where(eq(users.loginId, parentPhone));
  if (known) checkSamePerson(known, parentName, input.sameParent, "parentPhone");
  if (input.enquiryId !== null) await checkEnquiry(tx, actor, input.enquiryId);

  const year = today.slice(0, 4);
  const serial = await nextNumber(tx, `admission:${year}`);
  const admissionNo = `${academy.code}-${year}-${String(serial).padStart(4, "0")}`;

  const parent = known ?? (await tx.insert(users)
    .values({ role: "parent", name: parentName, loginId: parentPhone, phone: parentPhone, passwordHash: parentLogin.passwordHash })
    .returning({ id: users.id, name: users.name }))[0];
  const [login] = await tx.insert(users)
    .values({ role: "student", name, loginId: admissionNo, passwordHash: studentLogin.passwordHash })
    .returning({ id: users.id });

  const [student] = await tx.insert(students).values({
    admissionNo, userId: login.id, branchId: batch.branchId, name, classLevel: input.classLevel.trim(), school: input.school.trim(),
    dateOfBirth: input.dateOfBirth, phone, address: input.address.trim(), joinedOn: input.joinedOn,
  }).returning({ id: students.id });
  const studentId = student.id;

  await tx.insert(guardians).values({ studentId, userId: parent.id, relation: input.relation });
  await tx.insert(consents).values((input.whatsappConsent ? ["data", "whatsapp"] as const : ["data"] as const)
    .map((kind) => ({ studentId, kind, givenBy: parent.name, givenOn: today, recordedBy: actor.id })));
  if (input.documents.length) {
    await tx.insert(documents).values(input.documents.map((kind) => ({ studentId, kind, receivedOn: today })));
  }
  await joinBatch(tx, studentId, batch, input);

  if (input.enquiryId !== null) {
    await tx.update(enquiries).set({ status: "joined", studentId, nextCallOn: null }).where(eq(enquiries.id, input.enquiryId));
    await tx.insert(enquiryNotes).values({ enquiryId: input.enquiryId, authorId: actor.id, body: `Admitted as ${admissionNo}.` });
  }
  await recordChange(tx, actor, "admitted", "student", studentId, { admissionNo, batch: batch.name, discountPaise: input.discountPaise });

  return {
    studentId, admissionNo,
    parent: { name: parent.name, loginId: parentPhone, password: known ? null : parentLogin.password },
    student: { password: studentLogin.password },
  };
}

export function checkDiscount(actor: Actor, input: Joining) {
  if (input.discountPaise <= 0) return;
  if (!can(actor, "fees.adjust")) throw new UserError("Ask a manager to give a discount.", "discountPaise");
  if (!input.discountReason.trim()) throw new UserError("Write the reason for the discount.", "discountReason");
}

type Batch = typeof batches.$inferSelect;

/** Makes two people filling the last seat wait for each other. */
export async function lockBatch(tx: Db, actor: Actor, batchId: number): Promise<Batch> {
  const [batch] = await tx.select().from(batches).where(eq(batches.id, batchId)).for("update");
  if (!batch) throw new NotFoundError();
  requireBranch(actor, batch.branchId);
  return batch;
}

/** Puts the student in the batch and writes the fee plan for its course. */
export async function joinBatch(tx: Db, studentId: number, batch: Batch, input: Joining) {
  const [course] = await tx.select().from(courses).where(eq(courses.id, batch.courseId));
  if (input.discountPaise > course.feePaise) throw new UserError("The discount is more than the fee.", "discountPaise");
  await tx.insert(enrolments).values({ studentId, batchId: batch.id, joinedOn: input.joinedOn });
  const [plan] = await tx.insert(feePlans).values({
    studentId, courseId: course.id, title: course.name, feePaise: course.feePaise,
    discountPaise: input.discountPaise, discountReason: input.discountReason.trim(), openingPaidPaise: input.openingPaidPaise ?? 0,
    startsOn: input.joinedOn > batch.startsOn ? input.joinedOn : batch.startsOn, endsOn: batch.endsOn,
  }).returning({ id: feePlans.id });
  const parts = monthlyInstalments(course.feePaise - input.discountPaise, input.instalments, input.firstDueOn);
  if (parts.length) await tx.insert(instalments).values(parts.map((part) => ({ ...part, planId: plan.id })));
}

function checkAge(minimumAge: number | null, dateOfBirth: string | null, joinedOn: string) {
  if (minimumAge === null) return;
  if (!dateOfBirth) throw new UserError("Write the date of birth.", "dateOfBirth");
  if (addMonths(dateOfBirth, minimumAge * 12) > joinedOn) {
    throw new UserError(`Students must be at least ${minimumAge} to join.`, "dateOfBirth");
  }
}

/** The batch row must already be locked. */
export async function checkSeat(tx: Db, batch: Batch, onDate: string) {
  if (onDate > batch.endsOn) throw new UserError("This batch has ended.", "batchId");
  const [taken] = await tx.select({ n: count() }).from(enrolments).where(and(eq(enrolments.batchId, batch.id), or(isNull(enrolments.leftOn), gt(enrolments.leftOn, onDate))));
  if (taken.n >= batch.seats) throw new UserError(`${batch.name} is full (${taken.n} of ${batch.seats} seats).`, "batchId");
}

async function checkNotAdmitted(tx: Db, name: string, parentPhone: string) {
  const [twin] = await tx.select({ admissionNo: students.admissionNo }).from(students)
    .innerJoin(guardians, eq(guardians.studentId, students.id)).innerJoin(users, eq(users.id, guardians.userId))
    .where(and(eq(users.phone, parentPhone), isNull(students.leftOn), sql`lower(${students.name}) = lower(${name})`));
  if (twin) throw new UserError(`${name} is already admitted (${twin.admissionNo}).`, "name");
}

async function checkEnquiry(tx: Db, actor: Actor, id: number) {
  const [enquiry] = await tx.select().from(enquiries).where(eq(enquiries.id, id)).for("update");
  if (!enquiry) throw new NotFoundError();
  requireBranch(actor, enquiry.branchId);
  if (enquiry.status === "joined") throw new UserError("This enquiry has already joined.");
  requireDetails(enquiry);
}

/** Every enquiry comes with a number, so one without has had its details removed. Nothing more is done with it. */
export function requireDetails(enquiry: { phone: string }) {
  if (!enquiry.phone) throw new UserError("This family's details were removed.");
}
