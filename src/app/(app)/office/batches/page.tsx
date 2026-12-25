import type { Metadata } from "next";
import { BatchPopup } from "@/features/batches/batch-form";
import { listBatches, listCourses, type BatchView } from "@/features/batches/service";
import { listBranches } from "@/features/setup/service";
import { formatDate } from "@/lib/dates";
import { can } from "@/lib/permissions";
import { one, staffPage } from "@/server/session";
import { LinkButton } from "@/ui/button";
import { Badge, Empty, PageHead, Panel, Tabs } from "@/ui/page";
import { Cell, Row, RowLink, Table } from "@/ui/table";

export const metadata: Metadata = { title: "Batches" };

const VIEWS: Record<BatchView, { label: string; empty: string }> = {
  running: { label: "Running", empty: "No batch is running" }, coming: { label: "Starting later", empty: "No batch starts later" }, finished: { label: "Finished", empty: "No batch has finished yet" },
};

export default async function BatchesPage({ searchParams }: PageProps<"/office/batches">) {
  const { db, actor, today } = await staffPage("batches.view");
  const asked = one((await searchParams).view);
  const view = asked === "coming" || asked === "finished" ? asked : "running";
  const [running, coming, finished, courses, branches] = await Promise.all([
    listBatches(db, actor, { view: "running" }, today), listBatches(db, actor, { view: "coming" }, today), listBatches(db, actor, { view: "finished" }, today), listCourses(db), listBranches(db, actor),
  ]);
  const lists = { running, coming, finished };
  const list = lists[view];

  return (
    <>
      <PageHead title="Batches">
        {can(actor, "setup") && <LinkButton href="/office/courses" look="plain">Courses and fees</LinkButton>}
        {can(actor, "batches.edit") && courses.length > 0 && <BatchPopup courses={courses} branches={branches} />}
      </PageHead>
      <Tabs label="Batches" items={(Object.keys(VIEWS) as BatchView[]).map((key) => ({ href: `/office/batches?view=${key}`, label: VIEWS[key].label, count: lists[key].length, active: key === view }))} />
      <Panel flush>
        {list.length === 0 ? (
          <Empty title={VIEWS[view].empty}>{can(actor, "batches.edit") && courses.length === 0 && "Add a course first. A batch always belongs to one."}</Empty>
        ) : (
          <Table label={VIEWS[view].label} head={["Batch", "Teachers", "Dates", { label: "Seats taken", end: true }]}>
            {list.map((batch) => (
              <Row key={batch.id}>
                <Cell><RowLink href={`/office/batches/${batch.id}`}>{batch.name}</RowLink><span className="block text-soft">{batch.courseName}{branches.length > 1 && `, ${batch.branchName}`}</span></Cell>
                <Cell className="text-soft">{batch.teachers}</Cell>
                <Cell className="whitespace-nowrap text-soft">{formatDate(batch.startsOn)} to {formatDate(batch.endsOn)}</Cell>
                <Cell end side>{batch.taken >= batch.seats ? <Badge tone="due">Full, {batch.taken}</Badge> : <>{batch.taken} <span className="text-soft">of {batch.seats}</span></>}</Cell>
              </Row>
            ))}
          </Table>
        )}
      </Panel>
    </>
  );
}
