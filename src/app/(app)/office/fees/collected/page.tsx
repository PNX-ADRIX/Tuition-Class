import type { Metadata } from "next";
import { waitingClaims } from "@/features/fees/claims";
import { FeesTabs } from "@/features/fees/fees-tabs";
import { collectedBetween } from "@/features/fees/service";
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
  const [{ rows, totalPaise, byMethod }, claims] = await Promise.all([collectedBetween(db, actor, { from, to }), can(actor, "fees.collect") ? waitingClaims(db, actor) : null]);
  const quick = [["Today", today, today], ["This month", monthStart, today], ["Last month", addMonths(monthStart, -1), addDays(monthStart, -1)]] as const;
  const methods = Object.entries(byMethod) as [PaymentMethod, number][];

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
        <dl className="flex flex-wrap items-end gap-x-9 gap-y-4 tabular-nums">
          <div><dt className="text-sm text-soft">Collected</dt><dd className="text-[26px] leading-8 font-semibold tracking-[-0.02em]">{formatRupees(totalPaise)}</dd></div>
          {methods.sort(([, a], [, b]) => b - a).map(([method, paise]) => <div key={method}><dt className="text-sm text-soft">{METHOD_NAMES[method]}</dt><dd className="font-medium">{formatRupees(paise)}</dd></div>)}
        </dl>
      </Panel>
      <Panel flush>
        {rows.length === 0 ? <Empty title="No payments in these days" /> : (
          <Table label="Receipts" head={["Receipt", "Student", "Paid by", { label: "Amount", end: true }]}>
            {rows.map((row) => (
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
    </>
  );
}
