import { DateField, NumberField, SelectField, TextField } from "@/ui/fields";
import { Form, FormError, Submit } from "@/ui/form";
import { Popup } from "@/ui/popup";
import { addExam } from "./actions";

export function ExamPopup({ batches, subjects, today }: { batches: { id: number; name: string }[]; subjects: { id: number; name: string }[]; today: string }) {
  const only = batches.length === 1 ? batches[0] : null;
  return (
    <Popup label="Add test" title="Add a test" look={only ? "plain" : "main"}>
      <Form action={addExam} send={only ? { batchId: only.id } : undefined} className="grid grid-cols-2 gap-4">
        <FormError className="col-span-2" />
        <TextField name="name" label="Name" placeholder="Unit test 4" className="col-span-2" />
        {!only && <SelectField name="batchId" label="Batch" empty="Pick a batch" className="col-span-2" options={batches.map((batch) => ({ value: batch.id, label: batch.name }))} />}
        <SelectField name="subjectId" label="Subject" empty="Pick a subject" className="col-span-2" options={subjects.map((subject) => ({ value: subject.id, label: subject.name }))} />
        <DateField name="heldOn" label="Date" defaultValue={today} />
        <NumberField name="maxMarks" label="Full marks" placeholder="50" />
        <Submit className="col-span-2">Add test</Submit>
      </Form>
    </Popup>
  );
}
