import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { users } from "@/db/schema";
import { recordChange } from "@/features/changes";
import { getSettings } from "@/features/settings/service";
import { tidyName } from "@/features/students/admission";
import { createAccount, resetPassword } from "@/lib/auth/accounts";
import { UserError } from "@/lib/errors";
import { normalisePhone } from "@/lib/phone";

/** Run from the command line by whoever looks after the server. An owner who forgot their password gets a new one. */
export async function createOwner(db: Db, input: { name: string; phone: string }) {
  if ((await getSettings(db)).isSample) throw new UserError("This database holds the sample academy. Use an empty one for real records.");
  const phone = normalisePhone(input.phone);
  if (!phone) throw new UserError("Write a 10-digit mobile number.");

  const [person] = await db.select().from(users).where(eq(users.loginId, phone));
  if (person && person.role !== "owner") throw new UserError(`${person.name} already uses this number as ${person.role}.`);
  if (person) {
    const password = await resetPassword(db, person.id);
    await recordChange(db, null, "reset password", "user", person.id);
    return { name: person.name, loginId: phone, password, isNew: false };
  }

  const name = tidyName(input.name);
  if (!name) throw new UserError("Write the owner's name.");
  const { userId, password } = await createAccount(db, { role: "owner", name, phone, branchId: null });
  await recordChange(db, null, "added staff", "user", userId, { role: "owner" });
  return { name, loginId: phone, password, isNew: true };
}
