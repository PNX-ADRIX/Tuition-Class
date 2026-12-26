import type { Metadata } from "next";
import { LIST_LIMIT } from "@/db/filters";
import { listCourses } from "@/features/batches/service";
import { EnquiryPopup } from "@/features/enquiries/enquiry-form";
import { enquiryCounts, listEnquiries, type EnquiryView } from "@/features/enquiries/service";
import { listBranches } from "@/features/setup/service";
import { formatDate, formatDayShort } from "@/lib/dates";
import { SOURCE_NAMES, STATUS } from "@/lib/labels";
import { one, staffPage } from "@/server/session";
import { Badge, Empty, ListEnd, PageHead, Panel, Tabs } from "@/ui/page";
import { PhoneLink } from "@/ui/phone-link";
import { Search } from "@/ui/search";
import { Cell, Row, RowLink, Table } from "@/ui/table";

export const metadata: Metadata = { title: "Enquiries" };

const VIEWS: Record<EnquiryView, { label: string; empty: string }> = {
  due: { label: "To call", empty: "Nobody to call today" }, open: { label: "All open", empty: "No open enquiries" }, joined: { label: "Joined", empty: "Nobody has joined yet" },
  lost: { label: "Not joining", empty: "Nobody has said no" }, all: { label: "All", empty: "No enquiries yet" },
};

export default async function EnquiriesPage({ searchParams }: PageProps<"/office/enquiries">) {
  const { db, actor, today } = await staffPage("enquiries");
  const query = await searchParams;
  const asked = one(query.view);
  const search = one(query.q);
  // Someone who searches wants to find the person wherever they are.
  const view = (asked in VIEWS ? asked : search ? "all" : "due") as EnquiryView;
  const [list, counts, courses, branches] = await Promise.all([
    listEnquiries(db, actor, { view, search }, today), enquiryCounts(db, actor, today), listCourses(db), listBranches(db, actor),
  ]);

  return (
    <>
      <PageHead title="Enquiries">
        <Search label="Name or mobile" />
        <EnquiryPopup branches={branches.filter((branch) => branch.active).map((branch) => ({ value: branch.id, label: branch.name }))} courses={courses.filter((course) => course.active)} />
      </PageHead>
      <Tabs label="Enquiries" items={(Object.keys(VIEWS) as EnquiryView[]).map((key) => ({ href: `/office/enquiries?${new URLSearchParams({ view: key, ...(search && { q: search }) })}`, label: VIEWS[key].label, count: counts[key], active: key === view }))} />
      <Panel flush>
        {list.length === 0 ? <Empty title={search ? `Nothing found for “${search}”` : VIEWS[view].empty} /> : (
          <Table label={VIEWS[view].label} head={["Student", "Parent", view === "due" || view === "open" ? "Call on" : "Asked on", { label: "Status", end: true }]}>
            {list.map((row) => {
              const calls = view === "due" || view === "open";
              const late = calls && row.nextCallOn !== null && row.nextCallOn < today;
              return (
                <Row key={row.id}>
                  <Cell><RowLink href={`/office/enquiries/${row.id}`}>{row.studentName}</RowLink><span className="block text-soft">{row.courseName ?? row.classLevel}</span></Cell>
                  <Cell><span className="block">{row.parentName}</span>{row.phone && <PhoneLink phone={row.phone} />}</Cell>
                  <Cell className={late ? "font-medium text-bad" : "text-soft"} label={calls ? "Call on" : undefined}>
                    {!calls ? formatDate(row.createdOn) : row.nextCallOn === null ? "No date" : row.nextCallOn === today ? "Today" : formatDayShort(row.nextCallOn)}
                    {row.assignedName && <span className="block font-normal text-soft">{row.assignedName}</span>}
                  </Cell>
                  <Cell end side><Badge tone={STATUS[row.status].tone}>{STATUS[row.status].label}</Badge><span className="mt-1 block text-sm text-soft max-lg:hidden">{SOURCE_NAMES[row.source]}</span></Cell>
                </Row>
              );
            })}
          </Table>
        )}
      </Panel>
      <ListEnd shown={list.length} limit={LIST_LIMIT}>Search to find anyone else.</ListEnd>
    </>
  );
}
