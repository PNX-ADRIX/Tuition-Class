import type { Metadata } from "next";
import { hideMarks, removeExam, showMarks } from "@/features/exams/actions";
import { ExamPopup } from "@/features/exams/exam-form";
import { MarksForm } from "@/features/exams/marks-form";
import { getExam } from "@/features/exams/service";
import { listSubjects } from "@/features/setup/service";
import { formatDate, formatDayShort } from "@/lib/dates";
import { can } from "@/lib/permissions";
import { idFrom, orNotFound, staffPage } from "@/server/session";
import { ActionButton } from "@/ui/form";
import { Badge, Empty, PageHead, Panel } from "@/ui/page";
import { Popup } from "@/ui/popup";
import { Cell, Row, Table } from "@/ui/table";

export const metadata: Metadata = { title: "Test" };

export default async function TestPage({ params }: PageProps<"/office/tests/[id]">) {
  const { db, actor, today } = await staffPage("tests");
  const [exam, subjects] = await Promise.all([orNotFound(getExam(db, actor, idFrom((await params).id))), listSubjects(db)]);
  const send = { examId: exam.id };
  const coming = exam.heldOn > today;
  return (
    <>
      <PageHead title={exam.name} note={`${exam.batchName}, ${exam.subjectName}, ${formatDayShort(exam.heldOn)}, ${exam.maxMarks} marks`} back={{ href: "/office/tests", label: "Tests" }}>
        <ExamPopup exam={exam} subjects={subjects} today={today} />
        {!exam.publishedOn && (
          <Popup label="Delete test" title={`Delete ${exam.name}?`} look="danger">
            <p className="mb-5 text-soft">The test and any marks entered for it are deleted. This can&apos;t be undone.</p>
            <ActionButton action={removeExam} send={send} look="danger">Delete test</ActionButton>
          </Popup>
        )}
        {!exam.publishedOn && !coming && exam.students.length > 0 && <ActionButton action={showMarks} send={send}>Show marks to families</ActionButton>}
        {exam.publishedOn && can(actor, "attendance.anyDay") && <ActionButton action={hideMarks} send={send} look="plain">Hide and correct</ActionButton>}
      </PageHead>
      {exam.students.length === 0 ? <Panel><Empty title="No students in this batch on that day" /></Panel>
        : coming ? <Panel><Empty title={`This test is on ${formatDate(exam.heldOn)}`}>Families can see the date. Enter the marks after the test.</Empty></Panel>
        : !exam.publishedOn ? <MarksForm key={exam.id} examId={exam.id} maxMarks={exam.maxMarks} students={exam.students} />
        : (
          <Panel title="Marks" note={`Families see these since ${formatDate(exam.publishedOn)}. The batch's average is ${exam.average ?? "–"} of ${exam.maxMarks}.`} flush>
            <Table label="Marks" head={["Student", "Remark", { label: "Marks", end: true }]}>
              {exam.students.map((pupil) => (
                <Row key={pupil.id}>
                  <Cell><span className="font-medium">{pupil.name}</span> <span className="text-soft">{pupil.admissionNo}</span></Cell>
                  <Cell className="text-soft">{pupil.remark}</Cell>
                  <Cell end side className="font-medium">{pupil.absent ? <Badge tone="bad">Absent</Badge> : pupil.score}</Cell>
                </Row>
              ))}
            </Table>
          </Panel>
        )}
    </>
  );
}
