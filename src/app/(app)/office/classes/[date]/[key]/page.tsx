import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Register } from "@/features/attendance/register";
import { registerFor } from "@/features/attendance/service";
import { timetableChoices } from "@/features/setup/service";
import { cancelOne, changeTeacher, restoreOne, saveRegister } from "@/features/timetable/actions";
import { findClass } from "@/features/timetable/service";
import { formatDayShort, formatTime, isDate } from "@/lib/dates";
import { MARK_NAMES, MARK_TONES } from "@/lib/labels";
import { can, inBranch } from "@/lib/permissions";
import { orNotFound, staffPage } from "@/server/session";
import { SelectField, TextField } from "@/ui/fields";
import { ActionButton, Form, FormError, Submit } from "@/ui/form";
import { Badge, Empty, Facts, PageHead, Panel } from "@/ui/page";
import { Popup } from "@/ui/popup";
import { Cell, Row, Table } from "@/ui/table";

export const metadata: Metadata = { title: "Class" };

export default async function ClassPage({ params }: PageProps<"/office/classes/[date]/[key]">) {
  const { db, actor, today } = await staffPage("batches.view");
  const { date, key } = await params;
  if (!isDate(date)) notFound();

  const register = can(actor, "attendance.mark") ? await orNotFound(registerFor(db, actor, { date, key }, today)) : null;
  const day = register?.day ?? (await findClass(db, date, key));
  if (!day || (!register && !inBranch(actor, day.branchId))) notFound();
  const edits = can(actor, "batches.edit");
  const teachers = edits && day.status === "planned" ? (await timetableChoices(db, actor)).teachers.filter((person) => person.branchId === null || person.branchId === day.branchId) : [];
  const one = { date, key };

  return (
    <>
      <PageHead title={day.batchName} note={`${day.subjectName}, ${formatDayShort(date)}, ${formatTime(day.startTime)} to ${formatTime(day.endTime)}`} back={{ href: `/office/timetable?week=${date}`, label: "Timetable" }}>
        {edits && day.status === "planned" && (
          <>
            <Popup label="Change teacher" title="Change the teacher for this day">
              <Form action={changeTeacher} send={one} className="grid gap-4">
                <FormError /><FormError name="clash" />
                <SelectField name="teacherId" label="Teacher" defaultValue={day.teacherId} options={teachers.map((person) => ({ value: person.id, label: person.name }))} />
                <Submit>Change teacher</Submit>
              </Form>
            </Popup>
            <Popup label="Cancel class" title="Cancel this class" look="danger">
              <Form action={cancelOne} send={one} className="grid gap-4">
                <FormError />
                <TextField name="reason" label="Why" hint="Families see this in their timetable." placeholder="Teacher is unwell" />
                <Submit look="danger">Cancel class</Submit>
              </Form>
            </Popup>
          </>
        )}
        {edits && day.status === "cancelled" && <ActionButton action={restoreOne} send={one} look="plain">Put the class back</ActionButton>}
      </PageHead>

      <div className="grid gap-5">
        {day.status === "cancelled" && <p className="rounded-panel bg-due-wash px-5 py-4 text-due"><strong className="font-semibold">This class is cancelled.</strong> {day.cancelReason}</p>}
        <Panel><Facts items={[["Teacher", day.teacherName], ["Room", day.roomName ?? "No room yet"], ["Course", day.courseName], ["Taught", register && !register.locked ? null : day.topic]]} /></Panel>
        {register && day.status !== "cancelled" && (
          register.students.length === 0 ? <Panel><Empty title="No students in this batch yet" /></Panel>
          : !register.locked ? <Register key={`${date}${key}`} action={saveRegister} date={date} classKey={key} topic={day.topic} students={register.students} />
          : (
            <Panel title="Attendance" note={register.locked} flush>
              <Table label="Attendance" head={["Student", { label: "Mark", end: true }]}>
                {register.students.map((pupil) => (
                  <Row key={pupil.id}>
                    <Cell className="font-medium">{pupil.name}</Cell>
                    <Cell end side>{pupil.mark ? <Badge tone={MARK_TONES[pupil.mark]}>{MARK_NAMES[pupil.mark]}</Badge> : <span className="text-soft">–</span>}</Cell>
                  </Row>
                ))}
              </Table>
            </Panel>
          )
        )}
      </div>
    </>
  );
}
