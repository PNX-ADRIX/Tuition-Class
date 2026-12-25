"use server";

import { and, asc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { ROLES, users, type Role } from "@/db/schema";
import { getSettings } from "@/features/settings/service";
import { changePassword as change, openSession, signIn as enter } from "@/lib/auth/service";
import { UserError } from "@/lib/errors";
import { choice, needed, secret, type FormState } from "@/lib/forms";
import { isStaff } from "@/lib/permissions";
import { openAction } from "@/server/action";
import { currentActor, dropSession, keepSession, sessionToken } from "@/server/session";

const homeOf = (role: Role) => (role === "parent" || role === "student" ? "/home" : "/office");

export const signIn = openAction(
  { login: needed("Write your mobile or admission number.", 40), password: secret("Write your password.") },
  async (input) => {
    const session = await enter(await getDb(), input);
    await keepSession(session);
    redirect(session.mustChangePassword ? "/change-password" : homeOf(session.role));
  },
);

/** One tap into the sample academy. It only works while the sample data is loaded. */
export const signInToSample = openAction({ role: choice(ROLES) }, async ({ role }) => {
  const db = await getDb();
  if (!(await getSettings(db)).isSample) throw new UserError("This only works with the sample academy.");
  const [person] = await db.select({ id: users.id }).from(users).where(and(eq(users.role, role), eq(users.active, true))).orderBy(asc(users.id)).limit(1);
  if (!person) throw new UserError("The sample academy has nobody in this role.");
  await keepSession(await openSession(db, person.id));
  redirect(homeOf(role));
});

/** Not made with `action`, because that one sends people with a one-time password to this form. */
export async function changePassword(before: FormState<undefined>, form: FormData): Promise<FormState<undefined>> {
  const [actor, token] = await Promise.all([currentActor(), sessionToken()]);
  if (!actor || !token) redirect("/login");
  const save = openAction(
    { current: secret("Write your current password."), next: secret("Write a new password."), again: secret("Write the new password again.") },
    async ({ current, next, again }) => {
      if (next !== again) throw new UserError("The two new passwords are different.", "again");
      await change(await getDb(), actor, { current, next, token });
      if (actor.mustChangePassword) redirect(isStaff(actor) ? "/office" : "/home");
      return { done: "Your password is changed." };
    },
  );
  return save(before, form);
}

export async function signOut() {
  await dropSession();
  redirect("/login");
}
