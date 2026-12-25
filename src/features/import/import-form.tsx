"use client";

import { DownloadSimple, Printer } from "@phosphor-icons/react";
import { useRef, useState, type Ref } from "react";
import { count } from "@/lib/labels";
import { formatPhone } from "@/lib/phone";
import { Button, LinkButton, PlainLinkButton } from "@/ui/button";
import { CheckField } from "@/ui/fields";
import { Form, FormError, Submit, useForm } from "@/ui/form";
import { Badge, Panel } from "@/ui/page";
import { Cell, Row, Table } from "@/ui/table";
import { bringIn, type ImportAnswer } from "./actions";

type CheckedSheet = Extract<ImportAnswer, { kind: "checked" }>;
type Logins = Extract<ImportAnswer, { kind: "saved" }>["logins"];

export function ImportForm({ academy }: { academy: string }) {
  const [sheet, setSheet] = useState<CheckedSheet | null>(null);
  const [logins, setLogins] = useState<Logins | null>(null);
  const file = useRef<HTMLInputElement>(null);
  if (logins) return <NewLogins logins={logins} />;
  const show = (answer: ImportAnswer) => {
    if (answer.kind === "saved") {
      setLogins(answer.logins);
      window.scrollTo(0, 0);
      return;
    }
    setSheet(answer);
    // The corrected file has to be picked again: browsers won't send one that changed since it was picked.
    if (!answer.ready && file.current) file.current.value = "";
  };
  return (
    <Form action={bringIn} keep onDone={(state) => show(state.data as ImportAnswer)} className="grid gap-5">
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Panel title="1. Fill in the sheet">
          <p className="mb-4 text-soft">One row for each student. The second page of the file says what goes in each column, and the third lists your batches.</p>
          <PlainLinkButton href="/office/files/template" look="plain"><DownloadSimple size={18} weight="bold" aria-hidden />Download the empty sheet</PlainLinkButton>
        </Panel>
        <Panel title="2. Check it">
          <PickFile ref={file} onPick={() => setSheet(null)} />
        </Panel>
      </div>
      <FormError />
      {sheet && <Checked sheet={sheet} academy={academy} />}
    </Form>
  );
}

/** Picking a file clears the old result, so nobody saves a sheet they haven't seen checked. */
function PickFile({ ref, onPick }: { ref: Ref<HTMLInputElement>; onPick: () => void }) {
  const { state } = useForm();
  const problem = state.errors?.file;
  return (
    <div className="grid gap-4">
      <div>
        <label htmlFor="sheet" className="mb-1.5 block text-sm font-medium">Your Excel file</label>
        <input
          ref={ref} id="sheet" type="file" name="file" accept=".xlsx" onChange={onPick} aria-invalid={problem ? true : undefined} aria-describedby={problem ? "sheet-problem" : undefined}
          className="block w-full cursor-pointer rounded-control border border-line-strong bg-sheet text-[15px] file:mr-3 file:h-11 file:cursor-pointer file:border-0 file:border-r file:border-line-strong file:bg-paper file:px-4 file:font-semibold aria-invalid:border-bad"
        />
        {problem && <p id="sheet-problem" className="mt-1.5 text-sm font-medium text-bad">{problem}</p>}
      </div>
      <Submit name="step" value="check" look="plain" className="justify-self-start">Check the sheet</Submit>
    </div>
  );
}

/** Nothing is saved until every row is right and the parents' agreement is confirmed. */
function Checked({ sheet, academy }: { sheet: CheckedSheet; academy: string }) {
  const { rows, ready } = sheet;
  const wrong = rows.filter((row) => row.problems.length);
  return (
    <>
      <Panel title={ready ? `3. Every row is right (${rows.length})` : `${count(wrong.length, "row")} to fix`} note={ready ? undefined : "Put this right in Excel, save the file, pick it again and check once more. Nothing is saved yet."} flush>
        <Table label="Students in the sheet" head={["Row", "Student", "Parent", { label: "Result", end: true }]}>
          {[...wrong, ...rows.filter((row) => !row.problems.length)].map((row) => (
            <Row key={row.line}>
              <Cell className="text-soft tabular-nums" phone="hide">{row.line}</Cell>
              <Cell><span className="font-medium">{row.name || `Row ${row.line}`}</span><span className="block text-soft">{row.batchName}</span></Cell>
              <Cell>{row.parentName}{row.parentPhone && <span className="block text-soft tabular-nums">{formatPhone(row.parentPhone)}</span>}</Cell>
              <Cell className="md:text-right">{row.problems.length ? <span className="font-medium text-bad">{row.problems.join(" ")}</span> : <Badge tone="good">Right</Badge>}</Cell>
            </Row>
          ))}
        </Table>
      </Panel>
      {ready && (
        <Panel>
          <CheckField name="agreed" label={`Every parent in this list agreed to ${academy} keeping their child's record`} />
          <Submit name="step" value="save" className="mt-4 max-sm:w-full">Add {count(rows.length, "student")}</Submit>
        </Panel>
      )}
    </>
  );
}

function NewLogins({ logins }: { logins: Logins }) {
  const columns = [
    ["Student", (row) => row.name], ["Admission no", (row) => row.admissionNo], ["Student password", (row) => row.studentPassword],
    ["Parent", (row) => row.parentName], ["Parent mobile", (row) => row.parentLogin], ["Parent password", (row) => row.parentPassword ?? "Already has one"],
  ] satisfies [string, (row: Logins[number]) => string][];
  const save = async () => {
    // Text cells, so Excel can't turn a password like 12e45678 into a number.
    const { default: writeExcelFile } = await import("write-excel-file/browser");
    await writeExcelFile([columns.map(([header]) => ({ value: header, fontWeight: "bold" as const })), ...logins.map((row) => columns.map(([, value]) => ({ value: value(row), type: String, format: "@" })))], {
      columns: columns.map(() => ({ width: 22 })),
    }).toFile("sign-ins.xlsx");
  };
  return (
    <Panel
      title={`${count(logins.length, "student")} added`} note="Download or print this list before you leave the page. The passwords aren't shown again." flush
      side={<span className="no-print flex flex-wrap gap-2"><Button onClick={save}><DownloadSimple size={18} weight="bold" aria-hidden />Download sign-ins</Button><Button look="plain" onClick={() => window.print()}><Printer size={18} weight="bold" aria-hidden />Print</Button><LinkButton href="/office/students" look="plain">See students</LinkButton></span>}
    >
      <Table label="New sign-ins" head={["Student", "Password", "Parent", { label: "Password", end: true }]}>
        {logins.map((row) => (
          <Row key={row.admissionNo}>
            <Cell><span className="font-medium">{row.name}</span><span className="block text-soft">{row.admissionNo}</span></Cell>
            <Cell label="Student password" className="font-mono font-semibold select-all">{row.studentPassword}</Cell>
            <Cell>{row.parentName}<span className="block text-soft tabular-nums">{formatPhone(row.parentLogin)}</span></Cell>
            <Cell end label="Parent password" className="font-mono font-semibold select-all">{row.parentPassword ?? <span className="font-sans font-normal text-soft">Already has one</span>}</Cell>
          </Row>
        ))}
      </Table>
    </Panel>
  );
}
