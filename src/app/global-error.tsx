"use client";

import { figtree } from "@/ui/fonts";
import { Problem } from "@/ui/problem";
import "./(app)/app.css";

/** The last resort, when even the frame of a page fails. */
export default function GlobalError(props: { error: unknown; retry: () => void }) {
  return (
    <html lang="en-IN" className={figtree.variable}>
      <body className="font-sans">
        <title>Something went wrong</title>
        <main className="mx-auto w-full max-w-105 px-4"><Problem {...props} /></main>
      </body>
    </html>
  );
}
