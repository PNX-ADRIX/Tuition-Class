import type { Metadata } from "next";
import { listBatches } from "@/features/batches/service";
import { LIST_LIMIT, listStudents } from "@/features/students/service";
import { formatDate } from "@/lib/dates";
import { can } from "@/lib/permissions";
import { one, staffPage } from "@/server/session";
import { LinkButton } from "@/ui/button";
import { Empty, PageHead, Panel, Tabs } from "@/ui/page";
import { PhoneLink } from "@/ui/phone-link";
import { Filter, Search } from "@/ui/search";
import { Cell, Row, RowLink, Table } from "@/ui/table";

export const metadata: Metadata = { title: "Students" };

export default async function StudentsPage({ searchParams }: PageProps<"/office/students">) {
  const { db, actor, today } = await staffPage("students.view");
  const query = await searchParams;
  const view = one(query.view) === "left" ? "left" : "current";
  const search = one(query.q);
  const batches = await listBatches(db, actor, { view: "running" }, today);
  const batch = view === "current" ? batches.find((row) => String(row.id) === one(query.batch)) : undefined;
  const list = await listStudents(db, actor, { view, search, batchId: batch?.id });
  const contact = can(actor, "students.contact");

  return (
    <>
      <PageHead title="Students">
        <Search label={contact ? "Name, number or parent" : "Name or admission number"} />
        {can(actor, "admissions") && <LinkButton href="/office/students/new">Admit student</LinkButton>}
      </PageHead>
      <Tabs label="Students" items={[{ href: "/office/students", label: "Studying now", active: view === "current" }, { href: "/office/students?view=left", label: "Left", active: view === "left" }]} />
      {view === "current" && batches.length > 1 && <div className="mb-5"><Filter label="Batch" name="batch" empty="All batches" options={batches.map((row) => ({ value: row.id, label: row.name }))} /></div>}
      <Panel flush>
        {list.length === 0 ? (
          <Empty title={search ? `Nobody found for “${search}”` : view === "left" ? "Nobody has left" : "No students yet"}>
            {!search && view === "current" && can(actor, "admissions") && "Admit the first one, or bring a whole list in from Excel."}
          </Empty>
        ) : (
          <Table label="Students" head={["Student", "Batches", ...(contact ? ["Parent"] : []), ...(view === "left" ? [{ label: "Left on", end: true }] : [])]}>
            {list.map((student) => (
              <Row key={student.id}>
                <Cell><RowLink href={`/office/students/${student.id}`}>{student.name}</RowLink><span className="block text-soft">{student.admissionNo}</span></Cell>
                <Cell><span className="block">{student.batchNames}</span><span className="text-soft">{student.classLevel}</span></Cell>
                {contact && <Cell><span className="block">{student.parentName}</span>{student.parentPhone && <PhoneLink phone={student.parentPhone} />}</Cell>}
                {view === "left" && <Cell end side className="whitespace-nowrap text-soft">{student.leftOn && formatDate(student.leftOn)}</Cell>}
              </Row>
            ))}
          </Table>
        )}
      </Panel>
      {list.length === LIST_LIMIT && <p className="mt-4 text-soft">These are the first {LIST_LIMIT}. Search to find anyone else.</p>}
    </>
  );
}
