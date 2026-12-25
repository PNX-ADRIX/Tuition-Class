import type { Metadata } from "next";
import { assign } from "@/features/enquiries/actions";
import { CallForm } from "@/features/enquiries/call-form";
import { getEnquiry } from "@/features/enquiries/service";
import { enquiryText } from "@/features/messages/texts";
import { WhatsAppButton } from "@/features/messages/whatsapp";
import { getSettings } from "@/features/settings/service";
import { listCounsellors } from "@/features/setup/service";
import { addDays, formatDate, formatDayShort } from "@/lib/dates";
import { SOURCE_NAMES, STATUS } from "@/lib/labels";
import { can } from "@/lib/permissions";
import { idFrom, one, orNotFound, staffPage } from "@/server/session";
import { LinkButton, PlainLinkButton } from "@/ui/button";
import { SelectField } from "@/ui/fields";
import { Form, FormError, Submit } from "@/ui/form";
import { Badge, Empty, Facts, PageHead, Panel } from "@/ui/page";
import { PhoneLink } from "@/ui/phone-link";
import { Popup } from "@/ui/popup";

export const metadata: Metadata = { title: "Enquiry" };

const written = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export default async function EnquiryPage({ params, searchParams }: PageProps<"/office/enquiries/[id]">) {
  const { db, actor, today } = await staffPage("enquiries");
  const enquiry = await orNotFound(getEnquiry(db, actor, idFrom((await params).id)));
  const [academy, people] = await Promise.all([getSettings(db), listCounsellors(db, actor, enquiry.branchId)]);
  const joined = enquiry.status === "joined";
  const about = enquiry.courseName ?? enquiry.classLevel;

  return (
    <>
      <PageHead title={<span className="flex flex-wrap items-center gap-3">{enquiry.studentName}<Badge tone={STATUS[enquiry.status].tone}>{STATUS[enquiry.status].label}</Badge></span>} note={[enquiry.classLevel, enquiry.courseName].filter(Boolean).join(", ")} back={{ href: "/office/enquiries", label: "Enquiries" }}>
        <PlainLinkButton href={`tel:+91${enquiry.phone}`} look="plain">Call</PlainLinkButton>
        <WhatsAppButton phone={enquiry.phone} text={enquiryText(academy, actor.name, { parent: enquiry.parentName, student: enquiry.studentName, about })} off={academy.isSample}>WhatsApp</WhatsAppButton>
        {joined && enquiry.studentId ? <LinkButton href={`/office/students/${enquiry.studentId}`}>Open student</LinkButton>
          : can(actor, "admissions") && <LinkButton href={`/office/students/new?enquiry=${enquiry.id}`}>Admit</LinkButton>}
      </PageHead>
      {one((await searchParams).again) && <p className="mb-5 rounded-panel bg-due-wash px-5 py-4 text-due">This family had already asked, so today&apos;s visit was added to their enquiry.</p>}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="grid gap-5">
          {!joined && <Panel title="After the call"><CallForm enquiry={enquiry} soon={addDays(today, 3)} /></Panel>}
          <Panel title="What happened so far" flush>
            {enquiry.notes.length === 0 ? <Empty title="No calls yet" /> : (
              <ol className="divide-y divide-line">
                {enquiry.notes.map((note) => (
                  <li key={note.id} className="px-4 py-3.5 sm:px-5">
                    <p className="whitespace-pre-line">{note.body}</p>
                    <p className="mt-1 text-sm text-soft">{note.author ?? "From the website"}, {written.format(note.at)}</p>
                  </li>
                ))}
              </ol>
            )}
          </Panel>
        </div>
        <Panel title="Details" side={!joined && (
          <Popup label="Give to someone" title="Who follows this up?" size="sm">
            <Form action={assign} send={{ id: enquiry.id }} className="grid gap-4">
              <FormError />
              <SelectField name="assignedTo" label="Person" empty="Nobody yet" defaultValue={enquiry.assignedTo ?? ""} options={people.map((person) => ({ value: person.id, label: person.name }))} />
              <Submit>Save</Submit>
            </Form>
          </Popup>
        )}>
          <Facts items={[
            ["Parent", enquiry.parentName], ["Mobile", <PhoneLink key="phone" phone={enquiry.phone} />], ["Asked on", formatDate(enquiry.createdOn)],
            ["Found us by", SOURCE_NAMES[enquiry.source]], ["Referred by", enquiry.referredBy], ["Asked about", enquiry.message],
            ["Demo class", enquiry.demoOn && formatDayShort(enquiry.demoOn)], ["Next call", enquiry.nextCallOn && formatDayShort(enquiry.nextCallOn)],
            ["Not joining", enquiry.lostReason], ["Followed up by", enquiry.assignedName ?? "Nobody yet"],
          ]} />
        </Panel>
      </div>
    </>
  );
}
