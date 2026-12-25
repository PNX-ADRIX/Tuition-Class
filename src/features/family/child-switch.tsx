"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/ui/cn";

/** Opens the same page for a brother or sister. */
export function ChildSwitch({ list, current }: { list: { id: number; name: string; classLevel: string }[]; current: number }) {
  // Only the page, because a receipt further down the address belongs to one child.
  const page = usePathname().split("/")[3];
  const same = page ? `/${page}` : "";
  return (
    <nav aria-label="Children" className="no-print -mx-4 mb-6 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
      <ul className="flex min-w-max gap-2">
        {list.map((child) => (
          <li key={child.id}>
            <Link
              href={`/home/${child.id}${same}`} aria-current={child.id === current ? "true" : undefined}
              className={cn("flex min-h-11 flex-col justify-center rounded-control border px-3.5 py-1.5 leading-tight transition-colors", child.id === current ? "border-pen bg-pen-wash text-pen" : "border-line-strong bg-sheet hover:border-ink/40")}
            >
              <span className="font-semibold">{child.name}</span>
              <span className={cn("text-[13px]", child.id !== current && "text-soft")}>{child.classLevel}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
