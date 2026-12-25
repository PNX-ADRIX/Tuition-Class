"use client";

import { useState } from "react";
import type { EnquiryStatus } from "@/db/schema";
import { ChoiceField, DateField, TextArea, TextField } from "@/ui/fields";
import { Form, FormError, Submit } from "@/ui/form";
import { saveCall } from "./actions";

const STANDS = [{ value: "contacted", label: "Still deciding" }, { value: "demo", label: "Coming to a demo class" }, { value: "lost", label: "Not joining" }];

/** What was said, where it stands, and when to call again. */
export function CallForm({ enquiry, soon }: { enquiry: { id: number; status: EnquiryStatus; demoOn: string | null; lostReason: string }; soon: string }) {
  const [stands, setStands] = useState<string>(enquiry.status === "new" ? "contacted" : enquiry.status);
  return (
    <Form action={saveCall} send={{ id: enquiry.id }} className="grid gap-4 sm:grid-cols-2">
      <FormError className="sm:col-span-2" />
      <TextArea name="note" label="What was said" rows={3} className="sm:col-span-2" />
      <ChoiceField name="status" label="Where it stands" options={STANDS} defaultValue={stands} onChange={setStands} className="sm:col-span-2" />
      {stands === "demo" && <DateField name="demoOn" label="Demo class on" defaultValue={enquiry.demoOn ?? ""} />}
      {stands === "lost"
        ? <TextField name="lostReason" label="Why not" placeholder="Chose another academy" defaultValue={enquiry.lostReason} className="sm:col-span-2" />
        : <DateField name="nextCallOn" label="Call again on" defaultValue={soon} />}
      <Submit className="sm:col-span-2 sm:justify-self-start">Save call</Submit>
    </Form>
  );
}
