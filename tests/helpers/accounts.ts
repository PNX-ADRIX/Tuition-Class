import type { Db } from "@/db/client";
import { users } from "@/db/schema";
import { hashPassword } from "@/lib/auth/password";

export const at = (iso: string) => new Date(iso);
export const morning = at("2026-12-25T04:00:00Z");

/** Real hashing, only lighter, so a test file doesn't spend its time on scrypt. */
export const LIGHT = { N: 1024, r: 8, p: 1 };

export async function parentAccount(db: Db, phone: string, password = "first-pass-1") {
  const [row] = await db.insert(users)
    .values({ role: "parent", name: "Parent", loginId: phone, phone, passwordHash: await hashPassword(password, LIGHT), mustChangePassword: false })
    .returning();
  return row;
}
