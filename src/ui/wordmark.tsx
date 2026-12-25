import { cn } from "./cn";

/** The academy's name as it's written everywhere until the client sends a logo. */
export function Wordmark({ name, className }: { name: string; className?: string }) {
  return <span className={cn("block truncate text-lg leading-tight font-semibold tracking-[-0.025em]", className)}>{name}</span>;
}
