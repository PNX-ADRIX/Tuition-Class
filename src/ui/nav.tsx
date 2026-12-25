"use client";

import {
  CalendarBlank, CalendarCheck, ChalkboardTeacher, ChatCircleText, CurrencyInr, Exam, FileXls, GearSix, HouseSimple, List, Megaphone, PaperPlaneTilt, PhoneCall,
  Student, X, type Icon,
} from "@phosphor-icons/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "./cn";

const ICONS = {
  today: HouseSimple, enquiries: PhoneCall, students: Student, batches: ChalkboardTeacher, timetable: CalendarBlank, tests: Exam, fees: CurrencyInr,
  attendance: CalendarCheck, messages: PaperPlaneTilt, questions: ChatCircleText, notices: Megaphone, reports: FileXls, setup: GearSix,
} satisfies Record<string, Icon>;

/** `exact` is for a first page, whose address the others start with. */
export type NavItem = { href: string; label: string; icon: keyof typeof ICONS; waiting?: number; exact?: boolean };

const isActive = (item: NavItem, path: string) => path === item.href || (!item.exact && path.startsWith(`${item.href}/`));

function Items({ groups }: { groups: NavItem[][] }) {
  const path = usePathname();
  return (
    <div className="flex flex-col gap-4">
      {groups.filter((group) => group.length).map((group) => (
        <ul key={group[0].href} className="flex flex-col gap-0.5">
          {group.map((item) => {
            const Sign = ICONS[item.icon];
            const active = isActive(item, path);
            return (
              <li key={item.href}>
                <Link
                  href={item.href} aria-current={active ? "page" : undefined}
                  className={cn("flex min-h-11 items-center gap-3 rounded-control px-3 font-medium transition-colors lg:min-h-9.5", active ? "bg-sheet text-ink shadow-[0_0_0_1px_var(--color-line)]" : "text-soft hover:bg-ink/5 hover:text-ink")}
                >
                  <Sign size={20} weight={active ? "fill" : "regular"} className={active ? "text-pen" : undefined} aria-hidden />
                  <span className="flex-1">{item.label}</span>
                  {!!item.waiting && <span className="rounded-full bg-pen px-2 text-xs leading-5 font-semibold text-white tabular-nums" aria-label={`${item.waiting} waiting`}>{item.waiting > 99 ? "99+" : item.waiting}</span>}
                </Link>
              </li>
            );
          })}
        </ul>
      ))}
    </div>
  );
}

/** Always visible on a computer. */
export function SideNav({ groups, head, foot }: { groups: NavItem[][]; head: ReactNode; foot: ReactNode }) {
  return (
    <aside className="no-print sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-line px-3 py-5 lg:flex">
      <div className="px-3 pb-5">{head}</div>
      <nav aria-label="Main" className="-mx-1 flex-1 overflow-y-auto px-1">
        <Items groups={groups} />
      </nav>
      <div className="mt-4 border-t border-line px-3 pt-4">{foot}</div>
    </aside>
  );
}

/** The same menu behind a button on a phone. */
export function PhoneNav({ groups, head, foot }: { groups: NavItem[][]; head: ReactNode; foot: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const path = usePathname();
  useEffect(() => dialog.current?.close(), [path]);
  return (
    <div className="no-print sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-line bg-paper px-4 lg:hidden">
      {head}
      <button type="button" onClick={() => dialog.current?.showModal()} className="-mr-2 flex min-h-11 cursor-pointer items-center gap-2 rounded-control px-3 font-semibold">
        <List size={20} weight="bold" aria-hidden />Menu
      </button>
      <dialog ref={dialog} aria-label="Menu" className="m-0 h-dvh max-h-none w-full max-w-none bg-paper p-4 text-ink open:flex open:flex-col">
        <div className="mb-4 flex items-center justify-between">
          {head}
          <button type="button" onClick={() => dialog.current?.close()} aria-label="Close menu" className="-mr-2 grid size-11 cursor-pointer place-items-center rounded-control"><X size={20} weight="bold" aria-hidden /></button>
        </div>
        <nav aria-label="Main" className="flex-1 overflow-y-auto" onClick={(event) => { if ((event.target as HTMLElement).closest("a")) dialog.current?.close(); }}>
          <Items groups={groups} />
        </nav>
        <div className="mt-4 border-t border-line px-3 pt-4 pb-2">{foot}</div>
      </dialog>
    </div>
  );
}

/** The pages a family opens most, within reach of a thumb. The rest is behind "Menu". */
export function BottomNav({ items }: { items: NavItem[] }) {
  const path = usePathname();
  return (
    <nav aria-label="Most used" className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-line bg-sheet pb-[env(safe-area-inset-bottom)] lg:hidden">
      <ul className="mx-auto flex max-w-lg">
        {items.map((item) => {
          const Sign = ICONS[item.icon];
          const active = isActive(item, path);
          return (
            <li key={item.href} className="min-w-0 flex-1">
              <Link href={item.href} aria-current={active ? "page" : undefined} className={cn("flex min-h-15 flex-col items-center justify-center gap-0.5 text-xs font-medium", active ? "text-pen" : "text-soft")}>
                <Sign size={24} weight={active ? "fill" : "regular"} aria-hidden />
                <span className="max-w-full truncate px-0.5">{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
