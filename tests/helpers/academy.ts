import type { Db } from "@/db/client";
import { batches, courses, rooms, slots, subjects } from "@/db/schema";
import type { Actor } from "@/lib/permissions";
import { addBranch, addPerson } from "./people";

let counter = 0;
const next = () => ++counter;

export async function addSubject(db: Db, name = `Subject ${next()}`) {
  const [row] = await db.insert(subjects).values({ name }).returning();
  return row;
}

export async function addCourse(db: Db, values: Partial<typeof courses.$inferInsert> = {}) {
  const [row] = await db.insert(courses)
    .values({ name: `Course ${next()}`, classLevel: "Class 10", months: 12, feePaise: 24_000_00, ...values })
    .returning();
  return row;
}

export async function addBatch(db: Db, branchId: number, values: Partial<typeof batches.$inferInsert> = {}) {
  const courseId = values.courseId ?? (await addCourse(db)).id;
  const [row] = await db.insert(batches)
    .values({ branchId, courseId, name: `Batch ${next()}`, seats: 30, startsOn: "2026-04-01", endsOn: "2027-03-31", ...values })
    .returning();
  return row;
}

export async function addRoom(db: Db, branchId: number, name = `Room ${next()}`) {
  const [row] = await db.insert(rooms).values({ branchId, name, seats: 40 }).returning();
  return row;
}

/** One branch with a person in every role, a subject, a room and a batch taught on Fridays at 4 pm. */
export async function smallAcademy(db: Db) {
  const branch = await addBranch(db);
  const [owner, manager, counsellor, accountant, teacher] = await Promise.all([
    addPerson(db, "owner"), addPerson(db, "manager", branch.id), addPerson(db, "counsellor", branch.id),
    addPerson(db, "accountant", branch.id), addPerson(db, "teacher", branch.id),
  ]);
  const subject = await addSubject(db);
  const room = await addRoom(db, branch.id);
  const course = await addCourse(db);
  const batch = await addBatch(db, branch.id, { courseId: course.id });
  const slot = await addSlotRow(db, { batchId: batch.id, subjectId: subject.id, teacherId: teacher.id, roomId: room.id });
  return { branch, owner, manager, counsellor, accountant, teacher, subject, room, course, batch, slot };
}

export async function addSlotRow(db: Db, values: { batchId: number; subjectId: number; teacherId: number } & Partial<typeof slots.$inferInsert>) {
  const [row] = await db.insert(slots)
    .values({ weekday: 5, startTime: "16:00", endTime: "17:00", fromDate: "2026-04-01", ...values })
    .returning();
  return row;
}

export type Academy = Awaited<ReturnType<typeof smallAcademy>>;
export type { Actor };
