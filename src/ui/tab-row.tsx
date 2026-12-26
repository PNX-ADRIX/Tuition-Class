"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

/** The row around some tabs. On a phone it can be wider than the screen, so it opens with the chosen tab in view. */
export function TabRow({ label, chosen, children }: { label: string; chosen?: string; children: ReactNode }) {
  const row = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const tab = row.current?.querySelector("[aria-current=page]");
    if (!row.current || !tab) return;
    const [all, one] = [row.current.getBoundingClientRect(), tab.getBoundingClientRect()];
    // Only sideways: scrollIntoView could move the page up or down as well.
    if (one.left < all.left || one.right > all.right) row.current.scrollLeft += one.left - all.left - (all.width - one.width) / 2;
  }, [chosen]);
  return <nav ref={row} aria-label={label} className="no-print -mx-4 mb-5 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">{children}</nav>;
}
