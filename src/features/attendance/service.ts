import { and, asc, between, desc, eq, gt, inArray, isNull, lte, or, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { attendance, batches, classes, enrolments, messages, students, subjects, type AttendanceMark } from "@/db/schema";
import { recordChange } from "@/features/changes";
import { queueMessages, type Outgoing } from "@/features/messages/service";
import { absentFixedText, absentText } from "@/features/messages/texts";
import { getSettings } from "@/features/settings/service";
import { requireStaffOrFamily } from "@/features/students/access";
import { classRow, findClass, type DayClass } from "@/features/timetable/service";
import { addDays } from "@/lib/dates";
import { NotFoundError, UserError } from "@/lib/errors";
import { can, inBranch, requirePermission, type Actor } from "@/lib/permissions";

type ClassRef = { date: string; key: string };

async function findOwnClass(db: Db, actor: Actor, ref: ClassRef): Promise<DayClass> {
  requirePermission(actor, "attendance.mark");
  const day = await findClass(db, ref.date, ref.key);
  const allowed = day && (day.teacherId === actor.id || (can(actor, "attendance.anyDay") && inBranch(actor, day.branchId)));
  if (!allowed) throw new NotFoundError();
  return day;
}

/** Why the marks can't be saved now, or null when they can. */
function lockedBecause(actor: Actor, day: DayClass, today: string): string | null {
  if (day.status === "cancelled") return "This class was cancelled.";
  if (day.date > today) return "This class hasn't happened yet.";
  if (!can(actor, "attendance.anyDay") && today > addDays(day.date, 1)) return "Ask a manager to change attendance after the next day.";
  return null;
}

function studentsOn(db: Db, batchId: number, date: string) {
  return db.select({ id: students.id, name: students.name, admissionNo: students.admissionNo })
    .from(enrolments).innerJoin(students, eq(students.id, enrolments.studentId))
    .where(and(eq(enrolments.batchId, batchId), lte(enrolments.joinedOn, date), or(isNull(enrolments.leftOn), gt(enrolments.leftOn, date))))
    .orderBy(asc(students.name), asc(students.id));
}

export async function registerFor(db: Db, actor: Actor, ref: ClassRef, today: string) {
  const day = await findOwnClass(db, actor, ref);
  const [people, marks] = await Promise.all([
    studentsOn(db, day.batchId, day.date),
    db.select().from(attendance).where(eq(attendance.classId, day.classId ?? 0)),
  ]);
  const byStudent = new Map(marks.map((row) => [row.studentId, row.mark]));
  return { day, locked: lockedBecause(actor, day, today), students: people.map((person) => ({ ...person, mark: byStudent.get(person.id) ?? null })) };
}

export type Register = ClassRef & { topic: string; marks: Record<number, AttendanceMark> };

export async function saveAttendance(db: Db, actor: Actor, input: Register, today: string): Promise<void> {
  const academy = await getSettings(db);
  await db.transaction(async (tx) => {
    const day = await findOwnClass(tx, actor, input);
    const locked = lockedBecause(actor, day, today);
    if (locked) throw new UserError(locked);

    const people = await studentsOn(tx, day.batchId, day.date);
    const known = new Set(people.map((person) => person.id));
    if (Object.keys(input.marks).some((id) => !known.has(Number(id)))) throw new UserError("The student list has changed. Open the class again.");
    const missing = people.filter((person) => !input.marks[person.id]).length;
    if (missing) throw new UserError(`Mark every student first. ${missing} ${missing === 1 ? "is" : "are"} left.`);

    const classId = await classRow(tx, day);
    const before = new Map((await tx.select().from(attendance).where(eq(attendance.classId, classId))).map((row) => [row.studentId, row.mark]));
    await tx.update(classes).set({ status: "held", topic: input.topic.trim() }).where(eq(classes.id, classId));
    if (people.length) {
      await tx.insert(attendance)
        .values(people.map((person) => ({ classId, studentId: person.id, mark: input.marks[person.id], markedBy: actor.id })))
        .onConflictDoUpdate({
          target: [attendance.classId, attendance.studentId],
          set: { mark: sql`excluded.mark`, markedBy: actor.id, markedAt: sql`now()` },
          setWhere: sql`${attendance.mark} <> excluded.mark`,
        });
    }
    await tellParents(tx, day, classId, input.marks, academy, today);

    const corrected = people.filter((person) => before.has(person.id) && before.get(person.id) !== input.marks[person.id]);
    if (corrected.length) {
      await recordChange(tx, actor, "corrected attendance", "class", classId, {
        changes: corrected.map((person) => ({ studentId: person.id, from: before.get(person.id), to: input.marks[person.id] })),
      });
    }
  });
}

/**
  Compares each mark with what the parent was last told, so every correction ends in the right place:
  nothing sent yet means the waiting message is dropped, and an absence already sent gets a correction.
*/
async function tellParents(tx: Db, day: DayClass, classId: number, marks: Record<number, AttendanceMark>, academy: { name: string; phone: string }, today: string) {
  const ofClass = and(eq(messages.kind, "absent"), sql`split_part(${messages.eventKey}, ':', 2) = ${String(classId)}`);
  await tx.update(messages).set({ status: "withdrawn" }).where(and(ofClass, eq(messages.status, "waiting")));
  const sent = await tx.select({ studentId: messages.studentId, key: messages.eventKey }).from(messages)
    .where(and(ofClass, eq(messages.status, "sent"))).orderBy(asc(messages.sentAt), asc(messages.id));

  const about = { subject: day.subjectName, date: day.date, startTime: day.startTime };
  const outgoing = Object.entries(marks).flatMap(([id, mark]): Outgoing[] => {
    const studentId = Number(id);
    const told = sent.filter((message) => message.studentId === studentId);
    const believesAbsent = told.at(-1)?.key.startsWith("absent:") ?? false;
    if ((mark === "absent") === believesAbsent) return [];
    return [mark === "absent"
      ? { studentId, kind: "absent", eventKey: `absent:${classId}:${studentId}:${told.length}`, body: absentText(academy, about) }
      : { studentId, kind: "absent", eventKey: `absent-fixed:${classId}:${studentId}:${told.length}`, body: absentFixedText(academy, about) }];
  });
  await queueMessages(tx, outgoing, today);
}

export type AttendanceSummary = Record<AttendanceMark, number> & { percent: number | null };

/** Late counts as there. Leave, and classes nobody marked, count neither way. */
export function summarise(marks: AttendanceMark[]): AttendanceSummary {
  const tally = { present: 0, late: 0, absent: 0, leave: 0 };
  for (const mark of marks) tally[mark]++;
  const there = tally.present + tally.late;
  const counted = there + tally.absent;
  return { ...tally, percent: counted ? Math.round((there / counted) * 100) : null };
}

export async function attendanceFor(db: Db, actor: Actor, studentId: number, range: { from: string; to: string }) {
  await requireStaffOrFamily(db, actor, "students.view", studentId);
  const days = await db.select({
    date: classes.onDate, startTime: classes.startTime, subjectName: subjects.name, batchName: batches.name, topic: classes.topic, mark: attendance.mark,
  })
    .from(attendance).innerJoin(classes, eq(classes.id, attendance.classId))
    .innerJoin(subjects, eq(subjects.id, classes.subjectId)).innerJoin(batches, eq(batches.id, classes.batchId))
    .where(and(eq(attendance.studentId, studentId), between(classes.onDate, range.from, range.to)))
    .orderBy(desc(classes.onDate), desc(classes.startTime));
  return { days, summary: summarise(days.map((day) => day.mark)) };
}

/** Attendance for many students at once, for lists and reports. */
export async function summariesFor(db: Db, studentIds: number[], range: { from: string; to: string }) {
  if (!studentIds.length) return new Map<number, AttendanceSummary>();
  const rows = await db.select({ studentId: attendance.studentId, mark: attendance.mark }).from(attendance)
    .innerJoin(classes, eq(classes.id, attendance.classId))
    .where(and(inArray(attendance.studentId, studentIds), between(classes.onDate, range.from, range.to)));
  return new Map(studentIds.map((id) => [id, summarise(rows.filter((row) => row.studentId === id).map((row) => row.mark))]));
}
