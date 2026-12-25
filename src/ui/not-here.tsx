import { LinkButton } from "./button";

/** The same words for an address that doesn't exist and a record that belongs to someone else. */
export function NotHere({ href, label }: { href: string; label: string }) {
  return (
    <div className="flex min-h-[60vh] flex-col items-start justify-center">
      <h1 className="text-[28px] leading-tight font-semibold">This page isn&apos;t here</h1>
      <p className="mt-2 mb-6 max-w-prose text-soft">The address may be wrong, or it belongs to something you can&apos;t open.</p>
      <LinkButton href={href}>{label}</LinkButton>
    </div>
  );
}
