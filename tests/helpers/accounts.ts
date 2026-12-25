import type { Db } from "@/db/client";
import { users } from "@/db/schema";
import { hashPassword } from "@/lib/auth/password";

export const at = (iso: string) => new Date(iso);
export const morning = at("2026-12-25T04:00:00Z");

export async function parentAccount(db: Db, phone: string, password = "first-pass-1") {
  const [row] = await db.insert(users)
    .values({ role: "parent", name: "Parent", loginId: phone, phone, passwordHash: await hashPassword(password), mustChangePassword: false })
    .returning();
  return row;
}
