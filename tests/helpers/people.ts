import type { Db } from "@/db/client";
import { branches, users, type Role } from "@/db/schema";
import type { Actor } from "@/lib/permissions";

let counter = 0;

export async function addBranch(db: Db, name = `Branch ${++counter}`) {
  const [row] = await db.insert(branches).values({ name }).returning();
  return row;
}

/** A signed-in person for tests. Their password can't be used to sign in. */
export async function addPerson(db: Db, role: Role, branchId: number | null = null, name = `${role} ${++counter}`): Promise<Actor> {
  const phone = `9${String(100_000_000 + ++counter)}`;
  const [row] = await db.insert(users)
    .values({ role, name, loginId: phone, phone, passwordHash: "not-a-real-hash", branchId, mustChangePassword: false })
    .returning();
  return { id: row.id, role: row.role, name: row.name, branchId: row.branchId };
}
