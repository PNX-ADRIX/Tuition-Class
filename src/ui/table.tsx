import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "./cn";

type Head = string | { label: string; end?: boolean };

/** On a phone each row becomes a small card: the first cell on the left, a `side` cell on the right, the others below. */
export function Table({ head, children, label }: { head: Head[]; children: ReactNode; label: string }) {
  return (
    <div className="overflow-x-auto">
      <table className="rows w-full border-collapse text-[15px]" aria-label={label}>
        <thead>
          <tr className="border-b border-line text-left text-[13px] text-soft">
            {head.map((cell, i) => {
              const { label: text, end = false } = typeof cell === "string" ? { label: cell } : cell;
              return <th key={i} scope="col" className={cn("px-4 py-2.5 font-medium whitespace-nowrap sm:px-5", end && "text-right")}>{text}</th>;
            })}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">{children}</tbody>
      </table>
    </div>
  );
}

export function Row({ children, className }: { children: ReactNode; className?: string }) {
  return <tr className={cn("relative transition-colors has-[a.row-link]:hover:bg-paper/60", className)}>{children}</tr>;
}

type CellProps = {
  children?: ReactNode; end?: boolean; className?: string;
  /** Said before the value on a phone, where there is no heading. */
  label?: string;
  /** Sits at the right of the first line on a phone. */
  side?: boolean;
  /** On a phone: left out, or at the right of the second line. */
  phone?: "hide" | "beside";
};

export function Cell({ children, end, className, label, side, phone }: CellProps) {
  return <td data-label={label} data-side={side || undefined} data-phone={phone} className={cn("align-middle md:px-5 md:py-3", end && "tabular-nums md:text-right", className)}>{children}</td>;
}

/** Makes the whole row open one page. */
export function RowLink({ href, children }: { href: string; children: ReactNode }) {
  return <Link href={href} className="row-link font-semibold after:absolute after:inset-0">{children}</Link>;
}
