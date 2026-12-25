"use client";

import { useState } from "react";
import { ROLE_NAMES } from "@/lib/labels";
import { formatPhone } from "@/lib/phone";
import { LoginForm } from "@/features/students/logins";
import { PhoneField, SelectField, TextField, type Option } from "@/ui/fields";
import { ActionButton, Form, FormError, Submit } from "@/ui/form";
import { Popup } from "@/ui/popup";
import { editStaff, newStaff, staffPassword, switchStaff } from "./actions";
import type { listStaff, StaffRole } from "./service";

export type StaffMember = Awaited<ReturnType<typeof listStaff>>[number];

/** Keep these the same as the grants in lib/permissions.ts. */
const ROLE_NOTES: Record<StaffRole, string> = {
  owner: "Sees and changes everything, in every branch.",
  manager: "Runs one branch: admissions, batches, attendance, fees, refunds and tests.",
  counsellor: "Handles enquiries and admissions in one branch. Doesn't see the fees screens.",
  accountant: "Takes fees and makes receipts in one branch. Can't give discounts or refunds.",
  teacher: "Marks attendance, enters test marks and writes notices for their own batches. Doesn't see phone numbers or fees.",
};
const ROLES = Object.keys(ROLE_NOTES) as StaffRole[];

function PersonFields({ person, branches }: { person?: StaffMember; branches: Option[] }) {
  const [role, setRole] = useState<StaffRole>((person?.role as StaffRole) ?? "teacher");
  return (
    <>
      <TextField name="name" label="Full name" defaultValue={person?.name} />
      <PhoneField name="phone" label="Mobile number" defaultValue={person?.phone ? formatPhone(person.phone) : ""} hint="They sign in with it." />
      <SelectField name="role" label="Role" options={ROLES.map((value) => ({ value, label: ROLE_NAMES[value] }))} value={role} onChange={(event) => setRole(event.target.value as StaffRole)} hint={ROLE_NOTES[role]} />
      {role !== "owner" && <SelectField name="branchId" label="Branch" options={branches} empty={branches.length > 1 ? "Pick a branch" : undefined} defaultValue={person?.branchId ?? ""} />}
    </>
  );
}

export function AddStaff({ branches }: { branches: Option[] }) {
  return (
    <Popup label="Add staff" title="Add a staff member" look="main">
      <LoginForm action={newStaff} className="grid gap-4">
        <FormError />
        <PersonFields branches={branches} />
        <Submit>Add and make a password</Submit>
      </LoginForm>
    </Popup>
  );
}

export function EditStaff({ person, branches }: { person: StaffMember; branches: Option[] }) {
  return (
    <Popup label="Edit" title={`Edit ${person.name}`} size="sm">
      <Form action={editStaff} send={{ id: person.id }} className="grid gap-4">
        <FormError />
        <PersonFields person={person} branches={branches} />
        <Submit>Save</Submit>
      </Form>
    </Popup>
  );
}

export function StaffSignIn({ person }: { person: StaffMember }) {
  return (
    <Popup label="Sign-in" title={`${person.name}'s sign-in`} size="sm">
      {!person.active ? (
        <>
          <p className="mb-4 text-soft">This account is switched off, so {person.name} can&apos;t sign in.</p>
          <ActionButton action={switchStaff} send={{ id: person.id, active: "yes" }}>Switch on again</ActionButton>
        </>
      ) : (
        <>
          <LoginForm action={staffPassword} send={{ id: person.id }} className="grid gap-4">
            <p className="text-soft">For a forgotten password. {person.name} is signed out everywhere, and the old one stops working.</p>
            <FormError />
            <Submit className="justify-self-start">Make a new password</Submit>
          </LoginForm>
          <div className="mt-6 border-t border-line pt-5">
            <p className="mb-3 text-soft">When someone leaves, switch their account off. They&apos;re signed out at once, and nothing they did is deleted.</p>
            <ActionButton action={switchStaff} send={{ id: person.id, active: "no" }} look="danger">Switch off this account</ActionButton>
          </div>
        </>
      )}
    </Popup>
  );
}
