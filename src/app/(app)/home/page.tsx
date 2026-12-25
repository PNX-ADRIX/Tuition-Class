import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { signOut } from "@/features/account/actions";
import { childrenOf } from "@/features/family/service";
import { getSettings } from "@/features/settings/service";
import { isStaff } from "@/lib/permissions";
import { signedIn } from "@/server/session";
import { Button } from "@/ui/button";

export const metadata: Metadata = { title: "Home" };

/** Opens the first child. The others are one tap away at the top of every page. */
export default async function FamilyStart() {
  const { db, actor } = await signedIn();
  const [first] = await childrenOf(db, actor);
  if (first) redirect(`/home/${first.id}`);
  if (isStaff(actor)) redirect("/office");
  const { phone } = await getSettings(db);
  return (
    <main id="main" className="mx-auto flex min-h-dvh w-full max-w-105 flex-col items-start justify-center px-4 py-10">
      <h1 className="text-[28px] leading-tight font-semibold">No student is linked to you yet</h1>
      <p className="mt-2 mb-6 text-soft">Ask the office{phone && ` on ${phone}`} to add this mobile number to your child&apos;s record.</p>
      <form action={signOut}><Button type="submit" look="plain">Sign out</Button></form>
    </main>
  );
}
