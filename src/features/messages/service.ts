import { and, asc, count, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { LIST_LIMIT, ownBranch } from "@/db/filters";
import { consents, guardians, messages, students, users, type MessageKind } from "@/db/schema";
import { NotFoundError } from "@/lib/errors";
import { requirePermission, type Actor } from "@/lib/permissions";

export type Outgoing = {
  studentId: number; kind: MessageKind;
  /** Names the event, such as "absent:12:7". One event never writes two messages. */
  eventKey: string;
  body: (to: { parent: string; student: string }) => string;
};

/** Writes messages to the main parent of each student who agreed to WhatsApp. */
export async function queueMessages(db: Db, items: Outgoing[], today: string) {
  if (!items.length) return;
  const people = await db.select({ studentId: students.id, student: students.name, parent: users.name, phone: users.phone })
    .from(guardians)
    .innerJoin(students, eq(students.id, guardians.studentId))
    .innerJoin(users, eq(users.id, guardians.userId))
    .innerJoin(consents, and(eq(consents.studentId, students.id), eq(consents.kind, "whatsapp"), isNull(consents.withdrawnOn)))
    .where(and(inArray(guardians.studentId, items.map((item) => item.studentId)), eq(guardians.isMain, true)));
  const byStudent = new Map(people.map((person) => [person.studentId, person]));
  const rows = items.flatMap((item) => {
    const to = byStudent.get(item.studentId);
    if (!to?.phone) return [];
    return [{ studentId: item.studentId, kind: item.kind, eventKey: item.eventKey, toName: to.parent, toPhone: to.phone, body: item.body(to), createdOn: today }];
  });
  if (!rows.length) return;
  await db.insert(messages).values(rows).onConflictDoUpdate({
    target: messages.eventKey,
    set: { status: "waiting", body: sql`excluded.body`, toName: sql`excluded.to_name`, toPhone: sql`excluded.to_phone`, createdOn: today },
    setWhere: eq(messages.status, "withdrawn"),
  });
}

/** Takes back messages that are still waiting. Returns the keys of those that had already gone out. */
export async function withdrawMessages(db: Db, eventKeys: string[]): Promise<string[]> {
  if (!eventKeys.length) return [];
  await db.update(messages).set({ status: "withdrawn" }).where(and(inArray(messages.eventKey, eventKeys), eq(messages.status, "waiting")));
  const sent = await db.select({ key: messages.eventKey }).from(messages).where(and(inArray(messages.eventKey, eventKeys), eq(messages.status, "sent")));
  return sent.map((row) => row.key);
}

export async function listMessages(db: Db, actor: Actor, status: "waiting" | "sent", kind?: MessageKind) {
  requirePermission(actor, "messages");
  return db.select({
    id: messages.id, kind: messages.kind, toName: messages.toName, toPhone: messages.toPhone, body: messages.body,
    createdOn: messages.createdOn, sentAt: messages.sentAt, studentId: students.id, studentName: students.name,
  })
    .from(messages).innerJoin(students, eq(students.id, messages.studentId))
    .where(and(eq(messages.status, status), kind && eq(messages.kind, kind), ownBranch(actor, students.branchId)))
    .orderBy(status === "waiting" ? asc(messages.id) : desc(messages.sentAt))
    .limit(LIST_LIMIT);
}

/** The message for one event, such as a receipt, if it still has to be sent. */
export async function waitingMessage(db: Db, actor: Actor, eventKey: string) {
  requirePermission(actor, "messages");
  const [row] = await db.select({ id: messages.id, toPhone: messages.toPhone, body: messages.body }).from(messages)
    .innerJoin(students, eq(students.id, messages.studentId))
    .where(and(eq(messages.eventKey, eventKey), eq(messages.status, "waiting"), ownBranch(actor, students.branchId)));
  return row ?? null;
}

export async function countWaiting(db: Db, actor: Actor): Promise<number> {
  requirePermission(actor, "messages");
  const [row] = await db.select({ n: count() }).from(messages).innerJoin(students, eq(students.id, messages.studentId))
    .where(and(eq(messages.status, "waiting"), ownBranch(actor, students.branchId)));
  return row.n;
}

export async function markSent(db: Db, actor: Actor, id: number, now = new Date()) {
  await settle(db, actor, id, { status: "sent", sentAt: now, sentBy: actor.id });
}

export async function skipMessage(db: Db, actor: Actor, id: number) {
  await settle(db, actor, id, { status: "skipped" });
}

async function settle(db: Db, actor: Actor, id: number, values: Partial<typeof messages.$inferInsert>) {
  requirePermission(actor, "messages");
  const [row] = await db.select({ id: messages.id }).from(messages).innerJoin(students, eq(students.id, messages.studentId))
    .where(and(eq(messages.id, id), ownBranch(actor, students.branchId)));
  if (!row) throw new NotFoundError();
  await db.update(messages).set(values).where(and(eq(messages.id, id), eq(messages.status, "waiting")));
}
