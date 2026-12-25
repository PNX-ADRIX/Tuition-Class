import type { ReactNode } from "react";
import { can, type Actor } from "@/lib/permissions";
import { PageHead, Tabs } from "@/ui/page";

const TABS = [
  { tab: "academy", href: "/office/setup", label: "Academy" },
  { tab: "courses", href: "/office/courses", label: "Courses and fees" },
  { tab: "branches", href: "/office/setup/branches", label: "Branches and rooms" },
  { tab: "staff", href: "/office/setup/staff", label: "Staff" },
  { tab: "website", href: "/office/setup/website", label: "Website" },
] as const;

/** Managers only look after rooms and subjects, so they get no tabs. */
export function SetupHead({ actor, tab, note, children }: { actor: Actor; tab: (typeof TABS)[number]["tab"]; note?: string; children?: ReactNode }) {
  if (!can(actor, "setup")) return <PageHead title="Rooms and subjects" note={note}>{children}</PageHead>;
  return (
    <>
      <PageHead title="Set-up" note={note}>{children}</PageHead>
      <Tabs label="Set-up" items={TABS.map((item) => ({ href: item.href, label: item.label, active: item.tab === tab }))} />
    </>
  );
}
