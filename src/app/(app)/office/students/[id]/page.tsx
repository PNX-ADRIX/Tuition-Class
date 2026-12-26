import type { Metadata } from "next";
import { openBatches } from "@/features/batches/service";
import { WhatsAppButton } from "@/features/messages/whatsapp";
import { getSettings } from "@/features/settings/service";
import { addParent, consent, editParent, editStudent, enrol, erase, makeMain, move, newPassword, papers, removeParent } from "@/features/students/actions";
import { DetailsFields, RelationField } from "@/features/students/details-fields";
import { JoiningFields } from "@/features/students/joining-fields";
import { LoginForm, PasswordPopup } from "@/features/students/logins";
import { ParentPhoneField } from "@/features/students/parent-phone";
import { StudentHead } from "@/features/students/student-head";
import { getStudent } from "@/features/students/service";
import { formatDate } from "@/lib/dates";
import { DOCUMENT_NAMES, options } from "@/lib/labels";
import { can } from "@/lib/permissions";
import { formatPhone } from "@/lib/phone";
import { idFrom, orNotFound, staffPage } from "@/server/session";
import { LinkButton, PlainLinkButton } from "@/ui/button";
import { CheckField, DateField, SelectField, TextField } from "@/ui/fields";
import { ActionButton, Form, FormError, Submit } from "@/ui/form";
import { Badge, Facts, PageHead, Panel } from "@/ui/page";
import { PhoneLink } from "@/ui/phone-link";
import { Popup } from "@/ui/popup";
import { Cell, Row, RowLink, Table } from "@/ui/table";

export const metadata: Metadata = { title: "Student" };

export default async function StudentPage({ params }: PageProps<"/office/students/[id]">) {
  const { db, actor, today } = await staffPage("students.view");
  const student = await orNotFound(getStudent(db, actor, idFrom((await params).id)));
  const studentId = student.id;
  if (student.erasedOn) {
    return <PageHead title="Removed student" note={`${student.admissionNo}. The family asked for the details to be removed on ${formatDate(student.erasedOn)}. Receipts and attendance stay, without a name.`} back={{ href: "/office/students?view=left", label: "Students" }} />;
  }
  const edits = can(actor, "admissions");
  const [academy, open] = await Promise.all([getSettings(db), edits ? openBatches(db, actor, today) : []]);
  const { contact } = student;
  const places = student.batches.filter((place) => place.leftOn === null);
  const joinable = open.filter((batch) => batch.branchId === student.branchId && (student.leftOn !== null || !places.some((place) => place.courseId === batch.courseId)));

  return (
    <>
      <StudentHead student={student} actor={actor} tab="details">
        {edits && (
          <Popup label="Edit details" title="Edit details">
            <Form action={editStudent} send={{ studentId }} className="grid grid-cols-2 gap-4">
              <FormError className="col-span-2" />
              <DetailsFields student={{ ...student, phone: contact?.phone, address: contact?.address }} minimumAge={null} />
              <Submit className="col-span-2">Save details</Submit>
            </Form>
          </Popup>
        )}
        {can(actor, "fees.adjust") && !student.leftOn && <LinkButton href={`/office/students/${studentId}/leave`} look="plain">Leaving</LinkButton>}
        {can(actor, "setup") && <PlainLinkButton href={`/office/files/record?studentId=${studentId}`} look="plain">Full record</PlainLinkButton>}
        {can(actor, "setup") && student.leftOn && (
          <Popup label="Remove details" title={`Remove ${student.name}'s details?`} look="danger">
            <p className="text-soft">For a family that asks to be forgotten. The name, school, date of birth, contact details, sign-ins, messages and remarks are removed and can&apos;t be brought back. Receipts, attendance and scores stay, without a name.</p>
            <div className="mt-5"><ActionButton action={erase} send={{ studentId }} look="danger">Remove for good</ActionButton></div>
          </Popup>
        )}
      </StudentHead>

      <div className="grid items-start gap-5 xl:grid-cols-2">
        <div className="grid gap-5">
          <Panel title="Student">
            <Facts items={[
              ["School", student.school], ["Date of birth", student.dateOfBirth && formatDate(student.dateOfBirth)], ["Mobile", contact?.phone && <PhoneLink phone={contact.phone} />],
              ["Address", contact?.address], ["Joined on", formatDate(student.joinedOn)], ["Left because", student.leftReason],
            ]} />
          </Panel>
          <Panel title="Batches" flush side={edits && joinable.length > 0 && (
            <Popup label={student.leftOn ? "Join again" : "Add a course"} title={student.leftOn ? `${student.name} joins again` : "Add a course"} size="sm">
              <Form action={enrol} send={{ studentId }} className="grid grid-cols-2 gap-4">
                <FormError className="col-span-2" />
                <JoiningFields batches={joinable} today={today} canDiscount={can(actor, "fees.adjust")} />
                <Submit className="col-span-2">{student.leftOn ? "Join again" : "Add course"}</Submit>
              </Form>
            </Popup>
          )}>
            <Table label="Batches" head={["Batch", "From", { label: "Now", end: true }]}>
              {student.batches.map((place) => {
                const others = open.filter((batch) => batch.courseId === place.courseId && !places.some((item) => item.batchId === batch.id));
                return (
                  <Row key={`${place.batchId}${place.joinedOn}`}>
                    <Cell><RowLink href={`/office/batches/${place.batchId}`}>{place.name}</RowLink><span className="block text-soft">{place.courseName}</span></Cell>
                    <Cell className="whitespace-nowrap text-soft">{formatDate(place.joinedOn)}{place.leftOn && ` to ${formatDate(place.leftOn)}`}</Cell>
                    <Cell end side>
                      {place.leftOn !== null ? <span className="text-soft">Finished</span> : others.length > 0 ? (
                        <div className="relative">
                          <Popup label="Move" title={`Move from ${place.name}`} size="sm">
                            <Form action={move} send={{ studentId, fromBatchId: place.batchId }} className="grid gap-4">
                              <FormError />
                              <SelectField name="toBatchId" label="New batch" empty="Pick a batch" options={others.map((batch) => ({ value: batch.id, label: `${batch.name}, ${batch.branchName}, ${batch.seats - batch.taken} seats left` }))} />
                              <DateField name="onDate" label="From" defaultValue={today} hint="The fee plan stays the same." />
                              <Submit>Move student</Submit>
                            </Form>
                          </Popup>
                        </div>
                      ) : <Badge tone="good">Studying</Badge>}
                    </Cell>
                  </Row>
                );
              })}
            </Table>
          </Panel>
        </div>

        {contact && (
          <div className="grid gap-5">
            <Panel title="Parents" side={edits && (
              <Popup label="Add parent" title="Add another parent" size="sm">
                <LoginForm action={addParent} send={{ studentId }} className="grid grid-cols-2 gap-4">
                  <FormError className="col-span-2" />
                  <ParentFields />
                  <Submit className="col-span-2">Add parent</Submit>
                </LoginForm>
              </Popup>
            )}>
              <ul className="-my-4 divide-y divide-line">
                {contact.guardians.map((person) => (
                  <li key={person.userId} className="py-4">
                    <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1"><span className="font-semibold">{person.name}</span><span className="text-soft">{person.relation}</span>{person.isMain && <Badge tone="pen">Gets the messages</Badge>}</p>
                    {person.phone && <p className="mt-0.5"><PhoneLink phone={person.phone} /></p>}
                    <div className="mt-3 flex flex-wrap gap-2">
                      {person.phone && <WhatsAppButton phone={person.phone} text={`Namaste ${person.name} ji, `} off={academy.isSample} size="sm">WhatsApp</WhatsAppButton>}
                      {edits && person.role === "parent" && (
                        <>
                          <Popup label="Edit" title="Edit parent" size="sm">
                            <Form action={editParent} send={{ studentId, userId: person.userId }} className="grid grid-cols-2 gap-4">
                              <FormError className="col-span-2" />
                              <ParentFields name={person.name} phone={person.phone} relation={person.relation} />
                              <Submit className="col-span-2">Save parent</Submit>
                            </Form>
                          </Popup>
                          <PasswordPopup action={newPassword} send={{ studentId, userId: person.userId }} name={person.name} />
                        </>
                      )}
                      {edits && !person.isMain && (
                        <>
                          <ActionButton action={makeMain} send={{ studentId, userId: person.userId }} look="plain" size="sm">Send messages here</ActionButton>
                          <Popup label="Remove" title={`Remove ${person.name}?`} look="danger" size="sm">
                            <p className="mb-5 text-soft">{person.name} won&apos;t see {student.name} any more. Other children on the same number stay.</p>
                            <ActionButton action={removeParent} send={{ studentId, userId: person.userId }} look="danger">Remove parent</ActionButton>
                          </Popup>
                        </>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </Panel>
            <Panel title="Student's sign-in" side={edits && !student.leftOn && student.userId && <PasswordPopup action={newPassword} send={{ studentId, userId: student.userId }} name={student.name} />}>
              <p className="text-soft">{student.leftOn ? "Switched off, because the student has left." : <>Signs in with <span className="font-medium text-ink">{student.admissionNo}</span>.</>}</p>
            </Panel>
            <Panel title="What the parent agreed to">
              <ul className="-my-3 divide-y divide-line">
                {(["data", "whatsapp"] as const).map((kind) => {
                  const given = contact.consents.find((row) => row.kind === kind && row.withdrawnOn === null);
                  const name = kind === "data" ? "Keeping this record" : "WhatsApp messages";
                  return (
                    <li key={kind} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <div><p className="font-medium">{name}</p><p className="text-sm text-soft">{given ? `Yes, ${given.givenBy} on ${formatDate(given.givenOn)}` : "No"}</p></div>
                      {edits && (given
                        ? (kind === "whatsapp" || student.leftOn) && <ActionButton action={consent} send={{ studentId, kind, given: "", by: "" }} look="plain" size="sm">Take back</ActionButton>
                        : (
                          <Popup label="Record a yes" title={name} size="sm">
                            <Form action={consent} send={{ studentId, kind, given: "yes" }} className="grid gap-4">
                              <FormError />
                              <TextField name="by" label="Who agreed" defaultValue={contact.guardians[0]?.name} />
                              <Submit>Save</Submit>
                            </Form>
                          </Popup>
                        ))}
                    </li>
                  );
                })}
              </ul>
            </Panel>
            <Panel title="Papers" side={edits && (
              <Popup label="Change" title="Papers received" size="sm">
                <Form action={papers} send={{ studentId }} className="grid gap-2">
                  <FormError />
                  {options(DOCUMENT_NAMES).map((paper) => <CheckField key={paper.value} name="kinds" value={paper.value} label={paper.label} defaultChecked={contact.documents.some((row) => row.kind === paper.value)} />)}
                  <Submit className="mt-2">Save papers</Submit>
                </Form>
              </Popup>
            )}>
              <Facts items={options(DOCUMENT_NAMES).map((paper) => {
                const got = contact.documents.find((row) => row.kind === paper.value);
                return [paper.label, got ? `Received on ${formatDate(got.receivedOn)}` : <span key={paper.value} className="text-soft">Not received</span>];
              })} />
            </Panel>
          </div>
        )}
      </div>
    </>
  );
}

function ParentFields({ name, phone, relation }: { name?: string; phone?: string | null; relation?: string }) {
  return (
    <>
      <TextField name="name" label="Name" defaultValue={name} className="col-span-2" />
      <ParentPhoneField name="phone" defaultValue={phone ? formatPhone(phone) : ""} hint={name ? "They sign in with this number." : undefined} />
      <RelationField value={relation} />
    </>
  );
}
