import type { Metadata } from "next";
import { waitingClaims } from "@/features/fees/claims";
import { FeesTabs } from "@/features/fees/fees-tabs";
import { feesDue, type DueView } from "@/features/fees/service";
import { formatDate } from "@/lib/dates";
import { count } from "@/lib/labels";
import { formatRupees } from "@/lib/money";
import { can } from "@/lib/permissions";
import { one, staffPage } from "@/server/session";
import { PlainLinkButton } from "@/ui/button";
import { Empty, PageHead, Panel } from "@/ui/page";
import { PhoneLink } from "@/ui/phone-link";
import { Search } from "@/ui/search";
import { Cell, Row, RowLink, Table } from "@/ui/table";

export const metadata: Metadata = { title: "Fees" };

const EMPTY: Record<DueView, string> = { overdue: "Nobody is late", all: "Every fee is paid", refunds: "No refunds to pay" };

export default async function FeesPage({ searchParams }: PageProps<"/office/fees">) {
  const { db, actor, today } = await staffPage("fees.view");
  const query = await searchParams;
  const asked = one(query.view);
  const view: DueView = asked === "all" || asked === "refunds" ? asked : "overdue";
  const search = one(query.q);
  const [list, claims] = await Promise.all([feesDue(db, actor, { view, search }, today), can(actor, "fees.collect") ? waitingClaims(db, actor) : null]);
  const amount = (row: (typeof list)[number]) => (view === "overdue" ? row.overduePaise : view === "refunds" ? row.refundDuePaise : row.balancePaise);
  const total = list.reduce((sum, row) => sum + amount(row), 0);
  const people = new Set(list.map((row) => row.studentId)).size;

  return (
    <>
      <PageHead title="Fees" note={list.length > 0 && `${formatRupees(total)} ${view === "refunds" ? "to pay back to" : view === "overdue" ? "late, from" : "to come, from"} ${count(people, "student")}`}>
        <Search label="Name, number or parent" />
        <PlainLinkButton href="/office/files/dues" look="plain">Excel</PlainLinkButton>
      </PageHead>
      <FeesTabs view={view} claims={claims && claims.length} />
      <Panel flush>
        {list.length === 0 ? <Empty title={search ? `Nobody found for “${search}”` : EMPTY[view]} /> : (
          <Table label="Fees" head={["Student", "Parent", ...(view === "refunds" ? [] : ["Due"]), { label: "Amount", end: true }]}>
            {list.map((row) => (
              <Row key={row.planId}>
                <Cell><RowLink href={`/office/students/${row.studentId}/fees`}>{row.studentName}</RowLink><span className="block text-soft">{row.title}</span></Cell>
                <Cell><span className="block">{row.parentName}</span>{row.parentPhone && <PhoneLink phone={row.parentPhone} />}</Cell>
                {view !== "refunds" && (
                  <Cell className="whitespace-nowrap">
                    {row.next && <span className="block">{formatDate(row.next.dueOn)}</span>}
                    {row.daysLate > 0 && <span className="text-bad">{count(row.daysLate, "day")} late</span>}
                  </Cell>
                )}
                <Cell end side className="whitespace-nowrap"><span className="font-semibold">{formatRupees(amount(row))}</span>{view === "overdue" && row.balancePaise > row.overduePaise && <span className="block text-sm text-soft">{formatRupees(row.balancePaise)} in all</span>}</Cell>
              </Row>
            ))}
          </Table>
        )}
      </Panel>
    </>
  );
}
