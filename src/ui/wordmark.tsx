import { cn } from "./cn";

/** The academy's mark and name as they're shown everywhere until the client sends a logo. */
export function Wordmark({ name, className }: { name: string; className?: string }) {
  return (
    <span className={cn("flex items-center gap-2 text-lg leading-tight font-semibold tracking-[-0.025em]", className)}>
      <svg viewBox="0 0 24 24" className="size-[1.05em] shrink-0 fill-pen" aria-hidden>
        <rect x="2" y="2.5" width="8" height="5.5" rx="2.75" /><rect x="2" y="9.25" width="14" height="5.5" rx="2.75" /><rect x="2" y="16" width="20" height="5.5" rx="2.75" />
      </svg>
      <span className="truncate">{name}</span>
    </span>
  );
}
