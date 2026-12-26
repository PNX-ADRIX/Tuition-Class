import { and, asc, between, eq, gte, inArray, isNull, lte, ne, or, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { batches, classes, courses, rooms, slots, subjects, users } from "@/db/schema";
import { addDays, isTime, weekdayOf } from "@/lib/dates";
import { NotFoundError, UserError } from "@/lib/errors";
import { requireBranch, requirePermission, type Actor } from "@/lib/permissions";
import { findClashes, type Booking } from "./clashes";

/** A class on one date, whether or not anything has been saved about it yet. */
export type DayClass = Booking & {
  /** "s12" for a weekly class, "x45" for an extra one. With the date it names one class. */
  key: string;
  date: string;
  classId: number | null;
  slotId: number | null;
  branchId: number;
  courseName: string;
  subjectId: number;
  status: "planned" | "held" | "cancelled";
  topic: string;
  cancelReason: string;
  extra: boolean;
};

type Range = { from: string; to: string; branchId?: number; teacherId?: number; batchIds?: number[] };

export async function classesBetween(db: Db, range: Range): Promise<DayClass[]> {
  if (range.batchIds?.length === 0) return [];
  const scope = and(
    range.branchId === undefined ? undefined : eq(batches.branchId, range.branchId),
    range.batchIds ? inArray(batches.id, range.batchIds) : undefined,
  );
  const [weekly, saved] = await Promise.all([
    db.select({ slot: slots, ...names }).from(slots)
      .innerJoin(batches, eq(batches.id, slots.batchId)).innerJoin(courses, eq(courses.id, batches.courseId))
      .innerJoin(subjects, eq(subjects.id, slots.subjectId)).innerJoin(users, eq(users.id, slots.teacherId))
      .leftJoin(rooms, eq(rooms.id, slots.roomId))
      .where(and(scope, lte(slots.fromDate, range.to), or(isNull(slots.toDate), gte(slots.toDate, range.from)), lte(batches.startsOn, range.to), gte(batches.endsOn, range.from))),
    db.select({ row: classes, ...names }).from(classes)
      .innerJoin(batches, eq(batches.id, classes.batchId)).innerJoin(courses, eq(courses.id, batches.courseId))
      .innerJoin(subjects, eq(subjects.id, classes.subjectId)).innerJoin(users, eq(users.id, classes.teacherId))
      .leftJoin(rooms, eq(rooms.id, classes.roomId))
      .where(and(scope, between(classes.onDate, range.from, range.to))),
  ]);

  const savedByKey = new Map(saved.map((entry) => [`${entry.row.slotId}|${entry.row.onDate}`, entry]));
  const list: DayClass[] = [];
  const used = new Set<number>();
  for (let date = range.from; date <= range.to; date = addDays(date, 1)) {
    const weekday = weekdayOf(date);
    for (const entry of weekly) {
      const { slot } = entry;
      const runs = slot.weekday === weekday && slot.fromDate <= date && (slot.toDate === null || slot.toDate >= date)
        && entry.batchStartsOn <= date && entry.batchEndsOn >= date;
      if (!runs) continue;
      const change = savedByKey.get(`${slot.id}|${date}`);
      if (change) used.add(change.row.id);
      list.push(change ? fromSaved(change) : fromSlot(entry, date));
    }
  }
  for (const entry of saved) {
    // Extra classes, and classes already held in a weekly slot that was removed later.
    if (!used.has(entry.row.id) && (entry.row.slotId === null || entry.row.status === "held")) list.push(fromSaved(entry));
  }
  return list
    .filter((c) => range.teacherId === undefined || c.teacherId === range.teacherId)
    .sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime) || a.batchName.localeCompare(b.batchName));
}

const names = {
  batchName: batches.name, branchId: batches.branchId, batchStartsOn: batches.startsOn, batchEndsOn: batches.endsOn,
  courseName: courses.name, subjectName: subjects.name, teacherName: users.name, roomName: rooms.name,
};
type Names = {
  batchName: string; branchId: number; batchStartsOn: string; batchEndsOn: string;
  courseName: string; subjectName: string; teacherName: string; roomName: string | null;
};
type SlotRow = typeof slots.$inferSelect;
type ClassRow = typeof classes.$inferSelect;

const shared = (row: SlotRow | ClassRow, n: Names) => ({
  batchId: row.batchId, batchName: n.batchName, branchId: n.branchId, courseName: n.courseName,
  subjectId: row.subjectId, subjectName: n.subjectName, teacherId: row.teacherId, teacherName: n.teacherName,
  roomId: row.roomId, roomName: n.roomName, startTime: row.startTime, endTime: row.endTime,
});

function fromSlot(entry: Names & { slot: SlotRow }, date: string): DayClass {
  return {
    ...shared(entry.slot, entry), key: `s${entry.slot.id}`, date, classId: null, slotId: entry.slot.id,
    status: "planned", topic: "", cancelReason: "", extra: false,
  };
}

function fromSaved(entry: Names & { row: ClassRow }): DayClass {
  const { row } = entry;
  return {
    ...shared(row, entry), key: row.slotId === null ? `x${row.id}` : `s${row.slotId}`, date: row.onDate,
    classId: row.id, slotId: row.slotId, status: row.status, topic: row.topic, cancelReason: row.cancelReason, extra: row.slotId === null,
  };
}

export async function findClass(db: Db, date: string, key: string): Promise<DayClass | null> {
  const [, kind, id] = /^([sx])(\d{1,9})$/.exec(key) ?? [];
  if (!kind) return null;
  const table = kind === "s" ? slots : classes;
  const [row] = await db.select({ batchId: table.batchId }).from(table).where(eq(table.id, Number(id)));
  if (!row) return null;
  const list = await classesBetween(db, { from: date, to: date, batchIds: [row.batchId] });
  return list.find((c) => c.key === key) ?? null;
}

/** Gives a weekly class its own row for that date, once. */
export async function classRow(db: Db, day: DayClass): Promise<number> {
  if (day.classId) return day.classId;
  await db.insert(classes).values({
    batchId: day.batchId, slotId: day.slotId, onDate: day.date, startTime: day.startTime, endTime: day.endTime,
    subjectId: day.subjectId, teacherId: day.teacherId, roomId: day.roomId,
  }).onConflictDoNothing();
  const [row] = await db.select({ id: classes.id }).from(classes).where(and(eq(classes.slotId, day.slotId!), eq(classes.onDate, day.date)));
  return row.id;
}

/** Clashes are looked for in the whole academy, so the next person waits until this change is checked and saved. */
export function changeTimetable<T>(db: Db, change: (tx: Db) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    // The number means nothing. It only has to be the same for everyone.
    await tx.execute(sql`select pg_advisory_xact_lock(1)`);
    return change(tx);
  });
}

/* ---------- Changes to the weekly timetable ---------- */

export type NewSlot = {
  batchId: number; weekday: number; startTime: string; endTime: string; subjectId: number; teacherId: number; roomId: number | null;
};

export async function addSlot(db: Db, actor: Actor, input: NewSlot, today: string) {
  return changeTimetable(db, async (tx) => {
    const { batch, booking } = await checkBooking(tx, actor, input);
    const from = today > batch.startsOn ? today : batch.startsOn;
    if (from > batch.endsOn) throw new UserError("This batch has ended.");

    refuseClashes(await weeklyClashes(tx, booking, { weekday: input.weekday, from, to: batch.endsOn }));
    const [row] = await tx.insert(slots).values({ ...input, fromDate: from }).returning({ id: slots.id });
    refuseClashes(await clashesOnDates(tx, { from, to: batch.endsOn }, (c) => c.slotId === row.id));
    return row;
  });
}

/** Compares a weekly class with every other one that runs on that weekday between two dates. */
async function weeklyClashes(db: Db, booking: Booking, when: { weekday: number; from: string; to: string }, exceptBatchId?: number) {
  const others = await db.select({ slot: slots, ...names }).from(slots)
    .innerJoin(batches, eq(batches.id, slots.batchId)).innerJoin(courses, eq(courses.id, batches.courseId))
    .innerJoin(subjects, eq(subjects.id, slots.subjectId)).innerJoin(users, eq(users.id, slots.teacherId))
    .leftJoin(rooms, eq(rooms.id, slots.roomId))
    // Every branch: a teacher can't be in two places either.
    .where(and(
      eq(slots.weekday, when.weekday), lte(slots.fromDate, when.to), or(isNull(slots.toDate), gte(slots.toDate, when.from)),
      lte(batches.startsOn, when.to), gte(batches.endsOn, when.from), exceptBatchId === undefined ? undefined : ne(slots.batchId, exceptBatchId),
    ));
  return findClashes(booking, others.map((entry) => shared(entry.slot, entry)));
}

/** Extra classes and stand-in teachers are on single dates, so this goes day by day. Two plain weekly classes are left to weeklyClashes. */
async function clashesOnDates(db: Db, range: { from: string; to: string }, mine: (c: DayClass) => boolean): Promise<string[]> {
  const days = (await classesBetween(db, range)).filter((c) => c.status !== "cancelled");
  return days.filter(mine).flatMap((own) => findClashes(own, days
    .filter((other) => other.date === own.date && !mine(other) && (own.classId !== null || other.classId !== null))
    .map((other) => ({ ...other, onlyOn: other.date }))));
}

/** A batch that runs longer may meet another batch that was planned after it. Call this once the new dates are saved, and undo them if anything comes back. */
export async function clashesWithNewDates(db: Db, batchId: number, dates: { startsOn: string; endsOn: string }, today: string): Promise<string[]> {
  const from = today > dates.startsOn ? today : dates.startsOn;
  if (from > dates.endsOn) return [];
  const own = await db.select({ slot: slots, ...names }).from(slots)
    .innerJoin(batches, eq(batches.id, slots.batchId)).innerJoin(courses, eq(courses.id, batches.courseId))
    .innerJoin(subjects, eq(subjects.id, slots.subjectId)).innerJoin(users, eq(users.id, slots.teacherId))
    .leftJoin(rooms, eq(rooms.id, slots.roomId))
    .where(and(eq(slots.batchId, batchId), isNull(slots.toDate)));
  const weekly = (await Promise.all(own.map((entry) =>
    weeklyClashes(db, shared(entry.slot, entry), { weekday: entry.slot.weekday, from, to: dates.endsOn }, batchId)))).flat();
  return weekly.length ? weekly : clashesOnDates(db, { from, to: dates.endsOn }, (c) => c.batchId === batchId);
}

/** Stops a weekly class from today. Earlier days stay in the records. */
export async function endSlot(db: Db, actor: Actor, slotId: number, today: string) {
  requirePermission(actor, "batches.edit");
  const [row] = await db.select({ branchId: batches.branchId }).from(slots).innerJoin(batches, eq(batches.id, slots.batchId)).where(eq(slots.id, slotId));
  if (!row) throw new NotFoundError();
  requireBranch(actor, row.branchId);
  await db.update(slots).set({ toDate: addDays(today, -1) }).where(eq(slots.id, slotId));
}

async function checkBooking(db: Db, actor: Actor, input: Omit<NewSlot, "weekday">) {
  requirePermission(actor, "batches.edit");
  const [[batch], [subject], [teacher], [room]] = await Promise.all([
    db.select().from(batches).where(eq(batches.id, input.batchId)),
    db.select().from(subjects).where(eq(subjects.id, input.subjectId)),
    db.select().from(users).where(eq(users.id, input.teacherId)),
    db.select().from(rooms).where(eq(rooms.id, input.roomId ?? 0)),
  ]);
  if (!batch) throw new NotFoundError();
  requireBranch(actor, batch.branchId);
  if (!isTime(input.startTime) || !isTime(input.endTime)) throw new UserError("Pick a start and end time.", "startTime");
  if (input.startTime >= input.endTime) throw new UserError("The class must end after it starts.", "endTime");
  if (!subject) throw new UserError("Pick a subject.", "subjectId");
  // In a small academy the owner or manager often teaches too.
  if (!teacher?.active || !["teacher", "manager", "owner"].includes(teacher.role)) throw new UserError("Pick a teacher.", "teacherId");
  if (input.roomId !== null && room?.branchId !== batch.branchId) throw new UserError("Pick a room in this branch.", "roomId");
  const booking: Booking = {
    batchId: batch.id, batchName: batch.name, subjectName: subject.name, teacherId: teacher.id, teacherName: teacher.name,
    roomId: input.roomId, roomName: room?.name ?? null, startTime: input.startTime, endTime: input.endTime,
  };
  return { batch, booking };
}

function refuseClashes(clashes: string[]) {
  if (clashes.length) throw new UserError(clashes.join(" "), "clash");
}

/* ---------- Changes to one date ---------- */

type OneClass = { date: string; key: string };
const HELD = "Attendance is already saved for this class.";

async function findForChange(db: Db, actor: Actor, { date, key }: OneClass): Promise<DayClass> {
  requirePermission(actor, "batches.edit");
  const day = await findClass(db, date, key);
  if (!day) throw new NotFoundError();
  requireBranch(actor, day.branchId);
  if (day.status === "held") throw new UserError(HELD);
  return day;
}

/** The teacher may have saved the register after this class was read, so it's asked again while saving. */
async function saveChange(db: Db, day: DayClass, values: Partial<typeof classes.$inferInsert>): Promise<number> {
  const id = await classRow(db, day);
  const [row] = await db.update(classes).set(values).where(and(eq(classes.id, id), ne(classes.status, "held"))).returning({ id: classes.id });
  if (!row) throw new UserError(HELD);
  return id;
}

export async function cancelClass(db: Db, actor: Actor, input: OneClass & { reason: string }) {
  const day = await findForChange(db, actor, input);
  if (!input.reason.trim()) throw new UserError("Write why the class is cancelled.", "reason");
  return { ...day, classId: await saveChange(db, day, { status: "cancelled", cancelReason: input.reason.trim() }) };
}

export async function restoreClass(db: Db, actor: Actor, input: OneClass) {
  await changeTimetable(db, async (tx) => {
    const day = await findForChange(tx, actor, input);
    // An extra class at this very time took the free place. It wasn't planned to sit together with this one.
    refuseClashes(findClashes(day, await othersOn(tx, input.date, input.key), (other) => !other.extra));
    if (day.classId) await saveChange(tx, day, { status: "planned", cancelReason: "" });
  });
}

export async function setTeacherForDay(db: Db, actor: Actor, input: OneClass & { teacherId: number }) {
  await changeTimetable(db, async (tx) => {
    const day = await findForChange(tx, actor, input);
    const { booking } = await checkBooking(tx, actor, { ...day, teacherId: input.teacherId });
    refuseClashes(findClashes(booking, await othersOn(tx, input.date, input.key)));
    await saveChange(tx, day, { teacherId: input.teacherId });
  });
}

export async function addExtraClass(db: Db, actor: Actor, input: Omit<NewSlot, "weekday"> & { date: string }) {
  return changeTimetable(db, async (tx) => {
    const { batch, booking } = await checkBooking(tx, actor, input);
    if (input.date < batch.startsOn || input.date > batch.endsOn) throw new UserError("Pick a date while this batch is running.", "date");
    refuseClashes(findClashes(booking, await othersOn(tx, input.date)));
    const { date, ...values } = input;
    const [row] = await tx.insert(classes).values({ ...values, onDate: date, slotId: null }).returning({ id: classes.id });
    return { key: `x${row.id}` };
  });
}

async function othersOn(db: Db, date: string, exceptKey?: string) {
  return (await classesBetween(db, { from: date, to: date })).filter((c) => c.status !== "cancelled" && c.key !== exceptKey);
}

/** The weekly timetable of one branch or teacher, as it stands today. */
export async function weeklySlots(db: Db, filter: { branchId?: number; teacherId?: number; batchIds?: number[] }, today: string) {
  if (filter.batchIds?.length === 0) return [];
  const rows = await db.select({ slot: slots, ...names }).from(slots)
    .innerJoin(batches, eq(batches.id, slots.batchId)).innerJoin(courses, eq(courses.id, batches.courseId))
    .innerJoin(subjects, eq(subjects.id, slots.subjectId)).innerJoin(users, eq(users.id, slots.teacherId))
    .leftJoin(rooms, eq(rooms.id, slots.roomId))
    .where(and(
      filter.branchId === undefined ? undefined : eq(batches.branchId, filter.branchId),
      filter.teacherId === undefined ? undefined : eq(slots.teacherId, filter.teacherId),
      filter.batchIds ? inArray(slots.batchId, filter.batchIds) : undefined,
      or(isNull(slots.toDate), gte(slots.toDate, today)), gte(batches.endsOn, today),
    ))
    .orderBy(asc(slots.weekday), asc(slots.startTime), asc(batches.name));
  return rows.map((entry) => ({ ...shared(entry.slot, entry), id: entry.slot.id, weekday: entry.slot.weekday, fromDate: entry.slot.fromDate }));
}
