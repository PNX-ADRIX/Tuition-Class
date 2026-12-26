import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNull, lte, ne, or, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { sessions, users } from "@/db/schema";
import { UserError } from "@/lib/errors";
import type { Actor } from "@/lib/permissions";
import { normalisePhone } from "@/lib/phone";
import { checkNewPassword, hashPassword, NOBODYS_HASH, verifyPassword } from "./password";

export const SESSION_DAYS = 30;
const TRIES = 5;
const LOCK_MINUTES = 15;
const NO_MATCH = `That number and password don't match. After ${TRIES} wrong tries, a number is blocked for ${LOCK_MINUTES} minutes.`;

export type SignedIn = Actor & { mustChangePassword: boolean };

const hashToken = (token: string) => createHash("sha256").update(token).digest("base64url");

/** `tokenFor` is only for the demo in memory. Everywhere else the token is a long random one. */
export async function signIn(db: Db, input: { login: string; password: string }, now = new Date(), tokenFor?: (userId: number) => string) {
  const login = normalisePhone(input.login) ?? input.login.trim().toUpperCase();
  const user = await countTry(db, login, now);
  // An unknown number, a blocked one and a wrong password look the same from outside, also in the time they take.
  const right = await verifyPassword(input.password, user?.passwordHash ?? NOBODYS_HASH);
  if (!user || !right) throw new UserError(NO_MATCH);

  await db.update(users).set({ failedTries: 0, lockedUntil: null }).where(eq(users.id, user.id));
  if (!user.active) throw new UserError("This account is switched off. Ask the office.");
  return { ...(await openSession(db, user.id, now, tokenFor?.(user.id))), role: user.role, mustChangePassword: user.mustChangePassword };
}

/**
  Counts the try before its password is checked, in one statement, so tries that arrive together can't all pass as the first.
  The last one starts the block, and the first one after a block starts counting again. Finds nobody for a blocked or unknown number.
*/
async function countTry(db: Db, login: string, now: Date) {
  const blockedUntil = sql.param(new Date(now.getTime() + LOCK_MINUTES * 60_000), users.lockedUntil);
  const [user] = await db.update(users).set({
    failedTries: sql`case when ${users.lockedUntil} is null then ${users.failedTries} + 1 else 1 end`,
    lockedUntil: sql`case when ${users.lockedUntil} is null and ${users.failedTries} + 1 >= ${TRIES} then ${blockedUntil}::timestamptz end`,
  }).where(and(eq(users.loginId, login), or(isNull(users.lockedUntil), lte(users.lockedUntil, now)))).returning();
  return user;
}

/** The browser keeps the token. Here only its hash is stored. */
export async function openSession(db: Db, userId: number, now = new Date(), token = randomBytes(32).toString("base64url")) {
  const expiresAt = new Date(now.getTime() + SESSION_DAYS * 86_400_000);
  await db.insert(sessions).values({ tokenHash: hashToken(token), userId, expiresAt }).onConflictDoNothing();
  return { token, expiresAt };
}

export async function readSession(db: Db, token: string, now = new Date()): Promise<SignedIn | null> {
  const [row] = await db
    .select({ id: users.id, role: users.role, name: users.name, branchId: users.branchId, mustChangePassword: users.mustChangePassword })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, now), eq(users.active, true)));
  return row ?? null;
}

export async function endSession(db: Db, token: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
}

export async function changePassword(db: Db, actor: Actor, input: { current: string; next: string; token: string }) {
  const [user] = await db.select().from(users).where(eq(users.id, actor.id));
  if (!(await verifyPassword(input.current, user.passwordHash))) {
    throw new UserError("Your current password isn't right.", "current");
  }
  checkNewPassword(input.next);
  if (await verifyPassword(input.next, user.passwordHash)) {
    throw new UserError("Choose a password you haven't used here.", "next");
  }
  await db.update(users)
    .set({ passwordHash: await hashPassword(input.next), mustChangePassword: false })
    .where(eq(users.id, user.id));
  await db.delete(sessions).where(and(eq(sessions.userId, user.id), ne(sessions.tokenHash, hashToken(input.token))));
}
