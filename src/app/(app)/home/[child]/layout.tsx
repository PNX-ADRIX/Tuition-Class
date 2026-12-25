import Link from "next/link";
import { signOut } from "@/features/account/actions";
import { ChildSwitch } from "@/features/family/child-switch";
import { getSettings } from "@/features/settings/service";
import { ROLE_NAMES } from "@/lib/labels";
import { isStaff } from "@/lib/permissions";
import { familyPage } from "@/server/family";
import { BottomNav, PhoneNav, SideNav, type NavItem } from "@/ui/nav";
import { Wordmark } from "@/ui/wordmark";

/** The frame around a child's pages: a bar at the bottom of a phone, a menu beside the page on a computer. */
export default async function ChildLayout({ children, params }: LayoutProps<"/home/[child]">) {
  const { db, actor, child, children: family, base } = await familyPage((await params).child);
  const academy = await getSettings(db);
  const main: NavItem[] = [
    { href: base, label: "Home", icon: "today", exact: true },
    { href: `${base}/timetable`, label: "Timetable", icon: "timetable" },
    { href: `${base}/attendance`, label: "Attendance", icon: "attendance" },
    { href: `${base}/marks`, label: "Marks", icon: "tests" },
    { href: `${base}/fees`, label: "Fees", icon: "fees" },
  ];
  const groups: NavItem[][] = [main, [
    { href: `${base}/notices`, label: "Notices", icon: "notices" },
    { href: `${base}/ask`, label: "Ask the office", icon: "questions" },
  ]];
  const head = <Link href={base} className="min-w-0"><Wordmark name={academy.name} /></Link>;
  const foot = (
    <div className="text-sm">
      <p className="truncate font-semibold">{actor.name}</p>
      <p className="text-soft">{ROLE_NAMES[actor.role]}</p>
      <div className="mt-2 flex flex-wrap gap-x-4 font-medium text-soft">
        {isStaff(actor) && <Link href="/office" className="py-1.5 hover:text-ink">Back to the office</Link>}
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
        <main id="main" className="mx-auto w-full max-w-4xl px-4 pt-6 pb-28 sm:px-6 lg:px-10 lg:pt-9 lg:pb-16">
          {family.length > 1 && <ChildSwitch list={family} current={child.id} />}
          {children}
        </main>
      </div>
      <BottomNav items={main} />
    </div>
  );
}
