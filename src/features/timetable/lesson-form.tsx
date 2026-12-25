import type { Choices } from "@/features/setup/service";
import { WEEKDAYS } from "@/lib/dates";
import { DateField, SelectField, TimeField } from "@/ui/fields";
import { Form, FormError, Submit } from "@/ui/form";
import { Popup } from "@/ui/popup";
import { addExtra, addWeekly } from "./actions";

type BatchChoice = { id: number; name: string; branchId: number; branchName: string };

/** Adds a class every week, or once on one date. Clashes with a room, teacher or batch are refused with the reason. */
export function LessonPopup({ kind, batches, choices, today }: { kind: "weekly" | "extra"; batches: BatchChoice[]; choices: Choices; today: string }) {
  const only = batches.length === 1 ? batches[0] : null;
  const places = new Set(choices.rooms.map((room) => room.branchId));
  const rooms = choices.rooms.filter((room) => !only || room.branchId === only.branchId);
  const teachers = choices.teachers.filter((teacher) => !only || teacher.branchId === null || teacher.branchId === only.branchId);
  return (
    <Popup label={kind === "weekly" ? "Add weekly class" : "Add extra class"} title={kind === "weekly" ? "Add a weekly class" : "Add an extra class"} look={kind === "weekly" ? "main" : "plain"}>
      <Form action={kind === "weekly" ? addWeekly : addExtra} send={only ? { batchId: only.id } : undefined} className="grid grid-cols-2 gap-4">
        <FormError className="col-span-2" />
        <FormError name="clash" className="col-span-2" />
        {!only && <SelectField name="batchId" label="Batch" empty="Pick a batch" className="col-span-2" options={batches.map((batch) => ({ value: batch.id, label: batch.name }))} />}
        {kind === "weekly"
          ? <SelectField name="weekday" label="Every" empty="Pick a day" className="col-span-2" options={WEEKDAYS.map((name, i) => ({ value: i + 1, label: name }))} />
          : <DateField name="date" label="On" className="col-span-2" defaultValue={today} />}
        <TimeField name="startTime" label="Starts" />
        <TimeField name="endTime" label="Ends" />
        <SelectField name="subjectId" label="Subject" empty="Pick a subject" options={choices.subjects.map((subject) => ({ value: subject.id, label: subject.name }))} />
        <SelectField name="teacherId" label="Teacher" empty="Pick a teacher" options={teachers.map((teacher) => ({ value: teacher.id, label: teacher.name }))} />
        <SelectField name="roomId" label="Room" empty="No room yet" className="col-span-2" options={rooms.map((room) => ({ value: room.id, label: only || places.size < 2 ? room.name : `${room.name}, ${room.branchName}` }))} />
        <Submit className="col-span-2">{kind === "weekly" ? "Add to timetable" : "Add class"}</Submit>
      </Form>
    </Popup>
  );
}
