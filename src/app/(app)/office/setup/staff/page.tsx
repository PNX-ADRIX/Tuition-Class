import type { Metadata } from "next";
import { AddStaff, EditStaff, StaffSignIn } from "@/features/setup/staff-forms";
import { listBranches, listStaff } from "@/features/setup/service";
import { SetupHead } from "@/features/setup/setup-head";
import { ROLE_NAMES } from "@/lib/labels";
import { staffPage } from "@/server/session";
import { Badge, Panel } from "@/ui/page";
import { PhoneLink } from "@/ui/phone-link";
import { Cell, Row, Table } from "@/ui/table";

export const metadata: Metadata = { title: "Staff" };

export default async function StaffPage() {
  const { db, actor } = await staffPage("setup");
  const [staff, branches] = await Promise.all([listStaff(db, actor), listBranches(db, actor)]);
  const choices = branches.filter((branch) => branch.active).map((branch) => ({ value: branch.id, label: branch.name }));
  return (
    <>
      <SetupHead actor={actor} tab="staff"><AddStaff branches={choices} /></SetupHead>
      <Panel flush>
        <Table label="Staff" head={["Name", "Branch", "Mobile", "Sign-in", { label: "Change", end: true }]}>
          {[...staff].sort((a, b) => Number(b.active) - Number(a.active)).map((person) => (
            <Row key={person.id}>
              <Cell><span className="font-semibold">{person.name}</span><span className="block text-soft">{ROLE_NAMES[person.role]}</span></Cell>
              <Cell>{person.branchName ?? "Every branch"}</Cell>
              <Cell className="whitespace-nowrap">{person.phone && <PhoneLink phone={person.phone} />}</Cell>
              <Cell>{!person.active ? <Badge>Switched off</Badge> : person.neverSignedIn ? <Badge tone="due">Not used yet</Badge> : <Badge tone="good">In use</Badge>}</Cell>
              <Cell end side>
                <span className="inline-flex gap-2"><EditStaff person={person} branches={choices} />{person.id !== actor.id && <StaffSignIn person={person} />}</span>
              </Cell>
            </Row>
          ))}
        </Table>
      </Panel>
    </>
  );
}
