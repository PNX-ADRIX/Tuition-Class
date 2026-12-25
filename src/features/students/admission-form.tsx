"use client";

import { useState } from "react";
import { DOCUMENT_NAMES, options } from "@/lib/labels";
import { CheckField, PhoneField, TextField } from "@/ui/fields";
import { Form, FormError, Submit } from "@/ui/form";
import { Empty, Panel } from "@/ui/page";
import { admit } from "./actions";
import { DetailsFields, RelationField } from "./details-fields";
import { JoiningFields, type BatchChoice } from "./joining-fields";
import { NewLogins, type Academy, type Admitted } from "./logins";

type Enquiry = { id: number; studentName: string; parentName: string; phone: string; classLevel: string; courseId: number | null; joined: boolean };
type Props = { enquiry: Enquiry | null; batches: BatchChoice[]; today: string; canDiscount: boolean; minimumAge: number | null; academy: Academy };

export function AdmissionForm(props: Props) {
  const [made, setMade] = useState<Admitted | null>(null);
  const [another, setAnother] = useState(false);
  // Only what was true when the page opened. Saving marks the enquiry as joined, and the form has to stay to show the passwords.
  const [joinedBefore] = useState(props.enquiry?.joined ?? false);
  const enquiry = another ? null : props.enquiry;
  if (made) return <NewLogins made={made} academy={props.academy} onAgain={() => { setMade(null); setAnother(true); }} />;
  if (enquiry && joinedBefore) return <Panel><Empty title="This enquiry has already joined" /></Panel>;

  const fitting = enquiry?.courseId ? props.batches.filter((batch) => batch.courseId === enquiry.courseId && batch.taken < batch.seats) : [];
  return (
    <Form action={admit} send={{ enquiryId: enquiry?.id ?? null }} onDone={(state) => { setMade(state.data as Admitted); window.scrollTo(0, 0); }} className="grid items-start gap-5 xl:grid-cols-2">
      <div className="grid gap-5">
        <Panel title="Student"><div className="grid grid-cols-2 gap-4"><DetailsFields student={enquiry ? { name: enquiry.studentName, classLevel: enquiry.classLevel } : undefined} minimumAge={props.minimumAge} /></div></Panel>
        <Panel title="Parent" note="They sign in with this mobile number.">
          <div className="grid grid-cols-2 gap-4">
            <TextField name="parentName" label="Parent's name" defaultValue={enquiry?.parentName} className="col-span-2" />
            <PhoneField name="parentPhone" label="Mobile number" defaultValue={enquiry?.phone} />
            <RelationField />
          </div>
        </Panel>
      </div>
      <div className="grid gap-5">
        <Panel title="Batch and fee"><div className="grid grid-cols-2 gap-4"><JoiningFields batches={props.batches} today={props.today} canDiscount={props.canDiscount} first={fitting.length === 1 ? fitting[0].id : undefined} /></div></Panel>
        <Panel title="Papers received">
          <div className="grid gap-1 sm:grid-cols-2">{options(DOCUMENT_NAMES).map((paper) => <CheckField key={paper.value} name="documents" value={paper.value} label={paper.label} />)}</div>
        </Panel>
        <Panel title="The parent agrees to">
          <div className="grid gap-2">
            <CheckField name="dataConsent" label={`${props.academy.name} keeping this record of the student`} hint="Needed for every admission. The parent can ask for a copy or for it to be removed." />
            <CheckField name="whatsappConsent" label="WhatsApp messages about absence and fees" hint="Only if they want them." />
          </div>
        </Panel>
        <FormError />
        <Submit className="justify-self-start max-sm:w-full">Admit student</Submit>
      </div>
    </Form>
  );
}
