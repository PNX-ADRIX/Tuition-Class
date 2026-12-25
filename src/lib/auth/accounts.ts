import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { sessions, users, type Role } from "@/db/schema";
import { UserError } from "@/lib/errors";
import { normalisePhone } from "@/lib/phone";
import { hashPassword, newOneTimePassword } from "./password";

type NewAccount = { role: Exclude<Role, "student">; name: string; phone: string; branchId: number | null };

/** Makes a sign-in with a one-time password. The password is returned here and stored nowhere. */
export async function createAccount(db: Db, input: NewAccount) {
  const phone = normalisePhone(input.phone);
  if (!phone) throw new UserError("Write a 10-digit mobile number.", "phone");
  const [taken] = await db.select({ name: users.name }).from(users).where(eq(users.loginId, phone));
  if (taken) throw new UserError(`${taken.name} already uses this number.`, "phone");
  const password = newOneTimePassword();
  const [user] = await db.insert(users)
    .values({ ...input, phone, loginId: phone, passwordHash: await hashPassword(password) })
    .returning({ id: users.id });
  return { userId: user.id, password };
}

/** Students sign in with their admission number. */
export async function createStudentAccount(db: Db, input: { name: string; admissionNo: string }) {
  const password = newOneTimePassword();
  const [user] = await db.insert(users)
    .values({ role: "student", name: input.name, loginId: input.admissionNo, passwordHash: await hashPassword(password) })
    .returning({ id: users.id });
  return { userId: user.id, password };
}

export async function resetPassword(db: Db, userId: number): Promise<string> {
  const password = newOneTimePassword();
  await db.update(users)
    .set({ passwordHash: await hashPassword(password), mustChangePassword: true, failedTries: 0, lockedUntil: null })
    .where(eq(users.id, userId));
  await db.delete(sessions).where(eq(sessions.userId, userId));
  return password;
}
