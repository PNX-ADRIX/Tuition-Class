import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, ne } from "drizzle-orm";
import type { Db } from "@/db/client";
import { sessions, users } from "@/db/schema";
import { UserError } from "@/lib/errors";
import type { Actor } from "@/lib/permissions";
import { normalisePhone } from "@/lib/phone";
import { checkNewPassword, hashPassword, verifyPassword } from "./password";

export const SESSION_DAYS = 30;
const TRIES = 5;
const LOCK_MINUTES = 15;
const NO_MATCH = "That number and password don't match.";

export type SignedIn = Actor & { mustChangePassword: boolean };

const hashToken = (token: string) => createHash("sha256").update(token).digest("base64url");

/** Checked when the number is unknown, so both answers take the same time. */
let decoy: Promise<string> | undefined;

export async function signIn(db: Db, input: { login: string; password: string }, now = new Date()) {
  const login = normalisePhone(input.login) ?? input.login.trim().toUpperCase();
  const [user] = await db.select().from(users).where(eq(users.loginId, login));
  if (!user) {
    await verifyPassword(input.password, await (decoy ??= hashPassword("nobody")));
    throw new UserError(NO_MATCH);
  }
  if (user.lockedUntil && user.lockedUntil > now) {
    const minutes = Math.ceil((user.lockedUntil.getTime() - now.getTime()) / 60_000);
    throw new UserError(`Too many wrong tries. Try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`);
  }
  if (!(await verifyPassword(input.password, user.passwordHash))) {
    const tries = user.failedTries + 1;
    await db.update(users)
      .set(tries >= TRIES
        ? { failedTries: 0, lockedUntil: new Date(now.getTime() + LOCK_MINUTES * 60_000) }
        : { failedTries: tries })
      .where(eq(users.id, user.id));
    throw new UserError(NO_MATCH);
  }
  if (!user.active) throw new UserError("This account is switched off. Ask the office.");

  await db.update(users).set({ failedTries: 0, lockedUntil: null }).where(eq(users.id, user.id));
  return { ...(await openSession(db, user.id, now)), role: user.role, mustChangePassword: user.mustChangePassword };
}

/** The browser keeps the token. Here only its hash is stored. */
export async function openSession(db: Db, userId: number, now = new Date()) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(now.getTime() + SESSION_DAYS * 86_400_000);
  await db.insert(sessions).values({ tokenHash: hashToken(token), userId, expiresAt });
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
