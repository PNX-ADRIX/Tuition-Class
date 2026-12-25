import { formatDate } from "@/lib/dates";
import { Badge, Empty, Panel } from "@/ui/page";
import { Cell, Row, Table } from "@/ui/table";
import type { resultsFor, upcomingExams } from "./service";

type Props = { results: Awaited<ReturnType<typeof resultsFor>>; coming: Awaited<ReturnType<typeof upcomingExams>> };

/** One student's marks with the batch average, and the tests ahead. Never another child's marks or a rank. */
export function ResultsView({ results, coming }: Props) {
  return (
    <div className="grid gap-5">
      {coming.length > 0 && (
        <Panel title="Coming up" flush>
          <Table label="Tests coming up" head={["Test", { label: "Date", end: true }]}>
            {coming.map((test) => (
              <Row key={test.id}><Cell><span className="font-medium">{test.name}</span><span className="block text-soft">{test.subjectName}, {test.maxMarks} marks</span></Cell><Cell end side className="whitespace-nowrap">{formatDate(test.heldOn)}</Cell></Row>
            ))}
          </Table>
        </Panel>
      )}
      <Panel title="Marks" flush>
        {results.length === 0 ? <Empty title="No marks yet">They appear here when a teacher shows them.</Empty> : (
          <Table label="Marks" head={["Test", "Remark", { label: "Batch average", end: true }, { label: "Marks", end: true }]}>
            {results.map((test) => (
              <Row key={test.examId}>
                <Cell><span className="font-medium">{test.examName}, {test.subjectName}</span><span className="block text-soft">{formatDate(test.heldOn)}</span></Cell>
                <Cell className="text-soft">{test.remark}</Cell>
                <Cell end className="text-soft" label="Batch average">{test.average ?? "–"}</Cell>
                <Cell end side>{test.score === null ? <Badge tone="bad">Absent</Badge> : <><span className="font-semibold">{test.score}</span> <span className="text-soft">of {test.maxMarks}</span></>}</Cell>
              </Row>
            ))}
          </Table>
        )}
      </Panel>
    </div>
  );
}
