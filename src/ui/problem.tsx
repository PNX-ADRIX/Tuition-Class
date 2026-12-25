"use client";

import { Button } from "./button";

/** Shown when a page fails. The code finds the same problem in the server's log. */
export function Problem({ error, retry }: { error: unknown; retry: () => void }) {
  const code = error instanceof Error && "digest" in error ? String(error.digest) : "";
  return (
    <div role="alert" className="flex min-h-[60vh] flex-col items-start justify-center">
      <h1 className="text-[28px] leading-tight font-semibold">This page couldn&apos;t open</h1>
      <p className="mt-2 mb-6 max-w-prose text-soft">
        Try again in a moment.{code && <> If it keeps happening, send this code to whoever looks after the system: <span className="font-medium text-ink tabular-nums select-all">{code}</span></>}
      </p>
      <Button onClick={retry}>Try again</Button>
    </div>
  );
}
