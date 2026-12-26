import { and, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { guardians, students } from "@/db/schema";
import { ownStudents } from "@/features/batches/access";
import { NotFoundError } from "@/lib/errors";
import { can, inBranch, type Actor, type Permission } from "@/lib/permissions";

const STUDENT_TABS = { details: "students.view", attendance: "attendance.mark", marks: "tests", fees: "fees.view" } as const satisfies Record<string, Permission>;
export type StudentTab = keyof typeof STUDENT_TABS;

/** The pages about one student that this person may open. */
export const studentTabs = (actor: Actor) => (Object.keys(STUDENT_TABS) as StudentTab[]).filter((tab) => can(actor, STUDENT_TABS[tab]));

/** The students this person may see as family: themselves, or their children. Staff can be parents too. */
export async function childIds(db: Db, actor: Actor): Promise<number[]> {
  const rows = actor.role === "student"
    ? await db.select({ id: students.id }).from(students).where(eq(students.userId, actor.id))
    : await db.select({ id: guardians.studentId }).from(guardians).where(eq(guardians.userId, actor.id));
  return rows.map((row) => row.id);
}

/** Anyone else's child looks the same as one that doesn't exist. */
export async function requireChild(db: Db, actor: Actor, studentId: number): Promise<void> {
  if (!(await childIds(db, actor)).includes(studentId)) throw new NotFoundError();
}

/** Staff with this permission in the student's branch (a teacher only for their own batches), or the student's own family. */
export async function requireStaffOrFamily(db: Db, actor: Actor, permission: Permission, studentId: number): Promise<void> {
  const [student] = await db.select({ branchId: students.branchId }).from(students).where(and(eq(students.id, studentId), ownStudents(actor, students.id)));
  if (student && can(actor, permission) && inBranch(actor, student.branchId)) return;
  await requireChild(db, actor, studentId);
}
