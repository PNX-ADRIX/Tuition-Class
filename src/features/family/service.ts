import { asc, eq, inArray, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { batches, branches, courses, enrolments, students } from "@/db/schema";
import { childIds, requireChild } from "@/features/students/access";
import { classesBetween } from "@/features/timetable/service";
import type { Actor } from "@/lib/permissions";

/** The children a parent follows, or the student themselves. Those who left come last. */
export async function childrenOf(db: Db, actor: Actor) {
  const ids = await childIds(db, actor);
  if (!ids.length) return [];
  const [children, places] = await Promise.all([
    db.select({
      id: students.id, name: students.name, admissionNo: students.admissionNo, classLevel: students.classLevel, leftOn: students.leftOn,
      branchName: branches.name, branchPhone: branches.phone,
    })
      .from(students).innerJoin(branches, eq(branches.id, students.branchId))
      .where(inArray(students.id, ids)).orderBy(sql`${students.leftOn} is not null`, asc(students.name), asc(students.id)),
    db.select({ studentId: enrolments.studentId, id: batches.id, name: batches.name, courseName: courses.name, leftOn: enrolments.leftOn })
      .from(enrolments).innerJoin(batches, eq(batches.id, enrolments.batchId)).innerJoin(courses, eq(courses.id, batches.courseId))
      .where(inArray(enrolments.studentId, ids)).orderBy(asc(batches.name)),
  ]);
  return children.map((child) => ({
    ...child,
    batches: places.filter((place) => place.studentId === child.id && place.leftOn === null).map(({ id, name, courseName }) => ({ id, name, courseName })),
  }));
}

export type Child = Awaited<ReturnType<typeof childrenOf>>[number];

/** One child's classes, only for the days they are in each batch. */
export async function childClasses(db: Db, actor: Actor, studentId: number, range: { from: string; to: string }) {
  await requireChild(db, actor, studentId);
  const places = await db.select({ batchId: enrolments.batchId, joinedOn: enrolments.joinedOn, leftOn: enrolments.leftOn })
    .from(enrolments).where(eq(enrolments.studentId, studentId));
  const list = await classesBetween(db, { ...range, batchIds: [...new Set(places.map((place) => place.batchId))] });
  return list.filter((c) => places.some((place) => place.batchId === c.batchId && place.joinedOn <= c.date && (place.leftOn === null || place.leftOn > c.date)));
}
