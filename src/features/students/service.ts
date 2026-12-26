import { and, asc, desc, eq, inArray, isNotNull, isNull, ne, notInArray, or, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { contains, LIST_LIMIT, ownBranch } from "@/db/filters";
import {
  batches, branches, changes, claims, consents, courses, documents, enquiries, enquiryNotes, enrolments, feePlans, guardians, instalments,
  marks, messages, questions, refunds, sessions, students, users, type ConsentKind, type DocumentKind,
} from "@/db/schema";
import { ownStudents } from "@/features/batches/access";
import { recordChange } from "@/features/changes";
import { closeInstalments, refundOnLeaving } from "@/features/fees/ledger";
import { planLedger, replaceInstalments } from "@/features/fees/service";
import { getSettings } from "@/features/settings/service";
import { oneTimeLogin, readPhone } from "@/lib/auth/accounts";
import { addDays, formatDate } from "@/lib/dates";
import { NotFoundError, UserError } from "@/lib/errors";
import { can, requirePermission, type Actor } from "@/lib/permissions";
import { phoneDigits } from "@/lib/phone";
import { checkBirth, checkDiscount, checkSamePerson, checkSeat, joinBatch, lockBatch, tidyName, type Joining } from "./admission";

/* ---------- Reading ---------- */

export type StudentFilter = { view: "current" | "left"; search?: string; batchId?: number };

const batchNames = sql<string>`coalesce((select string_agg(${batches.name}, ', ' order by ${batches.name}) from ${enrolments} join ${batches} on ${batches.id} = ${enrolments.batchId} where ${enrolments.studentId} = ${students.id} and ${enrolments.leftOn} is null), '')`;

export async function listStudents(db: Db, actor: Actor, filter: StudentFilter, limit: number | null = LIST_LIMIT) {
  requirePermission(actor, "students.view");
  const contact = can(actor, "students.contact");
  const rows = await db.select({
    id: students.id, name: students.name, admissionNo: students.admissionNo, classLevel: students.classLevel, joinedOn: students.joinedOn,
    leftOn: students.leftOn, batchNames, parentName: users.name, parentPhone: users.phone,
  })
    .from(students)
    .leftJoin(guardians, and(eq(guardians.studentId, students.id), eq(guardians.isMain, true)))
    .leftJoin(users, eq(users.id, guardians.userId))
    .where(and(
      ownBranch(actor, students.branchId), ownStudents(actor, students.id),
      filter.view === "left" ? isNotNull(students.leftOn) : isNull(students.leftOn),
      filter.batchId === undefined ? undefined : inArray(students.id, db.select({ id: enrolments.studentId }).from(enrolments).where(and(eq(enrolments.batchId, filter.batchId), isNull(enrolments.leftOn)))),
      searchFilter(filter.search ?? "", contact),
    ))
    .orderBy(asc(students.name), asc(students.id)).limit(limit ?? 100_000);
  return contact ? rows : rows.map((row) => ({ ...row, parentName: null, parentPhone: null }));
}

/** People who can't see contact details can't find someone by them either. */
function searchFilter(text: string, contact: boolean) {
  if (!text.trim()) return undefined;
  const digits = phoneDigits(text);
  return or(
    contains(students.name, text), contains(students.admissionNo, text),
    contact ? contains(users.name, text) : undefined,
    contact && digits.length >= 3 ? contains(users.phone, digits) : undefined,
  );
}

export async function getStudent(db: Db, actor: Actor, studentId: number) {
  requirePermission(actor, "students.view");
  const student = await findStudent(db, actor, studentId);
  const [[branch], places, people, agreed, papers] = await Promise.all([
    db.select({ name: branches.name }).from(branches).where(eq(branches.id, student.branchId)),
    db.select({ batchId: batches.id, name: batches.name, courseId: batches.courseId, courseName: courses.name, joinedOn: enrolments.joinedOn, leftOn: enrolments.leftOn })
      .from(enrolments).innerJoin(batches, eq(batches.id, enrolments.batchId)).innerJoin(courses, eq(courses.id, batches.courseId))
      .where(eq(enrolments.studentId, studentId)).orderBy(desc(enrolments.joinedOn), desc(enrolments.id)),
    db.select({ userId: users.id, name: users.name, phone: users.phone, role: users.role, relation: guardians.relation, isMain: guardians.isMain, loginId: users.loginId })
      .from(guardians).innerJoin(users, eq(users.id, guardians.userId)).where(eq(guardians.studentId, studentId)).orderBy(desc(guardians.isMain), asc(users.name)),
    db.select().from(consents).where(eq(consents.studentId, studentId)).orderBy(asc(consents.id)),
    db.select({ kind: documents.kind, receivedOn: documents.receivedOn }).from(documents).where(eq(documents.studentId, studentId)),
  ]);
  const { phone, address, ...rest } = student;
  return {
    ...rest, branchName: branch.name, batches: places,
    contact: can(actor, "students.contact") ? { phone, address, guardians: people, consents: agreed, documents: papers } : null,
  };
}

async function findStudent(db: Db, actor: Actor, studentId: number, lock = false) {
  const query = db.select().from(students).where(and(eq(students.id, studentId), ownBranch(actor, students.branchId), ownStudents(actor, students.id)));
  const [student] = await (lock ? query.for("update") : query);
  if (!student) throw new NotFoundError();
  return student;
}

/* ---------- Details, parents, consent ---------- */

export type StudentDetails = { name: string; classLevel: string; school: string; dateOfBirth: string | null; phone: string; address: string };

export async function updateStudent(db: Db, actor: Actor, studentId: number, input: StudentDetails, today: string) {
  requirePermission(actor, "admissions");
  const student = await findStudent(db, actor, studentId);
  if (student.erasedOn) throw new UserError(ERASED);
  checkBirth(input.dateOfBirth, today);
  const name = tidyName(input.name);
  await db.transaction(async (tx) => {
    await tx.update(students).set({
      name, classLevel: input.classLevel.trim(), school: input.school.trim(), dateOfBirth: input.dateOfBirth,
      phone: input.phone.trim() ? readPhone(input.phone) : null, address: input.address.trim(),
    }).where(eq(students.id, studentId));
    if (student.userId) await tx.update(users).set({ name }).where(eq(users.id, student.userId));
    await recordChange(tx, actor, "edited details", "student", studentId);
  });
}

const ERASED = "This student's details were removed.";

export type GuardianDetails = { studentId: number; name: string; phone: string; relation: string };

export async function updateGuardian(db: Db, actor: Actor, input: GuardianDetails & { userId: number }) {
  requirePermission(actor, "admissions");
  await findStudent(db, actor, input.studentId);
  const phone = readPhone(input.phone);
  const name = tidyName(input.name);
  await db.transaction(async (tx) => {
    const parent = await findGuardian(tx, input.studentId, input.userId);
    if (parent.role !== "parent") throw new UserError("This parent is on the staff list. Change their details there.");
    const [taken] = await tx.select({ name: users.name }).from(users).where(and(eq(users.loginId, phone), ne(users.id, input.userId)));
    if (taken) throw new UserError(`${taken.name} already uses this number.`, "phone");
    await tx.update(users).set({ name, phone, loginId: phone }).where(eq(users.id, input.userId));
    await tx.update(guardians).set({ relation: input.relation }).where(and(eq(guardians.studentId, input.studentId), eq(guardians.userId, input.userId)));
    // Messages still waiting must not go to the old number.
    const children = tx.select({ id: guardians.studentId }).from(guardians).where(and(eq(guardians.userId, input.userId), eq(guardians.isMain, true)));
    await tx.update(messages).set({ toName: name, toPhone: phone }).where(and(eq(messages.status, "waiting"), inArray(messages.studentId, children)));
    await recordChange(tx, actor, "edited parent", "student", input.studentId, { phoneChanged: parent.phone !== phone });
  });
}

async function findGuardian(db: Db, studentId: number, userId: number) {
  const [row] = await db.select({ role: users.role, name: users.name, phone: users.phone }).from(guardians)
    .innerJoin(users, eq(users.id, guardians.userId)).where(and(eq(guardians.studentId, studentId), eq(guardians.userId, userId)));
  if (!row) throw new NotFoundError();
  return row;
}

/** A second parent with their own sign-in. Someone who already has an account keeps their password. */
export async function addGuardian(db: Db, actor: Actor, input: GuardianDetails & { sameParent?: number | null }) {
  requirePermission(actor, "admissions");
  await findStudent(db, actor, input.studentId);
  const phone = readPhone(input.phone);
  const login = await oneTimeLogin();
  return db.transaction(async (tx) => {
    const [known] = await tx.select({ id: users.id, name: users.name }).from(users).where(eq(users.loginId, phone));
    if (known) {
      const [linked] = await tx.select({ id: guardians.userId }).from(guardians).where(and(eq(guardians.studentId, input.studentId), eq(guardians.userId, known.id)));
      if (linked) throw new UserError(`${known.name} is already linked to this student.`, "phone");
      checkSamePerson(known, input.name, input.sameParent, "phone");
    }
    const parent = known ?? (await tx.insert(users)
      .values({ role: "parent", name: tidyName(input.name), loginId: phone, phone, passwordHash: login.passwordHash }).returning({ id: users.id, name: users.name }))[0];
    await tx.insert(guardians).values({ studentId: input.studentId, userId: parent.id, relation: input.relation, isMain: false });
    await recordChange(tx, actor, "added parent", "student", input.studentId, { userId: parent.id });
    return { userId: parent.id, name: parent.name, loginId: phone, password: known ? null : login.password };
  });
}

/** The main parent gets the WhatsApp messages. */
export async function setMainGuardian(db: Db, actor: Actor, input: { studentId: number; userId: number }) {
  requirePermission(actor, "admissions");
  await findStudent(db, actor, input.studentId);
  await db.transaction(async (tx) => {
    const parent = await findGuardian(tx, input.studentId, input.userId);
    const parents = await tx.update(guardians).set({ isMain: sql`${guardians.userId} = ${input.userId}` })
      .where(eq(guardians.studentId, input.studentId)).returning({ isMain: guardians.isMain });
    if (!parents.some((row) => row.isMain)) throw new NotFoundError();
    if (parent.phone) {
      await tx.update(messages).set({ toName: parent.name, toPhone: parent.phone }).where(and(eq(messages.status, "waiting"), eq(messages.studentId, input.studentId)));
    }
    await recordChange(tx, actor, "changed main parent", "student", input.studentId, { userId: input.userId });
  });
}

/** This parent can no longer see the child. */
export async function removeGuardian(db: Db, actor: Actor, input: { studentId: number; userId: number }) {
  requirePermission(actor, "admissions");
  await findStudent(db, actor, input.studentId);
  await db.transaction(async (tx) => {
    await findGuardian(tx, input.studentId, input.userId);
    // Asked in the delete itself: a colleague may be making this parent the main contact right now.
    const removed = await tx.delete(guardians)
      .where(and(eq(guardians.studentId, input.studentId), eq(guardians.userId, input.userId), eq(guardians.isMain, false)))
      .returning({ userId: guardians.userId });
    if (!removed.length) throw new UserError("Make another parent the main contact first.");
    await recordChange(tx, actor, "removed parent", "student", input.studentId, { userId: input.userId });
  });
}

export async function setConsent(db: Db, actor: Actor, input: { studentId: number; kind: ConsentKind; given: boolean; by: string }, today: string) {
  requirePermission(actor, "admissions");
  const student = await findStudent(db, actor, input.studentId);
  if (input.kind === "data" && !input.given && !student.leftOn) throw new UserError("Mark the student as left first.");
  await db.transaction(async (tx) => {
    const open = and(eq(consents.studentId, input.studentId), eq(consents.kind, input.kind), isNull(consents.withdrawnOn));
    const [current] = await tx.select({ id: consents.id }).from(consents).where(open);
    if (input.given && !current) {
      if (!input.by.trim()) throw new UserError("Write who agreed.", "by");
      await tx.insert(consents).values({ studentId: input.studentId, kind: input.kind, givenBy: tidyName(input.by), givenOn: today, recordedBy: actor.id });
    }
    if (!input.given) {
      await tx.update(consents).set({ withdrawnOn: today }).where(open);
      if (input.kind === "whatsapp") await withdrawWaiting(tx, input.studentId);
    }
    await recordChange(tx, actor, input.given ? "gave consent" : "withdrew consent", "student", input.studentId, { kind: input.kind });
  });
}

/** Which papers the office has. A paper keeps the day it came in. */
export async function saveDocuments(db: Db, actor: Actor, input: { studentId: number; kinds: DocumentKind[] }, today: string) {
  requirePermission(actor, "admissions");
  await findStudent(db, actor, input.studentId);
  await db.transaction(async (tx) => {
    await tx.delete(documents).where(and(eq(documents.studentId, input.studentId), notInArray(documents.kind, input.kinds)));
    if (input.kinds.length) await tx.insert(documents).values(input.kinds.map((kind) => ({ studentId: input.studentId, kind, receivedOn: today }))).onConflictDoNothing();
  });
}

async function withdrawWaiting(tx: Db, studentId: number) {
  await tx.update(messages).set({ status: "withdrawn" }).where(and(eq(messages.studentId, studentId), eq(messages.status, "waiting")));
}

/* ---------- Batches ---------- */

export async function moveToBatch(db: Db, actor: Actor, input: { studentId: number; fromBatchId: number; toBatchId: number; onDate: string }) {
  requirePermission(actor, "admissions");
  await db.transaction(async (tx) => {
    const student = await findStudent(tx, actor, input.studentId, true);
    const target = await lockBatch(tx, actor, input.toBatchId);
    const places = await tx.select({ id: enrolments.id, batchId: enrolments.batchId, joinedOn: enrolments.joinedOn }).from(enrolments)
      .where(and(eq(enrolments.studentId, student.id), isNull(enrolments.leftOn)));
    if (places.some((place) => place.batchId === target.id)) throw new UserError(`${student.name} is already in ${target.name}.`, "toBatchId");
    const place = places.find((item) => item.batchId === input.fromBatchId);
    if (!place) throw new NotFoundError();
    const [current] = await tx.select({ name: batches.name, courseId: batches.courseId, endsOn: batches.endsOn }).from(batches).where(eq(batches.id, input.fromBatchId));
    if (current.courseId !== target.courseId) throw new UserError("That batch is for another course.", "toBatchId");
    if (input.onDate < place.joinedOn) throw new UserError("The student joined after this date.", "onDate");
    await checkSeat(tx, target, input.onDate);
    await tx.update(enrolments).set({ leftOn: input.onDate }).where(eq(enrolments.id, place.id));
    await tx.insert(enrolments).values({ studentId: student.id, batchId: target.id, joinedOn: input.onDate });
    // The same fee now pays for the days up to the end of the new batch.
    await tx.update(feePlans).set({ endsOn: target.endsOn })
      .where(and(eq(feePlans.studentId, student.id), eq(feePlans.courseId, target.courseId), eq(feePlans.endsOn, current.endsOn), isNull(feePlans.closedOn)));
    // Only the owner can reach batches in two branches.
    if (student.branchId !== target.branchId) await tx.update(students).set({ branchId: target.branchId }).where(eq(students.id, student.id));
    await recordChange(tx, actor, "moved batch", "student", student.id, { from: current.name, to: target.name, onDate: input.onDate });
  });
}

/** A second course, or a student who left and comes back. Each course has its own fee plan. */
export async function enrolStudent(db: Db, actor: Actor, input: Joining & { studentId: number }, today: string) {
  requirePermission(actor, "admissions");
  checkDiscount(actor, input);
  await db.transaction(async (tx) => {
    const student = await findStudent(tx, actor, input.studentId, true);
    if (student.erasedOn) throw new UserError(ERASED);
    const batch = await lockBatch(tx, actor, input.batchId);
    if (batch.branchId !== student.branchId) throw new UserError("Pick a batch in the student's branch.", "batchId");
    const [same] = await tx.select({ id: feePlans.id }).from(feePlans)
      .where(and(eq(feePlans.studentId, student.id), eq(feePlans.courseId, batch.courseId), isNull(feePlans.closedOn), sql`${feePlans.endsOn} >= ${input.joinedOn}`));
    if (same) throw new UserError(`${student.name} already takes this course. Move them to the other batch instead.`, "batchId");
    await checkSeat(tx, batch, today > input.joinedOn ? today : input.joinedOn);
    await joinBatch(tx, student.id, batch, input);
    if (student.leftOn) {
      await tx.update(students).set({ leftOn: null, leftReason: "" }).where(eq(students.id, student.id));
      if (student.userId) await tx.update(users).set({ active: true }).where(eq(users.id, student.userId));
    }
    await recordChange(tx, actor, student.leftOn ? "rejoined" : "added course", "student", student.id, { batch: batch.name, discountPaise: input.discountPaise });
  });
}

/* ---------- Leaving ---------- */

/** Why a day can't be the student's last one, or null when it can. */
export function lastDayProblem(joinedOn: string, leftOn: string, today: string) {
  if (joinedOn > today) return `The student joins on ${formatDate(joinedOn)}, and can't be marked as left before that day.`;
  if (leftOn > today) return "The leaving date can't be in the future.";
  if (leftOn < joinedOn) return `The student joined after this date, on ${formatDate(joinedOn)}.`;
  return null;
}

/** What each open fee plan comes to if the student leaves on this date. */
export async function leavingPreview(db: Db, actor: Actor, studentId: number, leftOn: string) {
  requirePermission(actor, "fees.adjust");
  await findStudent(db, actor, studentId);
  const plans = await db.select().from(feePlans).where(and(eq(feePlans.studentId, studentId), isNull(feePlans.closedOn))).orderBy(asc(feePlans.id));
  return Promise.all(plans.map((plan) => settlePlan(db, plan, leftOn)));
}

async function settlePlan(db: Db, plan: typeof feePlans.$inferSelect, leftOn: string) {
  const ledger = await planLedger(db, plan.id, leftOn);
  const chargesPaise = ledger.lines.filter((line) => line.kind === "charge").reduce((total, line) => total + line.amountPaise, 0);
  const { usedFeePaise, refundPaise } = refundOnLeaving({
    startsOn: plan.startsOn, endsOn: plan.endsOn, leftOn, feePaise: plan.feePaise - plan.discountPaise, chargesPaise, paidPaise: ledger.paidPaise,
  });
  return {
    planId: plan.id, title: plan.title, paidPaise: ledger.paidPaise, chargesPaise, usedFeePaise, refundPaise,
    stillOwedPaise: Math.max(0, usedFeePaise + chargesPaise - ledger.paidPaise),
  };
}

export async function markLeft(db: Db, actor: Actor, input: { studentId: number; leftOn: string; reason: string }, today: string) {
  requirePermission(actor, "fees.adjust");
  const academy = await getSettings(db);
  await db.transaction(async (tx) => {
    const student = await findStudent(tx, actor, input.studentId, true);
    if (student.leftOn) throw new UserError("This student has already left.");
    if (!input.reason.trim()) throw new UserError("Write why the student is leaving.", "reason");
    const problem = lastDayProblem(student.joinedOn, input.leftOn, today);
    if (problem) throw new UserError(problem, "leftOn");

    const plans = await tx.select().from(feePlans).where(and(eq(feePlans.studentId, student.id), isNull(feePlans.closedOn))).for("update");
    if (plans.length) {
      const [waiting] = await tx.select({ id: claims.id }).from(claims).where(and(inArray(claims.planId, plans.map((plan) => plan.id)), eq(claims.status, "waiting")));
      if (waiting) throw new UserError("Check this family's waiting UPI payment first.");
    }
    for (const plan of plans) {
      const settled = await settlePlan(tx, plan, input.leftOn);
      const parts = await tx.select().from(instalments).where(eq(instalments.planId, plan.id));
      await replaceInstalments(tx, parts, closeInstalments(parts, settled.usedFeePaise, input.leftOn));
      await tx.update(feePlans).set({ closedOn: input.leftOn, closedFeePaise: settled.usedFeePaise }).where(eq(feePlans.id, plan.id));
      if (settled.refundPaise > 0) {
        await tx.insert(refunds).values({ planId: plan.id, amountPaise: settled.refundPaise, dueOn: addDays(input.leftOn, academy.refundWithinDays) });
      }
    }
    await tx.update(enrolments).set({ leftOn: input.leftOn })
      .where(and(eq(enrolments.studentId, student.id), or(isNull(enrolments.leftOn), sql`${enrolments.leftOn} > ${input.leftOn}`)));
    await tx.update(students).set({ leftOn: input.leftOn, leftReason: input.reason.trim() }).where(eq(students.id, student.id));
    // The parent keeps their login, to follow the refund and old receipts.
    if (student.userId) await closeLogin(tx, student.userId);
    await tx.update(messages).set({ status: "withdrawn" }).where(and(eq(messages.studentId, student.id), eq(messages.kind, "fee"), eq(messages.status, "waiting")));
    await recordChange(tx, actor, "marked as left", "student", student.id, { leftOn: input.leftOn, reason: input.reason.trim() });
  });
}

async function closeLogin(tx: Db, userId: number) {
  await tx.update(users).set({ active: false }).where(eq(users.id, userId));
  await tx.delete(sessions).where(eq(sessions.userId, userId));
}

/** Removes the person at the family's request. Receipts, attendance and scores stay, without a name. */
export async function eraseStudent(db: Db, actor: Actor, studentId: number, today: string) {
  requirePermission(actor, "setup");
  await db.transaction(async (tx) => {
    const student = await findStudent(tx, actor, studentId, true);
    if (!student.leftOn) throw new UserError("Mark the student as left first.");
    const plans = await tx.select({ id: feePlans.id }).from(feePlans).where(eq(feePlans.studentId, studentId));
    for (const plan of plans) {
      const ledger = await planLedger(tx, plan.id, today);
      if (ledger.balancePaise || ledger.refundDuePaise) throw new UserError("Settle the fees or refund first.");
    }
    const parents = await tx.select({ id: users.id, role: users.role }).from(guardians).innerJoin(users, eq(users.id, guardians.userId)).where(eq(guardians.studentId, studentId));
    await tx.delete(guardians).where(eq(guardians.studentId, studentId));
    for (const parent of parents) {
      const [other] = await tx.select({ id: guardians.studentId }).from(guardians).where(eq(guardians.userId, parent.id));
      if (!other && parent.role === "parent") await eraseLogin(tx, parent.id);
    }
    if (student.userId) await eraseLogin(tx, student.userId);
    await tx.update(students)
      .set({ name: "Removed student", school: "", dateOfBirth: null, phone: null, address: "", leftReason: "", erasedOn: today }).where(eq(students.id, studentId));

    await tx.delete(messages).where(eq(messages.studentId, studentId));
    await tx.delete(questions).where(eq(questions.studentId, studentId));
    await tx.delete(documents).where(eq(documents.studentId, studentId));
    await tx.update(marks).set({ remark: "" }).where(eq(marks.studentId, studentId));
    await tx.update(consents).set({ givenBy: "Removed", withdrawnOn: sql`coalesce(${consents.withdrawnOn}, ${today})` }).where(eq(consents.studentId, studentId));
    const asked = await tx.update(enquiries).set({ studentName: "Removed", parentName: "", phone: "", message: "", referredBy: "" })
      .where(eq(enquiries.studentId, studentId)).returning({ id: enquiries.id });
    if (asked.length) await tx.delete(enquiryNotes).where(inArray(enquiryNotes.enquiryId, asked.map((row) => row.id)));
    // Why they left is in the history too, in words that can name the family.
    await tx.update(changes).set({ detail: sql`${changes.detail} - 'reason'` }).where(and(eq(changes.entity, "student"), eq(changes.entityId, studentId)));
    await recordChange(tx, actor, "removed personal details", "student", studentId);
  });
}

async function eraseLogin(tx: Db, userId: number) {
  await closeLogin(tx, userId);
  await tx.update(users).set({ name: "Removed", phone: null, loginId: `removed-${userId}`, passwordHash: "removed" }).where(eq(users.id, userId));
}
