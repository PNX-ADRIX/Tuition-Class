import type { Metadata } from "next";
import { waitingClaims } from "@/features/fees/claims";
import { FeesTabs } from "@/features/fees/fees-tabs";
import { takingsBetween } from "@/features/fees/service";
import { addDays, addMonths, formatDate, isDate } from "@/lib/dates";
import { METHOD_NAMES } from "@/lib/labels";
import { formatRupees } from "@/lib/money";
import { can } from "@/lib/permissions";
import { one, staffPage } from "@/server/session";
import { LinkButton, PlainLinkButton } from "@/ui/button";
import { Badge, Empty, PageHead, Panel } from "@/ui/page";
import { DateFilter } from "@/ui/search";
import { Cell, Row, RowLink, Table } from "@/ui/table";
import type { PaymentMethod } from "@/db/schema";

export const metadata: Metadata = { title: "Collected" };

export default async function CollectedPage({ searchParams }: PageProps<"/office/fees/collected">) {
  const { db, actor, today } = await staffPage("fees.view");
  const query = await searchParams;
  const monthStart = `${today.slice(0, 7)}-01`;
  const to = isDate(one(query.to)) ? one(query.to) : today;
  const asked = one(query.from);
  const from = isDate(asked) && asked <= to ? asked : monthStart <= to ? monthStart : to;
  const [{ receipts, refunds, collected, paidBack, remaining }, claims] = await Promise.all([takingsBetween(db, actor, { from, to }), can(actor, "fees.collect") ? waitingClaims(db, actor) : null]);
  const quick = [["Today", today, today], ["This month", monthStart, today], ["Last month", addMonths(monthStart, -1), addDays(monthStart, -1)]] as const;
  const sums = refunds.length ? [["Collected", collected], ["Paid back", paidBack], ["Remaining", remaining]] as const : [["Collected", collected]] as const;
  // The same order in every line, so one method can be read from top to bottom.
  const methods = (Object.keys(remaining.byMethod) as PaymentMethod[]).sort((a, b) => (collected.byMethod[b] ?? 0) - (collected.byMethod[a] ?? 0));

  return (
    <>
      <PageHead title="Fees"><PlainLinkButton href={`/office/files/collection?from=${from}&to=${to}`} look="plain">Excel</PlainLinkButton></PageHead>
      <FeesTabs view="collected" claims={claims && claims.length} />
      <div className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-3">
        <DateFilter label="From" name="from" value={from} />
        <DateFilter label="To" name="to" value={to} />
        <div className="flex flex-wrap gap-2">
          {quick.map(([label, start, end]) => <LinkButton key={label} href={`/office/fees/collected?from=${start}&to=${end}`} size="sm" look="plain" aria-current={start === from && end === to ? "true" : undefined} className="aria-[current]:border-pen aria-[current]:bg-pen-wash aria-[current]:text-pen">{label}</LinkButton>)}
        </div>
      </div>
      <Panel className="mb-5">
        <div className="divide-y divide-line">
          {sums.map(([label, sum]) => (
            <dl key={label} className="flex flex-wrap items-end gap-x-9 gap-y-4 py-4 tabular-nums first:pt-0 last:pb-0">
              <div className="min-w-32"><dt className="text-sm text-soft">{label}</dt><dd className="text-[26px] leading-8 font-semibold tracking-[-0.02em]">{formatRupees(sum.totalPaise)}</dd></div>
              {methods.map((method) => <div key={method} className="min-w-20"><dt className="text-sm text-soft">{METHOD_NAMES[method]}</dt><dd className="font-medium">{formatRupees(sum.byMethod[method] ?? 0)}</dd></div>)}
            </dl>
          ))}
        </div>
      </Panel>
      <Panel flush>
        {receipts.length === 0 ? <Empty title="No payments in these days" /> : (
          <Table label="Receipts" head={["Receipt", "Student", "Paid by", { label: "Amount", end: true }]}>
            {receipts.map((row) => (
              <Row key={row.id}>
                <Cell className="whitespace-nowrap"><RowLink href={`/office/receipts/${row.id}`}>{row.receiptNo}</RowLink><span className="block text-soft">{formatDate(row.receivedOn)}</span></Cell>
                <Cell>{row.studentName}<span className="block text-soft">{row.title}</span></Cell>
                <Cell className="text-soft">{METHOD_NAMES[row.method]}{row.reference && `, ${row.reference}`}{row.takenBy && <span className="block">Taken by {row.takenBy}</span>}</Cell>
                <Cell end side>{row.cancelledOn ? <Badge tone="bad">Cancelled</Badge> : <span className="font-semibold">{formatRupees(row.amountPaise)}</span>}</Cell>
              </Row>
            ))}
          </Table>
        )}
      </Panel>
      {refunds.length > 0 && (
        <Panel title="Paid back" flush className="mt-5">
          <Table label="Paid back" head={["Student", "Date", "Paid by", { label: "Amount", end: true }]}>
            {refunds.map((row) => (
              <Row key={row.id}>
                <Cell><RowLink href={`/office/students/${row.studentId}/fees`}>{row.studentName}</RowLink><span className="block text-soft">{row.title}</span></Cell>
                <Cell className="whitespace-nowrap text-soft">{formatDate(row.paidOn)}</Cell>
                <Cell className="text-soft">{METHOD_NAMES[row.method]}{row.reference && `, ${row.reference}`}{row.givenBy && <span className="block">Given by {row.givenBy}</span>}</Cell>
                <Cell end side><span className="font-semibold">{formatRupees(row.amountPaise)}</span></Cell>
              </Row>
            ))}
          </Table>
        </Panel>
      )}
    </>
  );
}
