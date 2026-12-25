import type { Db } from "@/db/client";
import { eq } from "drizzle-orm";
import { batches, consents, courses, enrolments, feePlans, guardians, instalments, rooms, slots, students, subjects, users } from "@/db/schema";
import { addMonths } from "@/lib/dates";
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

type StudentOptions = {
  name?: string; parentName?: string; parentPhone?: string; whatsapp?: boolean; joinedOn?: string;
  /** Rupees for each instalment, due on the first of each month from April. */
  instalments?: number[];
};

/** A student with a parent, a place in the batch and a fee plan, written straight to the tables. */
export async function addStudent(db: Db, a: Pick<Academy, "branch" | "batch" | "course">, options: StudentOptions = {}) {
  const n = next();
  const { name = `Student ${n}`, parentName = `Parent ${n}`, parentPhone = `8${100_000_000 + n}`, whatsapp = true, joinedOn = "2026-04-01", instalments: amounts = [6000, 6000, 6000, 6000] } = options;
  const [existing] = await db.select().from(users).where(eq(users.loginId, parentPhone));
  const [parentUser] = existing ? [existing] : await db.insert(users)
    .values({ role: "parent", name: parentName, loginId: parentPhone, phone: parentPhone, passwordHash: "x", mustChangePassword: false }).returning();
  const [studentUser] = await db.insert(users).values({ role: "student", name, loginId: `T-${n}`, passwordHash: "x", mustChangePassword: false }).returning();
  const [student] = await db.insert(students)
    .values({ admissionNo: `T-${n}`, userId: studentUser.id, branchId: a.branch.id, name, classLevel: "Class 10", joinedOn }).returning();
  await db.insert(guardians).values({ studentId: student.id, userId: parentUser.id, relation: "Mother" });
  await db.insert(consents).values([
    { studentId: student.id, kind: "data" as const, givenBy: parentName, givenOn: joinedOn },
    ...(whatsapp ? [{ studentId: student.id, kind: "whatsapp" as const, givenBy: parentName, givenOn: joinedOn }] : []),
  ]);
  await db.insert(enrolments).values({ studentId: student.id, batchId: a.batch.id, joinedOn });
  const total = amounts.reduce((x, y) => x + y, 0) * 100;
  const [plan] = await db.insert(feePlans)
    .values({ studentId: student.id, courseId: a.course.id, title: a.course.name, feePaise: total, startsOn: "2026-04-01", endsOn: "2027-03-31" }).returning();
  if (amounts.length) {
    await db.insert(instalments).values(amounts.map((amount, i) => ({ planId: plan.id, dueOn: addMonths("2026-04-01", i), amountPaise: amount * 100 })));
  }
  const actor = (row: typeof users.$inferSelect): Actor => ({ id: row.id, role: row.role, name: row.name, branchId: row.branchId });
  return { student, plan, parent: actor(parentUser), login: actor(studentUser), parentPhone };
}
