import type { Metadata } from "next";
import { PlainLinkButton } from "@/ui/button";
import { figtree } from "@/ui/fonts";
import "./(app)/app.css";

export const metadata: Metadata = { title: "Page not found" };

/** For an address no page uses. It stands on its own, because the website and the system each have their own frame. */
export default function GlobalNotFound() {
  return (
    <html lang="en-IN" className={figtree.variable}>
      <body className="font-sans">
        <main className="mx-auto flex min-h-dvh w-full max-w-105 flex-col items-start justify-center px-4">
          <h1 className="text-[28px] leading-tight font-semibold">This page isn&apos;t here</h1>
          <p className="mt-2 mb-6 text-soft">The address may have a typing mistake, or the page was moved.</p>
          <div className="flex flex-wrap gap-2.5">
            <PlainLinkButton href="/">Open the website</PlainLinkButton>
            <PlainLinkButton href="/login" look="plain">Sign in</PlainLinkButton>
          </div>
        </main>
      </body>
    </html>
  );
}
