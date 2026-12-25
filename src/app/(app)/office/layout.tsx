import Link from "next/link";
import type { ReactNode } from "react";
import { signOut } from "@/features/account/actions";
import { enquiryCounts } from "@/features/enquiries/service";
import { childrenOf } from "@/features/family/service";
import { waitingClaims } from "@/features/fees/claims";
import { writeTodaysReminders } from "@/features/fees/service";
import { countWaiting } from "@/features/messages/service";
import { listQuestions } from "@/features/questions/service";
import { getSettings } from "@/features/settings/service";
import { ROLE_NAMES } from "@/lib/labels";
import { can } from "@/lib/permissions";
import { staffPage } from "@/server/session";
import { PhoneNav, SideNav, type NavItem } from "@/ui/nav";
import { Wordmark } from "@/ui/wordmark";

/** The frame around every office page. Each page checks for itself what the person may see. */
export default async function OfficeLayout({ children }: { children: ReactNode }) {
  const { db, actor, today } = await staffPage();
  await writeTodaysReminders(db, today);
  const may = (permission: Parameters<typeof can>[1]) => can(actor, permission);
  const [academy, enquiries, claims, messages, questions, kids] = await Promise.all([
    getSettings(db),
    may("enquiries") ? enquiryCounts(db, actor, today).then((counts) => counts.due) : 0,
    may("fees.collect") ? waitingClaims(db, actor).then((list) => list.length) : 0,
    may("messages") ? countWaiting(db, actor) : 0,
    may("questions") ? listQuestions(db, actor, "open").then((list) => list.length) : 0,
    childrenOf(db, actor),
  ]);

  const item = (show: boolean, entry: NavItem) => (show ? [entry] : []);
  const groups: NavItem[][] = [
    [
      { href: "/office", label: "Today", icon: "today", exact: true },
      ...item(may("enquiries"), { href: "/office/enquiries", label: "Enquiries", icon: "enquiries", waiting: enquiries }),
      ...item(may("students.view"), { href: "/office/students", label: "Students", icon: "students" }),
      ...item(may("fees.view"), { href: "/office/fees", label: "Fees", icon: "fees", waiting: claims }),
    ],
    [
      ...item(may("batches.view"), { href: "/office/timetable", label: "Timetable", icon: "timetable" }),
      ...item(may("batches.view"), { href: "/office/batches", label: "Batches", icon: "batches" }),
      ...item(may("tests"), { href: "/office/tests", label: "Tests", icon: "tests" }),
    ],
    [
      ...item(may("messages"), { href: "/office/messages", label: "Messages", icon: "messages", waiting: messages }),
      ...item(may("questions"), { href: "/office/questions", label: "Questions", icon: "questions", waiting: questions }),
      ...item(may("notices"), { href: "/office/notices", label: "Notices", icon: "notices" }),
    ],
    [
      ...item(may("students.contact"), { href: "/office/reports", label: "Excel files", icon: "reports" }),
      ...item(may("batches.edit"), may("setup") ? { href: "/office/setup", label: "Set-up", icon: "setup" } : { href: "/office/setup/branches", label: "Rooms and subjects", icon: "setup" }),
    ],
  ];
  const head = <Link href="/office" className="min-w-0"><Wordmark name={academy.name} /></Link>;
  const foot = (
    <div className="text-sm">
      <p className="truncate font-semibold">{actor.name}</p>
      <p className="text-soft">{ROLE_NAMES[actor.role]}</p>
      <div className="mt-2 flex flex-wrap gap-x-4 font-medium text-soft">
        {kids.length > 0 && <Link href="/home" className="py-1.5 hover:text-ink">My children</Link>}
        <Link href="/change-password" className="py-1.5 hover:text-ink">Password</Link>
        <form action={signOut}><button className="cursor-pointer py-1.5 hover:text-ink">Sign out</button></form>
      </div>
    </div>
  );

  return (
    <div className="lg:flex">
      <SideNav groups={groups} head={head} foot={foot} />
      <PhoneNav groups={groups} head={head} foot={foot} />
      <div className="min-w-0 flex-1">
        {academy.isSample && <p className="no-print bg-due-wash px-4 py-2 text-center text-sm text-due">Sample academy: every name and amount is made up, and WhatsApp and UPI links are off.</p>}
        <main id="main" className="mx-auto w-full max-w-6xl px-4 pt-6 pb-16 sm:px-6 lg:px-10 lg:pt-9">{children}</main>
      </div>
    </div>
  );
}
