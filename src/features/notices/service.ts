import { and, desc, eq, inArray, isNull, ne, or, type SQL } from "drizzle-orm";
import type { Db } from "@/db/client";
import { ownBranch } from "@/db/filters";
import { batches, branches, enrolments, notices, students, users, type Audience } from "@/db/schema";
import { ownBatches } from "@/features/batches/access";
import { childIds } from "@/features/students/access";
import { NotFoundError, UserError } from "@/lib/errors";
import { isStaff, requireBranch, requirePermission, type Actor } from "@/lib/permissions";

export type NewNotice = { title: string; body: string; audience: Audience; branchId: number | null; batchId: number | null };

export async function createNotice(db: Db, actor: Actor, input: NewNotice, today: string) {
  requirePermission(actor, "notices");
  let { branchId, audience } = input;
  if (input.batchId !== null) {
    const [batch] = await db.select({ branchId: batches.branchId }).from(batches)
      .where(and(eq(batches.id, input.batchId), ownBranch(actor, batches.branchId), ownBatches(actor, batches.id)));
    if (!batch) throw new NotFoundError();
    branchId = batch.branchId;
    // A notice for one batch is always for its families. Its teachers see it too.
    audience = "families";
  } else if (actor.role === "teacher") {
    throw new UserError("Pick one of your batches.", "batchId");
  } else if (branchId === null) {
    if (actor.role !== "owner") throw new UserError("Only the owner can write to every branch.", "branchId");
  } else {
    requireBranch(actor, branchId);
  }
  const [row] = await db.insert(notices).values({
    title: input.title.trim(), body: input.body.trim(), audience, branchId, batchId: input.batchId, createdBy: actor.id, createdOn: today,
  }).returning({ id: notices.id });
  return row;
}

export async function deleteNotice(db: Db, actor: Actor, id: number) {
  requirePermission(actor, "notices");
  const [notice] = await db.select().from(notices).where(eq(notices.id, id));
  if (!notice || !mayRemove(actor, notice)) throw new NotFoundError();
  await db.delete(notices).where(eq(notices.id, id));
}

function mayRemove(actor: Actor, notice: { createdBy: number | null; branchId: number | null }) {
  if (actor.role === "owner" || notice.createdBy === actor.id) return true;
  return actor.role === "manager" && notice.branchId !== null && notice.branchId === actor.branchId;
}

/** Every notice this person should see, newest first. */
export const noticesFor = async (db: Db, actor: Actor, limit = 50) => list(db, actor, isStaff(actor) ? forStaff(actor) : await forFamily(db, actor), limit);

/** What the family pages show, also to staff whose own child studies here. */
export const familyNotices = async (db: Db, actor: Actor, limit = 50) => list(db, actor, await forFamily(db, actor), limit);

async function list(db: Db, actor: Actor, which: SQL | undefined, limit: number) {
  const rows = await db.select({
    id: notices.id, title: notices.title, body: notices.body, audience: notices.audience, createdOn: notices.createdOn, createdBy: notices.createdBy,
    branchId: notices.branchId, branchName: branches.name, batchName: batches.name, author: users.name,
  })
    .from(notices).leftJoin(branches, eq(branches.id, notices.branchId)).leftJoin(batches, eq(batches.id, notices.batchId))
    .leftJoin(users, eq(users.id, notices.createdBy))
    .where(which)
    .orderBy(desc(notices.createdOn), desc(notices.id)).limit(limit);
  return rows.map(({ createdBy, ...row }) => ({ ...row, canRemove: isStaff(actor) && mayRemove(actor, { createdBy, branchId: row.branchId }) }));
}

function forStaff(actor: Actor): SQL | undefined {
  const here = or(isNull(notices.branchId), ownBranch(actor, notices.branchId));
  if (actor.role === "owner") return undefined;
  if (actor.role === "teacher") return or(eq(notices.createdBy, actor.id), and(isNull(notices.batchId), here, ne(notices.audience, "families")), ownBatches(actor, notices.batchId));
  return here;
}

async function forFamily(db: Db, actor: Actor): Promise<SQL | undefined> {
  const ids = await childIds(db, actor);
  const current = ids.length
    ? await db.select({ branchId: students.branchId, batchId: enrolments.batchId }).from(students)
      .leftJoin(enrolments, and(eq(enrolments.studentId, students.id), isNull(enrolments.leftOn)))
      .where(and(inArray(students.id, ids), isNull(students.leftOn)))
    : [];
  if (!current.length) return inArray(notices.id, []);
  const batchIds = current.flatMap((row) => (row.batchId === null ? [] : [row.batchId]));
  return and(
    ne(notices.audience, "staff"),
    or(isNull(notices.branchId), inArray(notices.branchId, current.map((row) => row.branchId))),
    or(isNull(notices.batchId), inArray(notices.batchId, batchIds)),
  );
}
