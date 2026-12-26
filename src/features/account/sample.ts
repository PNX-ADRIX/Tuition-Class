import { and, asc, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { users, type Role } from "@/db/schema";
import { openSession } from "@/lib/auth/service";
import { UserError } from "@/lib/errors";

/** Known to everyone, so it only ever opens the made-up academy that lives in memory. */
export const demoToken = (role: Role) => `demo-${role}`;

/**
  "Look around as": signs in the first person of a role.
  The demo in memory runs in several copies that can't tell each other who signed in, so there the token is the same in all of them.
*/
export async function enterSample(db: Db, role: Role, inMemory: boolean, now = new Date()) {
  const [person] = await db.select({ id: users.id }).from(users).where(and(eq(users.role, role), eq(users.active, true))).orderBy(asc(users.id)).limit(1);
  if (!person) throw new UserError("The sample academy has nobody in this role.");
  return openSession(db, person.id, now, inMemory ? demoToken(role) : undefined);
}
