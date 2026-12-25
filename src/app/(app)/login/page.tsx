import { count } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { users, type Role } from "@/db/schema";
import { signIn, signInToSample } from "@/features/account/actions";
import { getSettings } from "@/features/settings/service";
import { isStaff } from "@/lib/permissions";
import { currentActor } from "@/server/session";
import { TextField } from "@/ui/fields";
import { Form, FormError, Submit } from "@/ui/form";
import { Wordmark } from "@/ui/wordmark";

export const metadata: Metadata = { title: "Sign in" };

const SAMPLE_ROLES: [Role, string][] = [["owner", "Owner"], ["counsellor", "Counsellor"], ["accountant", "Accountant"], ["teacher", "Teacher"], ["parent", "Parent"], ["student", "Student"]];

export default async function LoginPage() {
  const db = await getDb();
  const [actor, academy, [people]] = await Promise.all([currentActor(), getSettings(db), db.select({ n: count() }).from(users)]);
  if (actor) redirect(isStaff(actor) ? "/office" : "/home");

  return (
    <main id="main" className="mx-auto flex min-h-dvh w-full max-w-105 flex-col justify-center px-4 py-10">
      <Link href="/" className="mb-8 self-start"><Wordmark name={academy.name} className="text-xl" /></Link>
      <h1 className="text-[28px] leading-tight font-semibold">Sign in</h1>
      <p className="mt-1.5 mb-6 text-soft">Parents and staff use their mobile number. Students use their admission number.</p>

      {people.n === 0 ? (
        <p className="rounded-panel border border-line bg-sheet p-5">There are no accounts yet. Whoever set up this system can make the owner&apos;s account: see “First sign-in” in README.md.</p>
      ) : (
        <Form action={signIn} className="flex flex-col gap-4 rounded-panel border border-line bg-sheet p-5 sm:p-6">
          <FormError />
          <TextField name="login" label="Mobile or admission number" autoComplete="username" autoCapitalize="characters" autoFocus />
          <TextField name="password" label="Password" type="password" autoComplete="current-password" />
          <Submit className="mt-1 w-full">Sign in</Submit>
          <p className="text-sm text-soft">Forgot your password? Ask the office{academy.phone ? <> on <a className="font-medium text-ink underline underline-offset-2" href={`tel:${academy.phone.replace(/\s/g, "")}`}>{academy.phone}</a></> : null} for a new one.</p>
        </Form>
      )}

      {academy.isSample && people.n > 0 && (
        <Form action={signInToSample} className="mt-6">
          <p className="mb-2.5 text-sm text-soft">This is a sample academy. Look around as:</p>
          <div className="flex flex-wrap gap-2">
            {SAMPLE_ROLES.map(([role, label]) => <Submit key={role} name="role" value={role} look="plain" size="sm">{label}</Submit>)}
          </div>
          <FormError className="mt-3" />
        </Form>
      )}
    </main>
  );
}
