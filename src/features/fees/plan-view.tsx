import type { ReactNode } from "react";
import { formatDate } from "@/lib/dates";
import { count, METHOD_NAMES, type Tone } from "@/lib/labels";
import { formatRupees } from "@/lib/money";
import { cn } from "@/ui/cn";
import { Badge, Facts } from "@/ui/page";
import { Cell, Row, RowLink, Table } from "@/ui/table";
import type { LedgerLine } from "./ledger";
import type { studentFees } from "./service";

export type Plan = Awaited<ReturnType<typeof studentFees>>[number];

/* How one fee plan looks, the same for the office and the family. */

export function PlanTotals({ plan }: { plan: Plan }) {
  const { ledger } = plan;
  const charges = plan.charges.filter((charge) => !charge.cancelledOn).reduce((total, charge) => total + charge.amountPaise, 0);
  return (
    <div className="grid gap-5 px-4 py-4 sm:grid-cols-[1fr_auto] sm:px-5">
      <Facts items={[
        ["Course fee", formatRupees(plan.feePaise)], ["Discount", plan.discountPaise > 0 && <>−{formatRupees(plan.discountPaise)} <span className="text-soft">{plan.discountReason}</span></>],
        ["Fee used", plan.closedOn && `${formatRupees(plan.closedFeePaise ?? 0)} up to ${formatDate(plan.closedOn)}`], ["Other charges", charges > 0 && formatRupees(charges)],
        ["Paid", formatRupees(ledger.paidPaise)], ["Paid before", plan.openingPaidPaise > 0 && <>{formatRupees(plan.openingPaidPaise)} <span className="text-soft">counted above, from the old records</span></>],
      ].map(([name, value]) => [name, value || null])} />
      <div className="sm:text-right">
        <p className="text-sm text-soft">{ledger.refundDuePaise > 0 ? "To pay back" : "Balance"}</p>
        <p className={cn("text-[26px] leading-8 font-semibold tracking-[-0.02em]", ledger.overduePaise > 0 && "text-bad")}>{formatRupees(ledger.refundDuePaise || ledger.balancePaise)}</p>
        {ledger.overduePaise > 0 && <p className="text-sm text-bad">{formatRupees(ledger.overduePaise)} is late</p>}
        {ledger.balancePaise === 0 && ledger.refundDuePaise === 0 && <p className="text-sm text-good">All paid</p>}
      </div>
    </div>
  );
}

function standing(line: LedgerLine): { tone: Tone; text: string } {
  if (line.status === "paid") return { tone: "good", text: "Paid" };
  if (line.status === "overdue") return { tone: "bad", text: `${count(line.daysLate, "day")} late` };
  if (line.status === "today") return { tone: "due", text: "Due today" };
  return line.status === "part" ? { tone: "due", text: "Part paid" } : { tone: "calm", text: "Later" };
}

export function PlanLines({ plan, side }: { plan: Plan; side?: (line: LedgerLine) => ReactNode }) {
  return (
    <Table label="What is due and when" head={["Due", "For", { label: "Amount", end: true }, { label: "Status", end: true }]}>
      {plan.ledger.lines.map((line) => {
        const { tone, text } = standing(line);
        return (
          <Row key={`${line.kind}${line.id}`}>
            <Cell className="font-medium whitespace-nowrap">{formatDate(line.dueOn)}</Cell>
            <Cell className="text-soft max-md:col-start-1 max-md:col-end-2">{line.label}{side?.(line)}</Cell>
            <Cell end phone="beside" className="whitespace-nowrap">{formatRupees(line.amountPaise)}{line.leftPaise > 0 && line.paidPaise > 0 && <span className="block text-sm text-soft">{formatRupees(line.leftPaise)} left</span>}</Cell>
            <Cell end side><Badge tone={tone}>{text}</Badge></Cell>
          </Row>
        );
      })}
    </Table>
  );
}

export function PlanReceipts({ plan, base }: { plan: Plan; base: string }) {
  return (
    <>
      <h3 className="px-4 pt-4 font-semibold md:hidden">Receipts</h3>
      <Table label="Receipts" head={["Receipt", "Paid by", { label: "Amount", end: true }]}>
        {plan.payments.map((payment) => (
          <Row key={payment.id}>
            <Cell><RowLink href={`${base}/${payment.id}`}>{payment.receiptNo}</RowLink><span className="block text-soft">{formatDate(payment.receivedOn)}</span></Cell>
            <Cell className="text-soft">{METHOD_NAMES[payment.method]}{payment.reference && `, ${payment.reference}`}</Cell>
            <Cell end side>{payment.cancelledOn ? <Badge tone="bad">Cancelled</Badge> : <span className="font-medium">{formatRupees(payment.amountPaise)}</span>}</Cell>
          </Row>
        ))}
      </Table>
    </>
  );
}
