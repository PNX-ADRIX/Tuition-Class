import { and, asc, avg, desc, eq, gte, inArray, isNotNull, isNull, sql, type SQL } from "drizzle-orm";
import type { Db } from "@/db/client";
import { LIST_LIMIT, ownBranch } from "@/db/filters";
import { batches, enrolments, exams, marks, students, subjects } from "@/db/schema";
import { ownBatches } from "@/features/batches/access";
import { studentsOn } from "@/features/batches/members";
import { recordChange } from "@/features/changes";
import { requireStaffOrFamily } from "@/features/students/access";
import { NotFoundError, UserError } from "@/lib/errors";
import { can, requirePermission, type Actor } from "@/lib/permissions";

export type NewExam = { batchId: number; subjectId: number; name: string; heldOn: string; maxMarks: number };

export async function createExam(db: Db, actor: Actor, input: NewExam, today: string) {
  requirePermission(actor, "tests");
  const [batch] = await db.select().from(batches).where(and(eq(batches.id, input.batchId), ownBranch(actor, batches.branchId), ownBatches(actor, batches.id)));
  if (!batch) throw new NotFoundError();
  requireRunning(batch, input.heldOn);
  const [row] = await db.insert(exams).values({ ...input, name: input.name.trim(), createdBy: actor.id }).returning({ id: exams.id });
  await recordChange(db, actor, "added test", "test", row.id, { name: input.name.trim(), on: today });
  return row;
}

function requireRunning(batch: { startsOn: string; endsOn: string }, heldOn: string) {
  if (heldOn < batch.startsOn || heldOn > batch.endsOn) throw new UserError("Pick a date while this batch is running.", "heldOn");
}

function selectExams(db: Db, where: SQL | undefined) {
  return db.select({
    id: exams.id, name: exams.name, heldOn: exams.heldOn, maxMarks: exams.maxMarks, publishedOn: exams.publishedOn,
    batchId: exams.batchId, batchName: batches.name, subjectId: exams.subjectId, subjectName: subjects.name,
    entered: sql<number>`(select count(*) from ${marks} where ${marks.examId} = ${exams.id})`.mapWith(Number),
  })
    .from(exams).innerJoin(batches, eq(batches.id, exams.batchId)).innerJoin(subjects, eq(subjects.id, exams.subjectId))
    .where(where).orderBy(desc(exams.heldOn), desc(exams.id));
}

export async function listExams(db: Db, actor: Actor, filter: { batchId?: number } = {}) {
  requirePermission(actor, "tests");
  return selectExams(db, and(
    ownBranch(actor, batches.branchId), ownBatches(actor, batches.id), filter.batchId === undefined ? undefined : eq(exams.batchId, filter.batchId),
  )).limit(LIST_LIMIT);
}

/** Where a test stands, the same on the list of tests and on Today. */
export function examStage(exam: { publishedOn: string | null; heldOn: string; entered: number }, today: string): "shown" | "coming" | "entered" | "missing" {
  if (exam.publishedOn) return "shown";
  if (exam.heldOn > today) return "coming";
  return exam.entered ? "entered" : "missing";
}

async function findExam(db: Db, actor: Actor, id: number) {
  requirePermission(actor, "tests");
  const [exam] = await selectExams(db, and(eq(exams.id, id), ownBranch(actor, batches.branchId), ownBatches(actor, batches.id)));
  if (!exam) throw new NotFoundError();
  return exam;
}

export async function getExam(db: Db, actor: Actor, id: number) {
  const exam = await findExam(db, actor, id);
  const [people, given] = await Promise.all([studentsOn(db, exam.batchId, exam.heldOn), db.select().from(marks).where(eq(marks.examId, id))]);
  const byStudent = new Map(given.map((row) => [row.studentId, row]));
  const list = people.map((person) => {
    const mark = byStudent.get(person.id);
    return { ...person, score: mark?.score ?? null, absent: mark !== undefined && mark.score === null, remark: mark?.remark ?? "" };
  });
  const scores = list.flatMap((person) => (person.score === null ? [] : [person.score]));
  return {
    ...exam, students: list, missing: list.filter((person) => person.score === null && !person.absent).length,
    average: scores.length ? round(scores.reduce((total, score) => total + score, 0) / scores.length) : null,
  };
}

const round = (value: number) => Math.round(value * 10) / 10;

/** Corrects a test, also while families see it. The list of changes keeps what it said before. */
export async function updateExam(db: Db, actor: Actor, id: number, input: Omit<NewExam, "batchId">, today: string) {
  await db.transaction(async (tx) => {
    await tx.select({ id: exams.id }).from(exams).where(eq(exams.id, id)).for("update");
    const exam = await findExam(tx, actor, id);
    const given = await tx.select({ studentId: marks.studentId, name: students.name, score: marks.score }).from(marks)
      .innerJoin(students, eq(students.id, marks.studentId)).where(eq(marks.examId, id)).orderBy(asc(students.name));
    const highest = Math.max(0, ...given.map((row) => row.score ?? 0));
    if (input.maxMarks < highest) throw new UserError(`A mark of ${highest} is already given, so the full marks can't be less.`, "maxMarks");

    if (input.heldOn !== exam.heldOn) {
      const [batch] = await tx.select().from(batches).where(eq(batches.id, exam.batchId));
      requireRunning(batch, input.heldOn);
      if (given.length && input.heldOn > today) throw new UserError("This test already has marks, so its date can't be in the future.", "heldOn");
      // The date decides who is on the list, and marks of someone who isn't on it could never be opened again.
      const listed = new Set((await studentsOn(tx, exam.batchId, input.heldOn)).map((person) => person.id));
      const lost = given.find((row) => !listed.has(row.studentId));
      if (lost) throw new UserError(`${lost.name} has marks for this test but wasn't in the batch on that day.`, "heldOn");
    }

    const values = { name: input.name.trim(), subjectId: input.subjectId, heldOn: input.heldOn, maxMarks: input.maxMarks };
    await tx.update(exams).set(values).where(eq(exams.id, id));
    const before = { name: exam.name, subjectId: exam.subjectId, heldOn: exam.heldOn, maxMarks: exam.maxMarks };
    await recordChange(tx, actor, "edited test", "test", id, { from: before, to: values, shown: exam.publishedOn !== null });
  });
}

/** An empty score that isn't "absent" means nobody has entered it yet. */
export type MarkEntry = { score: number | null; absent: boolean; remark: string };

export async function saveMarks(db: Db, actor: Actor, examId: number, entries: Record<number, MarkEntry>) {
  await db.transaction(async (tx) => {
    await tx.select({ id: exams.id }).from(exams).where(eq(exams.id, examId)).for("update");
    const exam = await getExam(tx, actor, examId);
    if (exam.publishedOn) throw new UserError("These marks are published. Ask a manager to hide them first.");
    const byId = new Map(exam.students.map((student) => [student.id, student]));
    const corrected: { studentId: number; from: number | null; to: number | null }[] = [];
    for (const [key, entry] of Object.entries(entries)) {
      const studentId = Number(key);
      const student = byId.get(studentId);
      if (!student) throw new UserError("The student list has changed. Open the test again.");
      const score = entry.absent ? null : entry.score;
      if (score !== null && !(score >= 0 && score <= exam.maxMarks)) throw new UserError(`${student.name}: marks must be from 0 to ${exam.maxMarks}.`, `score-${studentId}`);
      const given = entry.absent || score !== null;
      if (!given && entry.remark.trim()) throw new UserError(`Write ${student.name}'s marks, or tick Absent.`, `score-${studentId}`);
      if ((student.score !== null || student.absent) && student.score !== score) corrected.push({ studentId, from: student.score, to: score });
      if (!given) {
        await tx.delete(marks).where(and(eq(marks.examId, examId), eq(marks.studentId, studentId)));
        continue;
      }
      await tx.insert(marks).values({ examId, studentId, score, remark: entry.remark.trim() })
        .onConflictDoUpdate({ target: [marks.examId, marks.studentId], set: { score, remark: entry.remark.trim() } });
    }
    if (corrected.length) await recordChange(tx, actor, "changed marks", "test", examId, { changes: corrected });
  });
}

/** From now on families see the marks. */
export async function publishExam(db: Db, actor: Actor, id: number, today: string) {
  await db.transaction(async (tx) => {
    await tx.select({ id: exams.id }).from(exams).where(eq(exams.id, id)).for("update");
    const exam = await getExam(tx, actor, id);
    if (exam.publishedOn) throw new UserError("These marks are already published.");
    if (exam.heldOn > today) throw new UserError("This test hasn't happened yet.");
    if (exam.missing) throw new UserError(`Enter marks for every student first. ${exam.missing} ${exam.missing === 1 ? "is" : "are"} left.`);
    await tx.update(exams).set({ publishedOn: today }).where(eq(exams.id, id));
    await recordChange(tx, actor, "published marks", "test", id);
  });
}

export async function unpublishExam(db: Db, actor: Actor, id: number) {
  await findExam(db, actor, id);
  if (!can(actor, "attendance.anyDay")) throw new UserError("Ask a manager to hide published marks.");
  await db.update(exams).set({ publishedOn: null }).where(eq(exams.id, id));
  await recordChange(db, actor, "hid marks", "test", id);
}

export async function deleteExam(db: Db, actor: Actor, id: number) {
  const exam = await findExam(db, actor, id);
  if (exam.publishedOn) throw new UserError("Hide the marks first.");
  await db.delete(exams).where(and(eq(exams.id, id), isNull(exams.publishedOn)));
  await recordChange(db, actor, "deleted test", "test", id, { name: exam.name, batch: exam.batchName });
}

/* ---------- For families ---------- */

/** One child's published marks with the class average. No ranks, and no other child's marks. */
export async function resultsFor(db: Db, actor: Actor, studentId: number) {
  await requireStaffOrFamily(db, actor, "tests", studentId);
  const rows = await db.select({
    examId: exams.id, examName: exams.name, heldOn: exams.heldOn, maxMarks: exams.maxMarks, subjectName: subjects.name,
    score: marks.score, remark: marks.remark,
  })
    .from(marks).innerJoin(exams, eq(exams.id, marks.examId)).innerJoin(subjects, eq(subjects.id, exams.subjectId))
    .where(and(eq(marks.studentId, studentId), isNotNull(exams.publishedOn))).orderBy(desc(exams.heldOn), desc(exams.id));
  if (!rows.length) return [];
  const averages = await db.select({ examId: marks.examId, average: avg(marks.score).mapWith(Number) }).from(marks)
    .where(inArray(marks.examId, rows.map((row) => row.examId))).groupBy(marks.examId);
  const byExam = new Map(averages.map((row) => [row.examId, row.average]));
  return rows.map((row) => {
    const average = byExam.get(row.examId) ?? null;
    return { ...row, percent: row.score === null ? null : Math.round((row.score / row.maxMarks) * 100), average: average === null ? null : round(average) };
  });
}

export async function upcomingExams(db: Db, actor: Actor, studentId: number, today: string) {
  await requireStaffOrFamily(db, actor, "tests", studentId);
  return db.select({ id: exams.id, name: exams.name, heldOn: exams.heldOn, maxMarks: exams.maxMarks, subjectName: subjects.name })
    .from(exams).innerJoin(subjects, eq(subjects.id, exams.subjectId))
    .innerJoin(enrolments, and(eq(enrolments.batchId, exams.batchId), eq(enrolments.studentId, studentId), isNull(enrolments.leftOn)))
    .innerJoin(students, eq(students.id, enrolments.studentId))
    .where(gte(exams.heldOn, today)).orderBy(asc(exams.heldOn), asc(exams.id));
}
