"use client";

import { Problem } from "@/ui/problem";

/** For sign-in and for a menu that couldn't be drawn. */
export default function PageProblem(props: { error: unknown; retry: () => void }) {
  return <main id="main" className="mx-auto w-full max-w-105 px-4"><Problem {...props} /></main>;
}
