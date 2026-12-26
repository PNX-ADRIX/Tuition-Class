import type { Metadata } from "next";
import { LIST_LIMIT } from "@/db/filters";
import { listBatches } from "@/features/batches/service";
import { ExamPopup } from "@/features/exams/exam-form";
import { examStage, listExams } from "@/features/exams/service";
import { listSubjects } from "@/features/setup/service";
import { formatDate } from "@/lib/dates";
import { one, staffPage } from "@/server/session";
import { Badge, Empty, ListEnd, PageHead, Panel } from "@/ui/page";
import { Filter } from "@/ui/search";
import { Cell, Row, RowLink, Table } from "@/ui/table";

export const metadata: Metadata = { title: "Tests" };

const STAGES = {
  shown: <Badge tone="good">Families see them</Badge>, coming: <Badge>Coming up</Badge>, entered: <Badge tone="due">Not shown yet</Badge>, missing: <Badge tone="due">Marks missing</Badge>,
};

export default async function TestsPage({ searchParams }: PageProps<"/office/tests">) {
  const { db, actor, today } = await staffPage("tests");
  const [batches, subjects] = await Promise.all([listBatches(db, actor, { view: "running" }, today), listSubjects(db)]);
  const picked = one((await searchParams).batch);
  const batch = batches.find((row) => String(row.id) === picked);
  const tests = await listExams(db, actor, { batchId: batch?.id });
  return (
    <>
      <PageHead title="Tests">
        {batches.length > 1 && <Filter label="Batch" name="batch" empty="All batches" options={batches.map((row) => ({ value: row.id, label: row.name }))} />}
        {batches.length > 0 && <ExamPopup batches={batches} subjects={subjects} today={today} />}
      </PageHead>
      <Panel flush>
        {tests.length === 0 ? <Empty title="No tests yet">Add a test, enter the marks, then show them to families.</Empty> : (
          <Table label="Tests" head={["Test", "Batch", "Date", { label: "Marks", end: true }]}>
            {tests.map((test) => (
              <Row key={test.id}>
                <Cell><RowLink href={`/office/tests/${test.id}`}>{test.name}</RowLink><span className="block text-soft">{test.subjectName}, {test.maxMarks} marks</span></Cell>
                <Cell className="text-soft">{test.batchName}</Cell>
                <Cell className="whitespace-nowrap text-soft">{formatDate(test.heldOn)}</Cell>
                <Cell end side>{STAGES[examStage(test, today)]}</Cell>
              </Row>
            ))}
          </Table>
        )}
      </Panel>
      <ListEnd shown={tests.length} limit={LIST_LIMIT}>Pick a batch to see its older ones.</ListEnd>
    </>
  );
}

