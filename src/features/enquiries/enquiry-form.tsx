import type { Option } from "@/ui/fields";
import { PhoneField, SelectField, TextArea, TextField } from "@/ui/fields";
import { Form, FormError, Submit } from "@/ui/form";
import { Popup } from "@/ui/popup";
import { options, SOURCE_NAMES } from "@/lib/labels";
import { addEnquiry } from "./actions";

/** Families who ask on the website write their own. */
const SOURCES = options(SOURCE_NAMES).filter((source) => source.value !== "website");

export function EnquiryPopup({ branches, courses }: { branches: Option[]; courses: { id: number; name: string; classLevel: string }[] }) {
  const only = branches.length === 1 ? branches[0] : null;
  return (
    <Popup label="New enquiry" title="New enquiry" look="main">
      <Form action={addEnquiry} send={only ? { branchId: only.value } : undefined} className="grid grid-cols-2 gap-4">
        <FormError className="col-span-2" />
        <TextField name="studentName" label="Student's name" className="col-span-2" />
        <TextField name="parentName" label="Parent's name" />
        <PhoneField name="phone" label="Mobile number" />
        <TextField name="classLevel" label="Class" placeholder="Class 10" list="class-levels" />
        <datalist id="class-levels">{[...new Set(courses.map((course) => course.classLevel))].map((level) => <option key={level} value={level} />)}</datalist>
        <SelectField name="courseId" label="Course" empty="Not sure yet" options={courses.map((course) => ({ value: course.id, label: course.name }))} />
        {!only && <SelectField name="branchId" label="Branch" empty="Pick a branch" className="col-span-2" options={branches} />}
        <SelectField name="source" label="How they found you" defaultValue="walk-in" options={SOURCES} />
        <TextField name="referredBy" label="Referred by" placeholder="If someone sent them" />
        <TextArea name="message" label="What they asked" rows={2} className="col-span-2" />
        <Submit className="col-span-2">Save enquiry</Submit>
      </Form>
    </Popup>
  );
}
