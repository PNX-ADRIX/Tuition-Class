import type { Role } from "@/db/schema";
import { NotFoundError, UserError } from "./errors";

/** Whoever is signed in. */
export type Actor = { id: number; role: Role; name: string; branchId: number | null };

export type Permission =
  | "enquiries" | "admissions" | "students.view" | "students.contact" | "batches.view" | "batches.edit"
  | "attendance.mark" | "attendance.anyDay" | "fees.view" | "fees.collect" | "fees.adjust"
  | "tests" | "notices" | "messages" | "questions" | "numbers" | "setup";

const OFFICE: Permission[] = ["students.view", "students.contact", "batches.view", "notices", "messages", "questions"];

const GRANTS: Record<Role, readonly Permission[]> = {
  owner: [...OFFICE, "enquiries", "admissions", "batches.edit", "attendance.mark", "attendance.anyDay", "fees.view", "fees.collect", "fees.adjust", "tests", "numbers", "setup"],
  manager: [...OFFICE, "enquiries", "admissions", "batches.edit", "attendance.mark", "attendance.anyDay", "fees.view", "fees.collect", "fees.adjust", "tests", "numbers"],
  counsellor: [...OFFICE, "enquiries", "admissions"],
  accountant: ["students.view", "students.contact", "batches.view", "messages", "fees.view", "fees.collect"],
  teacher: ["students.view", "batches.view", "attendance.mark", "tests", "notices"],
  parent: [],
  student: [],
};

export function can(actor: Actor, permission: Permission): boolean {
  return GRANTS[actor.role].includes(permission);
}

export function requirePermission(actor: Actor, permission: Permission): void {
  if (!can(actor, permission)) throw new UserError("You don't have access to this.");
}

export const isStaff = (actor: Actor) => actor.role !== "parent" && actor.role !== "student";

/** The owner sees every branch. Everyone else sees one, and staff without a branch see none. */
export function inBranch(actor: Actor, branchId: number): boolean {
  return actor.role === "owner" || actor.branchId === branchId;
}

/** Another branch's record looks the same as one that doesn't exist. */
export function requireBranch(actor: Actor, branchId: number): void {
  if (!inBranch(actor, branchId)) throw new NotFoundError();
}
