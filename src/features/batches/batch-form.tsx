import { DateField, NumberField, SelectField, TextField } from "@/ui/fields";
import { Form, FormError, Submit } from "@/ui/form";
import { Popup } from "@/ui/popup";
import { editBatch } from "./actions";

type Props = {
  batch?: { id: number; name: string; courseId: number; branchId: number; seats: number; startsOn: string; endsOn: string };
  courses: { id: number; name: string; active: boolean }[]; branches: { id: number; name: string; active: boolean }[];
};

export function BatchPopup({ batch, courses, branches }: Props) {
  const places = branches.filter((branch) => branch.active || branch.id === batch?.branchId);
  const only = places.length === 1 ? places[0] : null;
  return (
    <Popup label={batch ? "Edit batch" : "New batch"} title={batch ? "Edit batch" : "New batch"} look={batch ? "plain" : "main"}>
      <Form action={editBatch} send={{ id: batch?.id ?? null, ...(only && { branchId: only.id }) }} className="grid grid-cols-2 gap-4">
        <FormError className="col-span-2" />
        <TextField name="name" label="Name" placeholder="Class 10 Evening" defaultValue={batch?.name} className="col-span-2" />
        <SelectField name="courseId" label="Course" empty="Pick a course" defaultValue={batch?.courseId} className="col-span-2" options={courses.filter((course) => course.active || course.id === batch?.courseId).map((course) => ({ value: course.id, label: course.name }))} />
        {!only && <SelectField name="branchId" label="Branch" empty="Pick a branch" defaultValue={batch?.branchId} className="col-span-2" options={places.map((branch) => ({ value: branch.id, label: branch.name }))} />}
        <DateField name="startsOn" label="Starts on" defaultValue={batch?.startsOn} />
        <DateField name="endsOn" label="Ends on" defaultValue={batch?.endsOn} />
        <NumberField name="seats" label="Seats" defaultValue={batch?.seats ?? 30} className="col-span-2" />
        <Submit className="col-span-2">Save batch</Submit>
      </Form>
    </Popup>
  );
}
