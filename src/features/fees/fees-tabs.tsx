import type { DueView } from "./service";
import { Tabs } from "@/ui/page";

type View = DueView | "claims" | "collected";

/** The same tabs on every page about money. `claims` is null for people who can't take fees. */
export function FeesTabs({ view, claims }: { view: View; claims: number | null }) {
  const tab = (key: View, label: string, href: string, count?: number) => ({ href, label, count, active: key === view });
  return (
    <Tabs label="Fees" items={[
      tab("overdue", "Late", "/office/fees"), tab("all", "All dues", "/office/fees?view=all"),
      ...(claims === null ? [] : [tab("claims", "UPI to check", "/office/fees/claims", claims)]),
      tab("refunds", "Refunds", "/office/fees?view=refunds"), tab("collected", "Collected", "/office/fees/collected"),
    ]} />
  );
}
