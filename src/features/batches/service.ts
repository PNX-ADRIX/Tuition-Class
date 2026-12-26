import { and, asc, count, eq, gt, gte, isNull, lt, lte, ne, sql, type SQL } from "drizzle-orm";
import type { Db } from "@/db/client";
import { ownBranch } from "@/db/filters";
import { batches, branches, courses, enrolments, feePlans, slots, students, users } from "@/db/schema";
import { recordChange } from "@/features/changes";
import { changeTimetable, clashesWithNewDates } from "@/features/timetable/service";
import { NotFoundError, UserError } from "@/lib/errors";
import { count as say } from "@/lib/labels";
import { requireBranch, requirePermission, type Actor } from "@/lib/permissions";
import { ownBatches } from "./access";

/* ---------- Courses ---------- */

export type CourseDetails = {
  name: string; classLevel: string; teaches: string; summary: string; months: number; feePaise: number; onWebsite: boolean; active: boolean;
};

export const listCourses = (db: Db) => db.select().from(courses).orderBy(asc(courses.name));

/** Changing the fee touches new admissions only. Students keep the fee they joined with. */
export async function saveCourse(db: Db, actor: Actor, id: number | null, input: CourseDetails) {
  requirePermission(actor, "setup");
  const values = { ...input, name: input.name.trim(), classLevel: input.classLevel.trim(), teaches: input.teaches.trim(), summary: input.summary.trim() };
  const [twin] = await db.select({ id: courses.id }).from(courses).where(and(sql`lower(${courses.name}) = lower(${values.name})`, id === null ? undefined : ne(courses.id, id)));
  if (twin) throw new UserError("There is already a course with this name.", "name");
  const [row] = id === null
    ? await db.insert(courses).values(values).returning({ id: courses.id })
    : await db.update(courses).set(values).where(eq(courses.id, id)).returning({ id: courses.id });
  if (!row) throw new NotFoundError();
  await recordChange(db, actor, id === null ? "added course" : "edited course", "course", row.id, { name: values.name, feePaise: values.feePaise });
  return row;
}

/* ---------- Batches ---------- */

export type BatchView = "running" | "coming" | "finished";

function selectBatches(db: Db, where: SQL | undefined) {
  return db.select({
    id: batches.id, name: batches.name, seats: batches.seats, startsOn: batches.startsOn, endsOn: batches.endsOn,
    branchId: batches.branchId, branchName: branches.name, courseId: batches.courseId, courseName: courses.name, feePaise: courses.feePaise,
    taken: sql<number>`(select count(*) from ${enrolments} where ${enrolments.batchId} = ${batches.id} and ${enrolments.leftOn} is null)`.mapWith(Number),
    teachers: sql<string>`coalesce((select string_agg(distinct ${users.name}, ', ') from ${slots} join ${users} on ${users.id} = ${slots.teacherId} where ${slots.batchId} = ${batches.id} and ${slots.toDate} is null), '')`,
  })
    .from(batches).innerJoin(branches, eq(branches.id, batches.branchId)).innerJoin(courses, eq(courses.id, batches.courseId))
    .where(where).orderBy(asc(batches.name), asc(batches.id));
}

export async function listBatches(db: Db, actor: Actor, filter: { view: BatchView }, today: string) {
  requirePermission(actor, "batches.view");
  const when = {
    running: and(lte(batches.startsOn, today), gte(batches.endsOn, today)),
    coming: gt(batches.startsOn, today),
    finished: lt(batches.endsOn, today),
  }[filter.view];
  return selectBatches(db, and(when, ownBranch(actor, batches.branchId), ownBatches(actor, batches.id)));
}

/** Batches a student can still join, for admission and moving. */
export async function openBatches(db: Db, actor: Actor, today: string) {
  requirePermission(actor, "batches.view");
  return selectBatches(db, and(gte(batches.endsOn, today), eq(courses.active, true), ownBranch(actor, batches.branchId)));
}

export async function getBatch(db: Db, actor: Actor, id: number, today: string) {
  requirePermission(actor, "batches.view");
  const [batch] = await selectBatches(db, and(eq(batches.id, id), ownBranch(actor, batches.branchId), ownBatches(actor, batches.id)));
  if (!batch) throw new NotFoundError();
  const members = await db.select({ id: students.id, name: students.name, admissionNo: students.admissionNo, joinedOn: enrolments.joinedOn })
    .from(enrolments).innerJoin(students, eq(students.id, enrolments.studentId))
    .where(and(eq(enrolments.batchId, id), isNull(enrolments.leftOn))).orderBy(asc(students.name), asc(students.id));
  const view: BatchView = batch.startsOn > today ? "coming" : batch.endsOn < today ? "finished" : "running";
  return { ...batch, view, students: members };
}

const PAST_END = "This date is in the past. Pick today or later.";

export type BatchDetails = { branchId: number; courseId: number; name: string; seats: number; startsOn: string; endsOn: string };

export async function saveBatch(db: Db, actor: Actor, id: number | null, input: BatchDetails, today = input.startsOn) {
  requirePermission(actor, "batches.edit");
  requireBranch(actor, input.branchId);
  if (input.endsOn <= input.startsOn) throw new UserError("The batch must end after it starts.", "endsOn");
  const name = input.name.trim();
  return changeTimetable(db, async (tx) => {
    const [course] = await tx.select({ id: courses.id }).from(courses).where(eq(courses.id, input.courseId));
    if (!course) throw new UserError("Pick a course.", "courseId");
    const [twin] = await tx.select({ id: batches.id }).from(batches)
      .where(and(eq(batches.branchId, input.branchId), sql`lower(${batches.name}) = lower(${name})`, id === null ? undefined : ne(batches.id, id)));
    if (twin) throw new UserError("This branch already has a batch with this name.", "name");
    if (id === null) {
      if (input.endsOn < today) throw new UserError(PAST_END, "endsOn");
      const [row] = await tx.insert(batches).values({ ...input, name }).returning({ id: batches.id });
      await recordChange(tx, actor, "added batch", "batch", row.id, { name });
      return row;
    }
    const [before] = await tx.select().from(batches).where(eq(batches.id, id)).for("update");
    if (!before) throw new NotFoundError();
    requireBranch(actor, before.branchId);
    if (before.branchId !== input.branchId) throw new UserError("A batch can't move to another branch. Make a new batch there.", "branchId");
    // Once a batch has finished any date is fine, so a wrong one can still be put right.
    if (input.endsOn < today && before.endsOn >= today) throw new UserError(PAST_END, "endsOn");
    const [open] = await tx.select({ n: count() }).from(enrolments).where(and(eq(enrolments.batchId, id), isNull(enrolments.leftOn)));
    if (input.seats < open.n) throw new UserError(`${open.n} students are already in this batch.`, "seats");
    const [ever] = await tx.select({ n: count() }).from(enrolments).where(eq(enrolments.batchId, id));
    if (before.courseId !== input.courseId && ever.n > 0) throw new UserError("Students have joined this batch, so its course can't change.", "courseId");
    const [later] = await tx.select({ n: count() }).from(enrolments).where(and(eq(enrolments.batchId, id), isNull(enrolments.leftOn), gt(enrolments.joinedOn, input.endsOn)));
    if (later.n) throw new UserError(`${say(later.n, "student joins", "students join")} after this date.`, "endsOn");
    await tx.update(batches).set({ ...input, name }).where(eq(batches.id, id));
    if (before.startsOn !== input.startsOn || before.endsOn !== input.endsOn) {
      const clashes = await clashesWithNewDates(tx, id, input, today);
      if (clashes.length) throw new UserError(clashes.join(" "), "endsOn");
      await moveFeePeriods(tx, before, input);
    }
    await recordChange(tx, actor, "edited batch", "batch", id, { name, seats: input.seats, startsOn: input.startsOn, endsOn: input.endsOn });
    return { id };
  });
}

/** Someone who leaves pays for the days they used of the whole batch, so the fee plans of its students follow its dates. */
async function moveFeePeriods(tx: Db, before: typeof batches.$inferSelect, now: { startsOn: string; endsOn: string }) {
  const firstDay = (batchStart: string) => sql`greatest(${enrolments.joinedOn}, ${batchStart}::date)`;
  await tx.update(feePlans)
    .set({
      // A student who came from another batch keeps the first day they had there.
      startsOn: sql`case when ${feePlans.startsOn} = ${firstDay(before.startsOn)} then ${firstDay(now.startsOn)} else ${feePlans.startsOn} end`,
      endsOn: now.endsOn,
    })
    .from(enrolments)
    .where(and(
      eq(enrolments.studentId, feePlans.studentId), eq(enrolments.batchId, before.id), isNull(enrolments.leftOn),
      // The same course in another year has other dates.
      eq(feePlans.courseId, before.courseId), eq(feePlans.endsOn, before.endsOn), isNull(feePlans.closedOn),
    ));
}
