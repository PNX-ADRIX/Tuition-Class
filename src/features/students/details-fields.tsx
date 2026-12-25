import { DateField, PhoneField, SelectField, TextArea, TextField } from "@/ui/fields";

type Details = { name: string; classLevel: string; school: string; dateOfBirth: string | null; phone: string | null; address: string };

/** The student's own details, for admission and for corrections. */
export function DetailsFields({ student, minimumAge }: { student?: Partial<Details>; minimumAge: number | null }) {
  return (
    <>
      <TextField name="name" label="Student's name" defaultValue={student?.name} className="col-span-2" />
      <TextField name="classLevel" label="Class" placeholder="Class 10" defaultValue={student?.classLevel} />
      <DateField name="dateOfBirth" label="Date of birth" defaultValue={student?.dateOfBirth ?? ""} hint={minimumAge ? `Students must be at least ${minimumAge}.` : undefined} />
      <TextField name="school" label="School" defaultValue={student?.school} className="col-span-2 sm:col-span-1" />
      <PhoneField name="phone" label="Student's own mobile" placeholder="If they have one" defaultValue={student?.phone ?? ""} className="col-span-2 sm:col-span-1" />
      <TextArea name="address" label="Address" rows={2} defaultValue={student?.address} className="col-span-2" />
    </>
  );
}

const RELATIONS = ["Mother", "Father", "Guardian"];

export function RelationField({ value }: { value?: string }) {
  const list = value && !RELATIONS.includes(value) ? [...RELATIONS, value] : RELATIONS;
  return <SelectField name="relation" label="Relation" defaultValue={value ?? "Mother"} options={list.map((name) => ({ value: name, label: name }))} />;
}
