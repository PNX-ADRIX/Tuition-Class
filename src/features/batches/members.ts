import { and, asc, eq, gt, isNull, lte, or } from "drizzle-orm";
import type { Db } from "@/db/client";
import { enrolments, students } from "@/db/schema";

/** Who was in a batch on one date. Someone who moved or left still belongs to their earlier days. */
export function studentsOn(db: Db, batchId: number, date: string) {
  return db.select({ id: students.id, name: students.name, admissionNo: students.admissionNo })
    .from(enrolments).innerJoin(students, eq(students.id, enrolments.studentId))
    .where(and(eq(enrolments.batchId, batchId), lte(enrolments.joinedOn, date), or(isNull(enrolments.leftOn), gt(enrolments.leftOn, date))))
    .orderBy(asc(students.name), asc(students.id));
}
