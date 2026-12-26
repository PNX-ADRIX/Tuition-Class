import { and, asc, desc, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { siteResults, teacherProfiles, users } from "@/db/schema";
import { NotFoundError, UserError } from "@/lib/errors";
import { requirePermission, type Actor } from "@/lib/permissions";

/* What anyone can see on the public website. Nothing here takes an actor except the owner's own edits. */

export async function publicTeachers(db: Db) {
  return db.select({ name: users.name, qualification: teacherProfiles.qualification, teaches: teacherProfiles.teaches, about: teacherProfiles.about })
    .from(teacherProfiles).innerJoin(users, eq(users.id, teacherProfiles.userId))
    .where(and(eq(teacherProfiles.onWebsite, true), eq(users.active, true))).orderBy(asc(users.name));
}

export async function publicResults(db: Db) {
  return db.select({ studentName: siteResults.studentName, exam: siteResults.exam, score: siteResults.score, resultOn: siteResults.resultOn })
    .from(siteResults).where(eq(siteResults.onWebsite, true)).orderBy(desc(siteResults.resultOn), asc(siteResults.studentName));
}

/* ---------- The owner's list of results ---------- */

export type ResultDetails = { studentName: string; exam: string; score: string; resultOn: string; consentOn: string | null; onWebsite: boolean };

export async function listResults(db: Db, actor: Actor) {
  requirePermission(actor, "setup");
  return db.select().from(siteResults).orderBy(desc(siteResults.resultOn), asc(siteResults.studentName));
}

export async function saveResult(db: Db, actor: Actor, id: number | null, input: ResultDetails, today: string) {
  requirePermission(actor, "setup");
  if (input.resultOn > today) throw new UserError("The day the result came out can't be in the future.", "resultOn");
  if (input.onWebsite && !input.consentOn) throw new UserError("Write the date the student agreed.", "consentOn");
  if (input.consentOn && input.consentOn < input.resultOn) throw new UserError("The student has to agree after the result came out.", "consentOn");
  if (input.consentOn && input.consentOn > today) throw new UserError("The day the student agreed can't be in the future.", "consentOn");
  const values = { ...input, studentName: input.studentName.trim(), exam: input.exam.trim(), score: input.score.trim() };
  if (id === null) return (await db.insert(siteResults).values(values).returning({ id: siteResults.id }))[0];
  const [row] = await db.update(siteResults).set(values).where(eq(siteResults.id, id)).returning({ id: siteResults.id });
  if (!row) throw new NotFoundError();
  return row;
}

export async function deleteResult(db: Db, actor: Actor, id: number) {
  requirePermission(actor, "setup");
  await db.delete(siteResults).where(eq(siteResults.id, id));
}
