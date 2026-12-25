import type { Metadata } from "next";
import Link from "next/link";
import { editProfile } from "@/features/setup/actions";
import { listStaff } from "@/features/setup/service";
import { SetupHead } from "@/features/setup/setup-head";
import { dropResult, editResult } from "@/features/website/actions";
import { listResults } from "@/features/website/service";
import { formatDate } from "@/lib/dates";
import { staffPage } from "@/server/session";
import { PlainLinkButton } from "@/ui/button";
import { CheckField, DateField, TextArea, TextField } from "@/ui/fields";
import { ActionButton, Form, FormError, Submit } from "@/ui/form";
import { Badge, Empty, Panel } from "@/ui/page";
import { Popup } from "@/ui/popup";
import { Cell, Row, Table } from "@/ui/table";

export const metadata: Metadata = { title: "Website" };

const TEACHES = ["teacher", "manager", "owner"];

export default async function WebsitePage() {
  const { db, actor } = await staffPage("setup");
  const [staff, results] = await Promise.all([listStaff(db, actor), listResults(db, actor)]);
  const teachers = staff.filter((person) => person.active && TEACHES.includes(person.role)).sort((a, b) => TEACHES.indexOf(a.role) - TEACHES.indexOf(b.role));
  const link = "underline decoration-line-strong underline-offset-3 hover:text-ink";
  return (
    <>
      <SetupHead actor={actor} tab="website"><PlainLinkButton href="/" target="_blank" look="plain">Open the website</PlainLinkButton></SetupHead>
      <p className="mb-5 max-w-prose text-soft">
        The website changes as soon as you save. Its first line, contact details and fee policy are under <Link href="/office/setup" className={link}>Academy</Link>, and its courses under <Link href="/office/courses" className={link}>Courses and fees</Link>.
      </p>
      <div className="grid gap-5">
        <Panel title="Teachers" note="Only the people you tick are shown, and never their phone numbers." flush>
          <Table label="Teachers" head={["Name", "Teaches", "On the website", { label: "Change", end: true }]}>
            {teachers.map((person) => (
              <Row key={person.id}>
                <Cell><span className="font-semibold">{person.name}</span>{person.qualification && <span className="block text-soft">{person.qualification}</span>}</Cell>
                <Cell>{person.teaches}</Cell>
                <Cell>{person.onWebsite ? <Badge tone="good">Shown</Badge> : <Badge>Not shown</Badge>}</Cell>
                <Cell end side>
                  <Popup label="Edit" title={`${person.name} on the website`} size="sm">
                    <Form action={editProfile} send={{ id: person.id }} className="grid gap-4">
                      <FormError />
                      <TextField name="qualification" label="Qualification" placeholder="M.Sc. Physics" defaultValue={person.qualification ?? ""} />
                      <TextField name="teaches" label="Teaches" placeholder="Physics, Class 11 and 12" defaultValue={person.teaches ?? ""} />
                      <TextArea name="about" label="A line or two about them" rows={3} defaultValue={person.about ?? ""} />
                      <CheckField name="onWebsite" label="Show on the website" defaultChecked={person.onWebsite ?? false} />
                      <Submit>Save</Submit>
                    </Form>
                  </Popup>
                </Cell>
              </Row>
            ))}
          </Table>
        </Panel>
        <Panel title="Results" note="Real students only, and only after they agreed in writing once the result was out." side={<ResultPopup />} flush>
          {results.length === 0 ? <Empty title="No results yet">The website leaves this part out until you add one.</Empty> : (
            <Table label="Results" head={["Student", "Exam", "Result", "On the website", { label: "Change", end: true }]}>
              {results.map((result) => (
                <Row key={result.id}>
                  <Cell className="font-semibold">{result.studentName}</Cell>
                  <Cell>{result.exam}<span className="block text-soft">{formatDate(result.resultOn)}</span></Cell>
                  <Cell className="tabular-nums">{result.score}</Cell>
                  <Cell>{result.onWebsite ? <Badge tone="good">Shown</Badge> : <Badge>Not shown</Badge>}</Cell>
                  <Cell end side><ResultPopup result={result} /></Cell>
                </Row>
              ))}
            </Table>
          )}
        </Panel>
      </div>
    </>
  );
}

function ResultPopup({ result }: { result?: Awaited<ReturnType<typeof listResults>>[number] }) {
  return (
    <Popup label={result ? "Edit" : "Add a result"} title={result ? "Edit result" : "Add a result"} size="sm">
      <Form action={editResult} send={{ id: result?.id ?? null }} className="grid grid-cols-2 gap-4">
        <FormError className="col-span-2" />
        <TextField name="studentName" label="Student's name" defaultValue={result?.studentName} className="col-span-2" />
        <TextField name="exam" label="Exam" placeholder="Class 10 board exam" defaultValue={result?.exam} />
        <TextField name="score" label="Score or rank" placeholder="94.2%" defaultValue={result?.score} />
        <DateField name="resultOn" label="Result came out on" defaultValue={result?.resultOn} />
        <DateField name="consentOn" label="Student agreed on" defaultValue={result?.consentOn ?? ""} />
        <CheckField name="onWebsite" label="Show on the website" defaultChecked={result?.onWebsite} className="col-span-2" />
        <Submit className="col-span-2">Save result</Submit>
      </Form>
      {result && <div className="mt-5 border-t border-line pt-4"><ActionButton action={dropResult} send={{ id: result.id }} look="danger" size="sm">Remove this result</ActionButton></div>}
    </Popup>
  );
}
