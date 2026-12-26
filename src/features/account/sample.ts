import { and, asc, desc, eq, inArray } from "drizzle-orm";
import type { Db } from "@/db/client";
import { slots, users, type Role } from "@/db/schema";
import { openSession } from "@/lib/auth/service";
import { weekdayOf } from "@/lib/dates";
import { UserError } from "@/lib/errors";

/**
  The demo in memory runs in several copies that can't tell each other who signed in, so there the token itself names the person.
  Anyone could guess it. That is fine for a made-up academy where everyone may look around as anyone, and for nothing else.
*/
export const demoToken = (userId: number) => `demo-${userId}`;

/** "Look around as": signs in the first person of a role, and for a teacher the first one who has a class today. */
export async function enterSample(db: Db, role: Role, inMemory: boolean, today: string) {
  const teachesToday = inArray(users.id, db.select({ id: slots.teacherId }).from(slots).where(eq(slots.weekday, weekdayOf(today))));
  const [person] = await db.select({ id: users.id }).from(users).where(and(eq(users.role, role), eq(users.active, true))).orderBy(desc(teachesToday), asc(users.id)).limit(1);
  if (!person) throw new UserError("The sample academy has nobody in this role.");
  return openSession(db, person.id, new Date(), inMemory ? demoToken(person.id) : undefined);
}
