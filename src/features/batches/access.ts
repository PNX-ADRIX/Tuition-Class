import { sql, type SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import { enrolments, slots } from "@/db/schema";
import type { Actor } from "@/lib/permissions";

/* A teacher sees the batches they teach now, and the students in them. Everyone else on the staff sees their whole branch. */

export function ownBatches(actor: Actor, batchId: PgColumn): SQL | undefined {
  if (actor.role !== "teacher") return undefined;
  return sql`exists (select 1 from ${slots} where ${slots.batchId} = ${batchId} and ${slots.teacherId} = ${actor.id} and ${slots.toDate} is null)`;
}

export function ownStudents(actor: Actor, studentId: PgColumn): SQL | undefined {
  if (actor.role !== "teacher") return undefined;
  return sql`exists (
    select 1 from ${enrolments} join ${slots} on ${slots.batchId} = ${enrolments.batchId}
    where ${enrolments.studentId} = ${studentId} and ${enrolments.leftOn} is null and ${slots.teacherId} = ${actor.id} and ${slots.toDate} is null
  )`;
}
