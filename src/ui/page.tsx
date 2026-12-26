import Link from "next/link";
import type { ReactNode } from "react";
import type { Tone } from "@/lib/labels";
import { cn } from "./cn";
import { TabRow } from "./tab-row";

export function PageHead({ title, note, back, children }: { title: ReactNode; note?: ReactNode; back?: { href: string; label: string }; children?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        {back && <Link href={back.href} className="mb-1 inline-flex min-h-8 items-center gap-1.5 text-sm font-medium text-soft hover:text-ink"><span aria-hidden>←</span>{back.label}</Link>}
        <h1 className="text-[26px] leading-tight font-semibold tracking-[-0.022em] sm:text-[30px]">{title}</h1>
        {note && <p className="mt-1.5 max-w-prose text-soft">{note}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2.5">{children}</div>}
    </header>
  );
}

export function Panel({ title, note, side, children, className, flush = false }: { title?: ReactNode; note?: ReactNode; side?: ReactNode; children: ReactNode; className?: string; flush?: boolean }) {
  return (
    <section className={cn("min-w-0 rounded-panel border border-line bg-sheet", className)}>
      {title && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 pt-4 pb-3 sm:px-5">
          <div>
            <h2 className="text-[17px] leading-snug font-semibold">{title}</h2>
            {note && <p className="mt-0.5 text-sm text-soft">{note}</p>}
          </div>
          {side && <div className="flex flex-wrap items-center gap-2">{side}</div>}
        </div>
      )}
      <div className={flush ? cn(title ? "border-t border-line" : "") : cn("px-4 pb-4 sm:px-5 sm:pb-5", !title && "pt-4 sm:pt-5")}>{children}</div>
    </section>
  );
}

const TONES: Record<Tone, string> = {
  good: "bg-good-wash text-good", due: "bg-due-wash text-due", bad: "bg-bad-wash text-bad", pen: "bg-pen-wash text-pen", calm: "bg-paper text-soft",
};

/** The colour always comes with a word. */
export function Badge({ tone = "calm", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[13px] leading-5 font-semibold whitespace-nowrap", TONES[tone], className)}>{children}</span>;
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="px-5 py-12 text-center">
      <p className="font-semibold">{title}</p>
      {children && <div className="mx-auto mt-1 max-w-md text-soft">{children}</div>}
    </div>
  );
}

/** Names and values, one pair a line. */
export function Facts({ items, className }: { items: [ReactNode, ReactNode][]; className?: string }) {
  return (
    <dl className={cn("grid gap-y-2.5 text-[15px]", className)}>
      {items.filter(([, value]) => value !== null && value !== "" && value !== undefined).map(([name, value], i) => (
        <div key={i} className="grid grid-cols-[8.5rem_1fr] gap-3">
          <dt className="text-soft">{name}</dt>
          <dd className="min-w-0 break-words">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Tabs({ label, items }: { label: string; items: { href: string; label: string; count?: number; active: boolean }[] }) {
  return (
    <TabRow label={label} chosen={items.find((item) => item.active)?.href}>
      <ul className="flex min-w-max gap-1 border-b border-line">
        {items.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href} aria-current={item.active ? "page" : undefined}
              className="-mb-px flex min-h-11 items-center gap-2 border-b-2 border-transparent px-3 font-medium text-soft transition-colors hover:text-ink aria-[current=page]:border-pen aria-[current=page]:text-ink"
            >
              {item.label}
              {item.count !== undefined && <span className="text-sm font-medium text-soft tabular-nums">{item.count}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </TabRow>
  );
}

/** Under a list that was cut off, so nobody thinks the rest is gone. */
export function ListEnd({ shown, limit, children }: { shown: number; limit: number; children?: string }) {
  return shown < limit ? null : <p className="mt-4 text-soft">Only {limit} are shown here. {children}</p>;
}

/** One number that matters, and where to look further. */
export function Figure({ label, value, note, href, tone }: { label: string; value: ReactNode; note?: ReactNode; href?: string; tone?: "bad" }) {
  const body = (
    <>
      <span className="text-sm text-soft">{label}</span>
      <span className={cn("mt-1 text-[26px] leading-8 font-semibold tracking-[-0.02em]", tone === "bad" && "text-bad")}>{value}</span>
      {note && <span className="mt-1 text-sm text-soft">{note}</span>}
    </>
  );
  const box = "flex min-w-0 flex-col rounded-panel border border-line bg-sheet p-4 sm:p-5";
  return href ? <Link href={href} className={cn(box, "transition-colors hover:border-ink/40")}>{body}</Link> : <div className={box}>{body}</div>;
}
