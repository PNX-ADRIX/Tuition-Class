import type { Metadata } from "next";
import { summariesFor } from "@/features/attendance/service";
import { BatchPopup } from "@/features/batches/batch-form";
import { getBatch, listCourses } from "@/features/batches/service";
import { ExamPopup } from "@/features/exams/exam-form";
import { listBranches, listSubjects, timetableChoices } from "@/features/setup/service";
import { stopWeekly } from "@/features/timetable/actions";
import { LessonPopup } from "@/features/timetable/lesson-form";
import { weeklySlots } from "@/features/timetable/service";
import { addDays, formatDate, formatTime, WEEKDAYS } from "@/lib/dates";
import { can } from "@/lib/permissions";
import { idFrom, orNotFound, staffPage } from "@/server/session";
import { PlainLinkButton } from "@/ui/button";
import { ActionButton } from "@/ui/form";
import { Empty, Facts, PageHead, Panel } from "@/ui/page";
import { Popup } from "@/ui/popup";
import { Cell, Row, RowLink, Table } from "@/ui/table";

export const metadata: Metadata = { title: "Batch" };

export default async function BatchPage({ params }: PageProps<"/office/batches/[id]">) {
  const { db, actor, today } = await staffPage("batches.view");
  const batch = await orNotFound(getBatch(db, actor, idFrom((await params).id), today));
  const mayEdit = can(actor, "batches.edit");
  const seesAttendance = can(actor, "attendance.mark");
  // A finished batch only opens for its own details, so a wrong end date can be put right.
  const edits = mayEdit && batch.view !== "finished";
  const [slots, summaries, courses, branches, choices, subjects] = await Promise.all([
    weeklySlots(db, { batchIds: [batch.id] }, today),
    summariesFor(db, seesAttendance ? batch.students.map((student) => student.id) : [], { from: addDays(today, -29), to: today }),
    mayEdit ? listCourses(db) : [], mayEdit ? listBranches(db, actor) : [], timetableChoices(db, actor), can(actor, "tests") ? listSubjects(db) : [],
  ]);

  return (
    <>
      <PageHead title={batch.name} note={batch.courseName} back={{ href: "/office/batches", label: "Batches" }}>
        {can(actor, "tests") && batch.view === "running" && <ExamPopup batches={[batch]} subjects={subjects} today={today} />}
        {mayEdit && <BatchPopup batch={batch} courses={courses} branches={branches} />}
      </PageHead>
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <div className="grid gap-5">
          <Panel><Facts items={[
            ["Runs", `${formatDate(batch.startsOn)} to ${formatDate(batch.endsOn)}`], ["Seats", `${batch.taken} of ${batch.seats} taken`], ["Branch", batch.branchName], ["Teachers", batch.teachers],
          ]} /></Panel>
          <Panel title="Every week" flush side={edits && <><LessonPopup kind="extra" batches={[batch]} choices={choices} today={today} /><LessonPopup kind="weekly" batches={[batch]} choices={choices} today={today} /></>}>
            {slots.length === 0 ? <Empty title={batch.view === "finished" ? "This batch has finished" : "No weekly classes yet"} /> : (
              <Table label="Weekly classes" head={["Day", "Subject", ...(edits ? [{ label: "Change", end: true }] : [])]}>
                {slots.map((slot) => (
                  <Row key={slot.id}>
                    <Cell className="whitespace-nowrap"><span className="font-medium">{WEEKDAYS[slot.weekday - 1]}</span><span className="block text-soft">{formatTime(slot.startTime)} to {formatTime(slot.endTime)}</span></Cell>
                    <Cell>{slot.subjectName}<span className="block text-soft">{slot.teacherName}{slot.roomName && `, ${slot.roomName}`}{slot.fromDate > today && `, from ${formatDate(slot.fromDate)}`}</span></Cell>
                    {edits && (
                      <Cell end side>
                        <Popup label="Stop" title={`Stop ${slot.subjectName} on ${WEEKDAYS[slot.weekday - 1]}s at ${formatTime(slot.startTime)}?`} size="sm">
                          <p className="mb-5 text-soft">From today this class is off the timetable. Classes already held stay in the records.</p>
                          <ActionButton action={stopWeekly} send={{ slotId: slot.id }} look="danger">Stop this class</ActionButton>
                        </Popup>
                      </Cell>
                    )}
                  </Row>
                ))}
              </Table>
            )}
          </Panel>
        </div>
        <Panel title="Students" note={seesAttendance && "Attendance is for the last 30 days."} flush side={seesAttendance && batch.students.length > 0 && <PlainLinkButton href={`/office/files/attendance?batchId=${batch.id}&month=${today.slice(0, 7)}`} look="plain" size="sm">This month in Excel</PlainLinkButton>}>
          {batch.students.length === 0 ? <Empty title="No students yet">Students join a batch when you admit them.</Empty> : (
            <Table label="Students" head={["Student", "Joined", ...(seesAttendance ? [{ label: "Attendance", end: true }] : [])]}>
              {batch.students.map((student) => {
                const percent = summaries.get(student.id)?.percent ?? null;
                return (
                  <Row key={student.id}>
                    <Cell><RowLink href={`/office/students/${student.id}`}>{student.name}</RowLink><span className="block text-soft">{student.admissionNo}</span></Cell>
                    <Cell className="text-soft" label="Joined" phone="hide">{formatDate(student.joinedOn)}</Cell>
                    {seesAttendance && <Cell end side className={percent !== null && percent < 75 ? "font-semibold text-bad" : ""}>{percent === null ? <span className="text-soft">–</span> : `${percent}%`}</Cell>}
                  </Row>
                );
              })}
            </Table>
          )}
        </Panel>
      </div>
    </>
  );
}
