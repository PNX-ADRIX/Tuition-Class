import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { sessions, users, type Role } from "@/db/schema";
import { UserError } from "@/lib/errors";
import { normalisePhone } from "@/lib/phone";
import { hashPassword, newOneTimePassword } from "./password";

/** A one-time password and its hash. Hashing is slow on purpose, so make these before a transaction. */
export async function oneTimeLogin() {
  const password = newOneTimePassword();
  return { password, passwordHash: await hashPassword(password) };
}

export function readPhone(text: string, field = "phone"): string {
  const phone = normalisePhone(text);
  if (!phone) throw new UserError("Write a 10-digit mobile number.", field);
  return phone;
}

type NewAccount = { role: Exclude<Role, "student">; name: string; phone: string; branchId: number | null };

/** Makes a sign-in for staff. The password is returned here and stored nowhere. */
export async function createAccount(db: Db, input: NewAccount) {
  const phone = readPhone(input.phone);
  const [taken] = await db.select({ name: users.name }).from(users).where(eq(users.loginId, phone));
  if (taken) throw new UserError(`${taken.name} already uses this number.`, "phone");
  const { password, passwordHash } = await oneTimeLogin();
  const [user] = await db.insert(users).values({ ...input, phone, loginId: phone, passwordHash }).returning({ id: users.id });
  return { userId: user.id, password };
}

export async function resetPassword(db: Db, userId: number): Promise<string> {
  const { password, passwordHash } = await oneTimeLogin();
  await db.update(users)
    .set({ passwordHash, mustChangePassword: true, failedTries: 0, lockedUntil: null })
    .where(eq(users.id, userId));
  await db.delete(sessions).where(eq(sessions.userId, userId));
  return password;
}
