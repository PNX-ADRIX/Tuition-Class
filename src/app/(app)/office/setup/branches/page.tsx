import type { Metadata } from "next";
import { dropRoom, editBranch, editRoom, editSubject } from "@/features/setup/actions";
import { listBranches, listRooms, listSubjects } from "@/features/setup/service";
import { SetupHead } from "@/features/setup/setup-head";
import { can } from "@/lib/permissions";
import { staffPage } from "@/server/session";
import { CheckField, NumberField, PhoneField, SelectField, TextField, type Option } from "@/ui/fields";
import { ActionButton, Form, FormError, Submit } from "@/ui/form";
import { Badge, Empty, Panel } from "@/ui/page";
import { Popup } from "@/ui/popup";
import { Cell, Row, Table } from "@/ui/table";

export const metadata: Metadata = { title: "Branches and rooms" };

export default async function BranchesPage() {
  const { db, actor } = await staffPage("batches.edit");
  const [branches, rooms, subjects] = await Promise.all([listBranches(db, actor), listRooms(db, actor), listSubjects(db)]);
  const choices = branches.map((branch) => ({ value: branch.id, label: branch.name }));
  return (
    <>
      <SetupHead actor={actor} tab="branches" />
      <div className="grid gap-5">
        {can(actor, "setup") && (
          <Panel title="Branches" side={<BranchPopup />} flush>
            {branches.length === 0 ? <Empty title="No branches yet">Add the first one. Batches, rooms and staff belong to a branch.</Empty> : (
              <Table label="Branches" head={["Branch", "Phone", "", { label: "Change", end: true }]}>
                {branches.map((branch) => (
                  <Row key={branch.id}>
                    <Cell><span className="font-semibold">{branch.name}</span><span className="block text-soft">{[branch.area, branch.city].filter(Boolean).join(", ")}</span></Cell>
                    <Cell className="tabular-nums">{branch.phone}</Cell>
                    <Cell>{!branch.active && <Badge>Closed</Badge>}</Cell>
                    <Cell end side><BranchPopup branch={branch} /></Cell>
                  </Row>
                ))}
              </Table>
            )}
          </Panel>
        )}
        <div className="grid items-start gap-5 lg:grid-cols-[1.5fr_1fr]">
          <Panel title="Rooms" side={choices.length > 0 && <RoomPopup branches={choices} />} flush>
            {rooms.length === 0 ? <Empty title="No rooms yet">The timetable uses them to stop two classes meeting in one room.</Empty> : (
              <Table label="Rooms" head={["Room", "Seats", { label: "Change", end: true }]}>
                {rooms.map((room) => (
                  <Row key={room.id}>
                    <Cell><span className="font-semibold">{room.name}</span>{branches.length > 1 && <span className="block text-soft">{room.branchName}</span>}</Cell>
                    <Cell label="Seats" className="tabular-nums">{room.seats}</Cell>
                    <Cell end side><RoomPopup room={room} branches={choices} /></Cell>
                  </Row>
                ))}
              </Table>
            )}
          </Panel>
          <Panel title="Subjects" side={<SubjectPopup />} flush>
            {subjects.length === 0 ? <Empty title="No subjects yet" /> : (
              <ul className="divide-y divide-line">
                {subjects.map((subject) => (
                  <li key={subject.id} className="flex items-center justify-between gap-4 px-4 py-2.5 sm:px-5"><span className="font-medium">{subject.name}</span><SubjectPopup subject={subject} /></li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}

function BranchPopup({ branch }: { branch?: Awaited<ReturnType<typeof listBranches>>[number] }) {
  return (
    <Popup label={branch ? "Edit" : "New branch"} title={branch ? "Edit branch" : "New branch"} size="sm">
      <Form action={editBranch} send={{ id: branch?.id ?? null }} className="grid grid-cols-2 gap-4">
        <FormError className="col-span-2" />
        <TextField name="name" label="Name" defaultValue={branch?.name} className="col-span-2" />
        <TextField name="area" label="Street and area" defaultValue={branch?.area} />
        <TextField name="city" label="City" defaultValue={branch?.city} />
        <PhoneField name="phone" label="Phone" defaultValue={branch?.phone} className="col-span-2" />
        <CheckField name="active" label="Open" hint="A closed branch is hidden from the website and from new batches." defaultChecked={branch?.active ?? true} className="col-span-2" />
        <Submit className="col-span-2">Save branch</Submit>
      </Form>
    </Popup>
  );
}

function RoomPopup({ room, branches }: { room?: Awaited<ReturnType<typeof listRooms>>[number]; branches: Option[] }) {
  return (
    <Popup label={room ? "Edit" : "New room"} title={room ? "Edit room" : "New room"} size="sm">
      <Form action={editRoom} send={{ id: room?.id ?? null, ...(room ? { branchId: room.branchId } : branches.length === 1 ? { branchId: Number(branches[0].value) } : {}) }} className="grid grid-cols-2 gap-4">
        <FormError className="col-span-2" />
        <TextField name="name" label="Name" placeholder="Room 1" defaultValue={room?.name} />
        <NumberField name="seats" label="Seats" defaultValue={room?.seats} />
        {!room && branches.length > 1 && <SelectField name="branchId" label="Branch" options={branches} empty="Pick a branch" className="col-span-2" />}
        <Submit className="col-span-2">Save room</Submit>
      </Form>
      {room && <div className="mt-5 border-t border-line pt-4"><ActionButton action={dropRoom} send={{ id: room.id }} look="danger" size="sm">Remove this room</ActionButton></div>}
    </Popup>
  );
}

function SubjectPopup({ subject }: { subject?: { id: number; name: string } }) {
  return (
    <Popup label={subject ? "Edit" : "New subject"} title={subject ? "Edit subject" : "New subject"} size="sm">
      <Form action={editSubject} send={{ id: subject?.id ?? null }} className="grid gap-4">
        <FormError />
        <TextField name="name" label="Name" defaultValue={subject?.name} />
        <Submit>Save subject</Submit>
      </Form>
    </Popup>
  );
}
