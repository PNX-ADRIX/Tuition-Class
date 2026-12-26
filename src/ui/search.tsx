"use client";

import { MagnifyingGlass } from "@phosphor-icons/react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import type { Option } from "./fields";

/** Writes one value into the address, so the list can be reloaded, shared and gone back to. */
function useAddress() {
  const router = useRouter();
  const path = usePathname();
  const query = useSearchParams();
  const [pending, start] = useTransition();
  const set = (name: string, value: string) => {
    const next = new URLSearchParams(query);
    if (value) next.set(name, value);
    else next.delete(name);
    start(() => router.replace(next.size ? `${path}?${next}` : path, { scroll: false }));
  };
  return { query, set, pending };
}

export function Search({ label, name = "q" }: { label: string; name?: string }) {
  const { query, set, pending } = useAddress();
  const [text, setText] = useState(query.get(name) ?? "");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <form
      role="search" className="relative w-full sm:w-72" aria-busy={pending}
      onSubmit={(event) => { event.preventDefault(); clearTimeout(timer.current); set(name, text.trim()); }}
    >
      <MagnifyingGlass size={18} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-soft" aria-hidden />
      <input
        type="search" name={name} value={text} aria-label={label} placeholder={label} autoComplete="off"
        onChange={(event) => {
          const value = event.target.value;
          setText(value);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => set(name, value.trim()), 350);
        }}
        className="h-11 w-full rounded-control border border-line-strong bg-sheet pr-3 pl-9 text-base outline-none placeholder:text-soft hover:border-ink/40 focus:border-pen focus:ring-3 focus:ring-pen/15 sm:h-10 sm:text-[15px]"
      />
    </form>
  );
}

/** A list that filters the page as soon as something is picked. */
export function Filter({ label, name, options, empty }: { label: string; name: string; options: readonly Option[]; empty?: string }) {
  const { query, set } = useAddress();
  return (
    <select
      aria-label={label} value={query.get(name) ?? ""} onChange={(event) => set(name, event.target.value)}
      className="select h-11 max-w-full rounded-control border border-line-strong bg-sheet pr-9 pl-3 text-base outline-none hover:border-ink/40 focus:border-pen focus:ring-3 focus:ring-pen/15 sm:h-10 sm:text-[15px]"
    >
      {empty !== undefined && <option value="">{empty}</option>}
      {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
  );
}

/** A date or month that reloads the page when it changes. */
export function DateFilter({ label, name, type = "date", value }: { label: string; name: string; type?: "date" | "month"; value: string }) {
  const { set } = useAddress();
  return (
    <label className="flex items-center gap-2 text-sm text-soft">
      {label}
      <input
        // A year that is still being typed starts with 0. Reloading then would take the box away.
        type={type} defaultValue={value} key={value} onChange={(event) => { if (/^[1-9]/.test(event.target.value)) set(name, event.target.value); }}
        className="h-11 rounded-control border border-line-strong bg-sheet px-3 text-base text-ink outline-none hover:border-ink/40 focus:border-pen focus:ring-3 focus:ring-pen/15 sm:h-10 sm:text-[15px]"
      />
    </label>
  );
}
