import { formatDayShort, formatTime } from "@/lib/dates";
import { MARK_NAMES, MARK_TONES } from "@/lib/labels";
import { Badge, Empty, Figure, Panel } from "@/ui/page";
import { Cell, Row, Table } from "@/ui/table";
import type { attendanceFor } from "./service";

/** One student's attendance, the same for the office and the family. */
export function AttendanceView({ days, summary, empty }: Awaited<ReturnType<typeof attendanceFor>> & { empty: string }) {
  if (days.length === 0) return <Panel><Empty title={empty} /></Panel>;
  return (
    <>
      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Figure label="Attendance" value={summary.percent === null ? "–" : `${summary.percent}%`} tone={summary.percent !== null && summary.percent < 75 ? "bad" : undefined} />
        <Figure label="Came" value={summary.present + summary.late} note={summary.late ? `${summary.late} of them late` : undefined} />
        <Figure label="Absent" value={summary.absent} />
        <Figure label="On leave" value={summary.leave} />
      </div>
      <Panel flush>
        <Table label="Attendance" head={["Day", "Class", "Taught", { label: "Mark", end: true }]}>
          {days.map((day) => (
            <Row key={`${day.date}${day.startTime}${day.subjectName}`}>
              <Cell className="whitespace-nowrap"><span className="font-medium">{formatDayShort(day.date)}</span><span className="block text-soft">{formatTime(day.startTime)}</span></Cell>
              <Cell>{day.subjectName}<span className="block text-soft">{day.batchName}</span></Cell>
              <Cell className="text-soft">{day.topic}</Cell>
              <Cell end side><Badge tone={MARK_TONES[day.mark]}>{MARK_NAMES[day.mark]}</Badge></Cell>
            </Row>
          ))}
        </Table>
      </Panel>
    </>
  );
}
