import type { Metadata } from "next";
import { editAcademy } from "@/features/settings/actions";
import { getSettings } from "@/features/settings/service";
import { SetupHead } from "@/features/setup/setup-head";
import { formatPhone } from "@/lib/phone";
import { staffPage } from "@/server/session";
import { CheckField, NumberField, PhoneField, TextArea, TextField } from "@/ui/fields";
import { Form, FormError, Submit } from "@/ui/form";
import { Panel } from "@/ui/page";

export const metadata: Metadata = { title: "Set-up" };

const REMINDERS: [number, string][] = [[-7, "7 days before"], [-3, "3 days before"], [-1, "The day before"], [0, "On the due date"], [3, "3 days late"], [7, "7 days late"], [15, "15 days late"], [30, "30 days late"]];

export default async function AcademyPage() {
  const { db, actor } = await staffPage("setup");
  const academy = await getSettings(db);
  return (
    <>
      <SetupHead actor={actor} tab="academy" />
      <Form action={editAcademy} keep className="grid max-w-3xl gap-5">
        <FormError />
        <Panel title="The academy">
          <div className="grid gap-4 sm:grid-cols-[1fr_11rem]">
            <TextField name="name" label="Name" defaultValue={academy.name} />
            <TextField name="code" label="Short code" defaultValue={academy.code} hint={<>Starts numbers like <span className="whitespace-nowrap">{academy.code}-2026-0001</span></>} />
            <TextField name="headline" label="First line of the website" defaultValue={academy.headline} className="sm:col-span-2" />
            <TextArea name="about" label="About the academy" rows={5} defaultValue={academy.about} hint="Shown on the website. Leave an empty line between paragraphs." className="sm:col-span-2" />
          </div>
        </Panel>
        <Panel title="How families reach you">
          <div className="grid gap-4 sm:grid-cols-2">
            <PhoneField name="phone" label="Office phone" defaultValue={academy.phone} />
            <PhoneField name="whatsapp" label="WhatsApp number" defaultValue={academy.whatsapp && formatPhone(academy.whatsapp)} />
            <TextField name="email" label="Email" type="email" defaultValue={academy.email} />
            <TextField name="officeHours" label="Office hours" placeholder="Monday to Saturday, 10 am to 8 pm" defaultValue={academy.officeHours} />
          </div>
        </Panel>
        <Panel title="Fees">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField name="upiId" label="UPI ID" placeholder="academy@bank" defaultValue={academy.upiId} hint="Parents pay to this. Check it twice." />
            <TextField name="gstin" label="GST number" defaultValue={academy.gstin} hint="Printed on receipts. Leave empty if you have none." />
            <fieldset className="sm:col-span-2">
              <legend className="mb-1.5 text-sm font-medium">Write a reminder for each unpaid instalment</legend>
              <div className="grid grid-cols-2 gap-x-4 sm:grid-cols-4">
                {REMINDERS.map(([day, label]) => <CheckField key={day} name="reminderDays" value={String(day)} label={label} defaultChecked={academy.reminderDays.includes(day)} />)}
              </div>
            </fieldset>
            <NumberField name="refundWithinDays" label="Days to pay a refund" defaultValue={academy.refundWithinDays} hint="The central guidelines say 10." />
            <TextArea name="feePolicy" label="Fee and refund policy" rows={6} defaultValue={academy.feePolicy} hint="Shown on the website and at admission." className="sm:col-span-2" />
          </div>
        </Panel>
        <Panel title="Admissions">
          <NumberField name="minimumAge" label="Lowest age for a student" defaultValue={academy.minimumAge ?? ""} hint="Some states set one for coaching centres. Leave it empty for no check." className="max-w-xs" />
        </Panel>
        <Submit className="justify-self-start max-sm:w-full">Save</Submit>
      </Form>
    </>
  );
}
