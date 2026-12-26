import type { Metadata } from "next";
import type { ReactNode } from "react";
import { DownloadSimple } from "@phosphor-icons/react/ssr";
import { listBatches } from "@/features/batches/service";
import { can } from "@/lib/permissions";
import { staffPage } from "@/server/session";
import { buttonClass, PlainLinkButton } from "@/ui/button";
import { DateField, SelectField, TextField } from "@/ui/fields";
import { PageHead } from "@/ui/page";

export const metadata: Metadata = { title: "Excel files" };

export default async function ReportsPage() {
  const { db, actor, today } = await staffPage("students.contact");
  const batches = can(actor, "attendance.mark") ? await listBatches(db, actor, { view: "running" }, today) : [];
  const money = can(actor, "fees.view");
  const get = <><DownloadSimple size={18} weight="bold" aria-hidden />Download</>;
  return (
    <>
      <PageHead title="Excel files" note="Everything opens in Excel or Google Sheets. The files hold names and phone numbers, so share them with care." />
      <div className="divide-y divide-line rounded-panel border border-line bg-sheet">
        <File title="Students" note="Everyone studying now, with parents, batches and balance.">
          <PlainLinkButton href="/office/files/students" look="plain">{get}</PlainLinkButton>
        </File>
        <File title="Students who left" note="With the date they left.">
          <PlainLinkButton href="/office/files/students?view=left" look="plain">{get}</PlainLinkButton>
        </File>
        {money && (
          <File title="Fees due" note="Every open balance, how much is late and since when.">
            <PlainLinkButton href="/office/files/dues" look="plain">{get}</PlainLinkButton>
          </File>
        )}
        {money && (
          <File title="Fees collected" note="Every receipt between two dates, cancelled ones too.">
            <form action="/office/files/collection" className="grid grid-cols-2 items-end gap-3 sm:flex">
              <DateField name="from" label="From" defaultValue={`${today.slice(0, 7)}-01`} required />
              <DateField name="to" label="To" defaultValue={today} required />
              <button className={buttonClass("plain", "md", "max-sm:col-span-2 sm:h-11")}>{get}</button>
            </form>
          </File>
        )}
        {batches.length > 0 && (
          <File title="Attendance" note="One batch for one month, a column for each class.">
            <form action="/office/files/attendance" className="grid items-end gap-3 sm:flex">
              <SelectField name="batchId" label="Batch" options={batches.map((batch) => ({ value: batch.id, label: batch.name }))} />
              <TextField name="month" label="Month" type="month" defaultValue={today.slice(0, 7)} required />
              <button className={buttonClass("plain", "md", "sm:h-11")}>{get}</button>
            </form>
          </File>
        )}
        {can(actor, "setup") && (
          <File title="Everything" note="One file with every student, receipt, mark and class. Keep a copy each month: it's yours, whatever happens to this website.">
            <PlainLinkButton href="/office/files/everything" look="plain">{get}</PlainLinkButton>
          </File>
        )}
      </div>
    </>
  );
}

function File({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <section className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4 px-4 py-5 sm:px-5">
      <div className="max-w-md"><h2 className="font-semibold">{title}</h2><p className="mt-0.5 text-soft">{note}</p></div>
      <div className="max-sm:w-full">{children}</div>
    </section>
  );
}
