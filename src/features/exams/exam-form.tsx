import { DateField, NumberField, SelectField, TextField } from "@/ui/fields";
import { Form, FormError, Submit } from "@/ui/form";
import { Popup } from "@/ui/popup";
import { addExam, editExam } from "./actions";

type Props = {
  /** A test that already exists keeps its batch, because its marks belong to those students. */
  exam?: { id: number; name: string; subjectId: number; heldOn: string; maxMarks: number };
  batches?: { id: number; name: string }[]; subjects: { id: number; name: string }[]; today: string;
};

export function ExamPopup({ exam, batches = [], subjects, today }: Props) {
  const only = batches.length === 1 ? batches[0] : null;
  return (
    <Popup label={exam ? "Edit test" : "Add test"} title={exam ? "Edit test" : "Add a test"} look={exam || only ? "plain" : "main"}>
      <Form action={exam ? editExam : addExam} send={exam ? { examId: exam.id } : only ? { batchId: only.id } : undefined} className="grid grid-cols-2 gap-4">
        <FormError className="col-span-2" />
        <TextField name="name" label="Name" placeholder="Unit test 4" defaultValue={exam?.name} className="col-span-2" />
        {!exam && !only && <SelectField name="batchId" label="Batch" empty="Pick a batch" className="col-span-2" options={batches.map((batch) => ({ value: batch.id, label: batch.name }))} />}
        <SelectField name="subjectId" label="Subject" empty="Pick a subject" defaultValue={exam?.subjectId} className="col-span-2" options={subjects.map((subject) => ({ value: subject.id, label: subject.name }))} />
        <DateField name="heldOn" label="Date" defaultValue={exam?.heldOn ?? today} />
        <NumberField name="maxMarks" label="Full marks" placeholder="50" defaultValue={exam?.maxMarks} />
        <Submit className="col-span-2">{exam ? "Save test" : "Add test"}</Submit>
      </Form>
    </Popup>
  );
}
