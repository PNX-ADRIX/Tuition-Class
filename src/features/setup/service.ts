import { and, asc, eq, gte, inArray, isNull, ne, notInArray, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { ownBranch } from "@/db/filters";
import { batches, branches, classes, guardians, rooms, sessions, slots, students, subjects, teacherProfiles, users, type Role } from "@/db/schema";
import { recordChange } from "@/features/changes";
import { tidyName } from "@/features/students/admission";
import { createAccount, readPhone, resetPassword } from "@/lib/auth/accounts";
import { NotFoundError, UserError } from "@/lib/errors";
import { can, requireBranch, requirePermission, type Actor } from "@/lib/permissions";
import { FULL_NUMBER, isFullNumber } from "@/lib/phone";

/* ---------- Branches, rooms, subjects ---------- */

export type BranchDetails = { name: string; area: string; city: string; phone: string; active: boolean };

/** The branches this person works with. */
export const listBranches = (db: Db, actor: Actor) => db.select().from(branches).where(ownBranch(actor, branches.id)).orderBy(asc(branches.name));

export async function saveBranch(db: Db, actor: Actor, id: number | null, input: BranchDetails, today: string) {
  requirePermission(actor, "setup");
  const values = { ...input, name: tidyName(input.name), area: input.area.trim(), city: input.city.trim(), phone: input.phone.trim() };
  if (values.phone && !isFullNumber(values.phone)) throw new UserError(FULL_NUMBER, "phone");
  const [twin] = await db.select({ id: branches.id }).from(branches).where(and(sql`lower(${branches.name}) = lower(${values.name})`, id === null ? undefined : ne(branches.id, id)));
  if (twin) throw new UserError("There is already a branch with this name.", "name");
  if (id !== null && !values.active) await requireNoBatches(db, id, today);
  const [row] = id === null
    ? await db.insert(branches).values(values).returning({ id: branches.id })
    : await db.update(branches).set(values).where(eq(branches.id, id)).returning({ id: branches.id });
  if (!row) throw new NotFoundError();
  await recordChange(db, actor, id === null ? "added branch" : "edited branch", "branch", row.id, { name: values.name });
  return row;
}

/** For closing a branch. One that is closed already can still be corrected. */
async function requireNoBatches(db: Db, branchId: number, today: string) {
  const left = await db.select({ name: batches.name }).from(batches).innerJoin(branches, eq(branches.id, batches.branchId))
    .where(and(eq(branches.id, branchId), eq(branches.active, true), gte(batches.endsOn, today))).orderBy(asc(batches.name));
  if (left.length) throw new UserError(`This branch still has ${left.map((batch) => batch.name).join(", ")}. It can be closed when its last batch has ended.`, "active");
}

export const listRooms = (db: Db, actor: Actor) =>
  db.select({ id: rooms.id, name: rooms.name, seats: rooms.seats, branchId: rooms.branchId, branchName: branches.name }).from(rooms)
    .innerJoin(branches, eq(branches.id, rooms.branchId)).where(ownBranch(actor, rooms.branchId)).orderBy(asc(branches.name), asc(rooms.name));

export async function saveRoom(db: Db, actor: Actor, id: number | null, input: { branchId: number; name: string; seats: number }) {
  requirePermission(actor, "batches.edit");
  requireBranch(actor, input.branchId);
  const values = { ...input, name: tidyName(input.name) };
  if (id !== null) await findRoom(db, actor, id);
  const [twin] = await db.select({ id: rooms.id }).from(rooms)
    .where(and(eq(rooms.branchId, input.branchId), sql`lower(${rooms.name}) = lower(${values.name})`, id === null ? undefined : ne(rooms.id, id)));
  if (twin) throw new UserError("There is already a room with this name.", "name");
  if (id === null) return (await db.insert(rooms).values(values).returning({ id: rooms.id }))[0];
  await db.update(rooms).set({ name: values.name, seats: values.seats }).where(eq(rooms.id, id));
  return { id };
}

async function findRoom(db: Db, actor: Actor, id: number) {
  const [room] = await db.select({ id: rooms.id }).from(rooms).where(and(eq(rooms.id, id), ownBranch(actor, rooms.branchId)));
  if (!room) throw new NotFoundError();
}

export async function removeRoom(db: Db, actor: Actor, id: number) {
  requirePermission(actor, "batches.edit");
  await findRoom(db, actor, id);
  const [[slot], [day]] = await Promise.all([
    db.select({ id: slots.id }).from(slots).where(eq(slots.roomId, id)).limit(1),
    db.select({ id: classes.id }).from(classes).where(eq(classes.roomId, id)).limit(1),
  ]);
  if (slot || day) throw new UserError("Classes use this room, so it can't be removed.");
  await db.delete(rooms).where(eq(rooms.id, id));
}

export const listSubjects = (db: Db) => db.select().from(subjects).orderBy(asc(subjects.name));

export async function saveSubject(db: Db, actor: Actor, id: number | null, name: string) {
  requirePermission(actor, "batches.edit");
  const tidy = tidyName(name);
  const [twin] = await db.select({ id: subjects.id }).from(subjects).where(and(sql`lower(${subjects.name}) = lower(${tidy})`, id === null ? undefined : ne(subjects.id, id)));
  if (twin) throw new UserError("There is already a subject with this name.", "name");
  if (id === null) return (await db.insert(subjects).values({ name: tidy }).returning({ id: subjects.id }))[0];
  await db.update(subjects).set({ name: tidy }).where(eq(subjects.id, id));
  return { id };
}

/* ---------- Staff ---------- */

const FAMILY: Role[] = ["parent", "student"];
export type StaffRole = Exclude<Role, "parent" | "student">;
export type StaffDetails = { name: string; phone: string; role: StaffRole; branchId: number | null };

export async function listStaff(db: Db, actor: Actor) {
  requirePermission(actor, "setup");
  return db.select({
    id: users.id, name: users.name, role: users.role, phone: users.phone, branchId: users.branchId, branchName: branches.name, active: users.active,
    neverSignedIn: users.mustChangePassword, qualification: teacherProfiles.qualification, teaches: teacherProfiles.teaches, about: teacherProfiles.about,
    onWebsite: teacherProfiles.onWebsite,
  })
    .from(users).leftJoin(branches, eq(branches.id, users.branchId)).leftJoin(teacherProfiles, eq(teacherProfiles.userId, users.id))
    .where(notInArray(users.role, FAMILY)).orderBy(asc(users.name), asc(users.id));
}

/** Everyone who can take a class: teachers, and owners and managers who also teach. */
export async function listTeachers(db: Db, actor: Actor) {
  requirePermission(actor, "batches.view");
  return db.select({ id: users.id, name: users.name, role: users.role, branchId: users.branchId }).from(users)
    .where(and(eq(users.active, true), inArray(users.role, ["teacher", "manager", "owner"]))).orderBy(sql`${users.role} <> 'teacher'`, asc(users.name));
}

/** People an enquiry can be given to. */
export async function listCounsellors(db: Db, actor: Actor, branchId: number) {
  requirePermission(actor, "enquiries");
  requireBranch(actor, branchId);
  return db.select({ id: users.id, name: users.name }).from(users)
    .where(and(eq(users.active, true), sql`(${users.role} = 'owner' or (${users.role} in ('manager', 'counsellor') and ${users.branchId} = ${branchId}))`)).orderBy(asc(users.name));
}

export async function addStaff(db: Db, actor: Actor, input: StaffDetails) {
  requirePermission(actor, "setup");
  const made = await createAccount(db, { ...input, name: tidyName(input.name), branchId: branchFor(input) });
  await recordChange(db, actor, "added staff", "user", made.userId, { role: input.role });
  return made;
}

function branchFor(input: StaffDetails): number | null {
  if (input.role === "owner") return null;
  if (input.branchId === null) throw new UserError("Pick a branch.", "branchId");
  return input.branchId;
}

async function findStaff(db: Db, actor: Actor, userId: number) {
  requirePermission(actor, "setup");
  const [person] = await db.select().from(users).where(and(eq(users.id, userId), notInArray(users.role, FAMILY)));
  if (!person) throw new NotFoundError();
  return person;
}

export async function updateStaff(db: Db, actor: Actor, userId: number, input: StaffDetails, today: string) {
  const person = await findStaff(db, actor, userId);
  if (person.id === actor.id && input.role !== person.role) throw new UserError("You can't change your own role.", "role");
  if (!["teacher", "manager", "owner"].includes(input.role)) await requireNoClasses(db, person, today);
  const phone = readPhone(input.phone);
  const [taken] = await db.select({ name: users.name }).from(users).where(and(eq(users.loginId, phone), ne(users.id, userId)));
  if (taken) throw new UserError(`${taken.name} already uses this number.`, "phone");
  await db.update(users).set({ name: tidyName(input.name), phone, loginId: phone, role: input.role, branchId: branchFor(input) }).where(eq(users.id, userId));
  await recordChange(db, actor, "edited staff", "user", userId, { role: input.role, phoneChanged: phone !== person.phone });
}

async function requireNoClasses(db: Db, person: { id: number; name: string }, today: string) {
  const [weekly, single] = await Promise.all([
    db.selectDistinct({ name: batches.name }).from(slots).innerJoin(batches, eq(batches.id, slots.batchId))
      .where(and(eq(slots.teacherId, person.id), isNull(slots.toDate), gte(batches.endsOn, today))),
    db.selectDistinct({ name: batches.name }).from(classes).innerJoin(batches, eq(batches.id, classes.batchId))
      .where(and(eq(classes.teacherId, person.id), eq(classes.status, "planned"), gte(classes.onDate, today))),
  ]);
  const names = [...new Set([...weekly, ...single].map((row) => row.name))].sort();
  if (names.length) throw new UserError(`${person.name} still teaches ${names.join(", ")}. Give those classes to someone else first.`);
}

export async function setStaffActive(db: Db, actor: Actor, userId: number, active: boolean, today: string) {
  const person = await findStaff(db, actor, userId);
  if (person.id === actor.id) throw new UserError("You can't switch off your own account.");
  if (!active) await requireNoClasses(db, person, today);
  await db.transaction(async (tx) => {
    await tx.update(users).set({ active }).where(eq(users.id, userId));
    if (!active) await tx.delete(sessions).where(eq(sessions.userId, userId));
    await recordChange(tx, actor, active ? "switched on account" : "switched off account", "user", userId);
  });
}

export async function resetStaffPassword(db: Db, actor: Actor, userId: number) {
  const person = await findStaff(db, actor, userId);
  const password = await resetPassword(db, userId);
  await recordChange(db, actor, "reset password", "user", userId);
  return { name: person.name, loginId: person.loginId, password };
}

/** A new one-time password for a student or one of their parents. */
export async function resetFamilyPassword(db: Db, actor: Actor, input: { studentId: number; userId: number }) {
  requirePermission(actor, "admissions");
  const [student] = await db.select({ userId: students.userId }).from(students).where(and(eq(students.id, input.studentId), ownBranch(actor, students.branchId)));
  if (!student) throw new NotFoundError();
  const [parent] = await db.select({ id: guardians.userId }).from(guardians).where(and(eq(guardians.studentId, input.studentId), eq(guardians.userId, input.userId)));
  const [person] = await db.select().from(users).where(eq(users.id, input.userId));
  if (!person || (!parent && student.userId !== input.userId)) throw new NotFoundError();
  if (!FAMILY.includes(person.role)) throw new UserError("This parent is on the staff list. The owner can reset their password.");
  if (!person.active) throw new UserError("This account is switched off.");
  const password = await resetPassword(db, person.id);
  await recordChange(db, actor, "reset password", "user", person.id);
  return { name: person.name, phone: person.phone, loginId: person.loginId, password };
}

export type TeacherProfile = { qualification: string; teaches: string; about: string; onWebsite: boolean };

export async function saveTeacherProfile(db: Db, actor: Actor, userId: number, input: TeacherProfile) {
  await findStaff(db, actor, userId);
  const values = { qualification: input.qualification.trim(), teaches: input.teaches.trim(), about: input.about.trim(), onWebsite: input.onWebsite };
  await db.insert(teacherProfiles).values({ userId, ...values }).onConflictDoUpdate({ target: teacherProfiles.userId, set: values });
}

/** Rooms, teachers and subjects for the timetable forms. */
export type Choices = Awaited<ReturnType<typeof timetableChoices>>;

export async function timetableChoices(db: Db, actor: Actor) {
  if (!can(actor, "batches.edit")) return { rooms: [], teachers: [], subjects: [] };
  const [roomList, teachers, subjectList] = await Promise.all([listRooms(db, actor), listTeachers(db, actor), listSubjects(db)]);
  return { rooms: roomList, teachers, subjects: subjectList };
}
