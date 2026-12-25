import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { changePassword, signOut } from "@/features/account/actions";
import { isStaff } from "@/lib/permissions";
import { currentActor } from "@/server/session";
import { TextField } from "@/ui/fields";
import { Form, FormError, Submit } from "@/ui/form";

export const metadata: Metadata = { title: "Change password" };

export default async function ChangePasswordPage() {
  const actor = await currentActor();
  if (!actor) redirect("/login");
  const first = actor.mustChangePassword;
  return (
    <main id="main" className="mx-auto flex min-h-dvh w-full max-w-105 flex-col justify-center px-4 py-10">
      <h1 className="text-[28px] leading-tight font-semibold">{first ? "Choose your own password" : "Change your password"}</h1>
      <p className="mt-1.5 mb-6 text-soft">
        {first ? `Namaste ${actor.name}. The password you were given works only once.` : "Your other phones and computers will be signed out."}
      </p>
      <Form action={changePassword} className="flex flex-col gap-4 rounded-panel border border-line bg-sheet p-5 sm:p-6">
        <FormError />
        <TextField name="current" type="password" label={first ? "Password you were given" : "Current password"} autoComplete="current-password" />
        <TextField name="next" type="password" label="New password" hint="At least 8 characters." autoComplete="new-password" />
        <TextField name="again" type="password" label="New password again" autoComplete="new-password" />
        <Submit className="mt-1 w-full">Save password</Submit>
      </Form>
      <div className="mt-5 flex gap-5 text-sm font-medium">
        {!first && <Link href={isStaff(actor) ? "/office" : "/home"} className="py-2 text-pen">Go back</Link>}
        <form action={signOut}><button className="cursor-pointer py-2 text-soft hover:text-ink">Sign out</button></form>
      </div>
    </main>
  );
}
