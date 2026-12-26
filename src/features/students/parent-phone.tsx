"use client";

import { useState } from "react";
import type { FormState } from "@/lib/forms";
import { cn } from "@/ui/cn";
import { CheckField, PhoneField } from "@/ui/fields";
import { useForm } from "@/ui/form";

type Asked = { turn?: number; person?: FormState["person"]; corrected?: boolean };

/** The parent's number. When it belongs to someone with another name, the office can say that it's the same person. */
export function ParentPhoneField({ name, defaultValue, hint }: { name: string; defaultValue?: string; hint?: string }) {
  const { state } = useForm();
  const [asked, setAsked] = useState<Asked>({});
  // The tick stays when a later answer is about another field, until the number is corrected.
  if (state.turn !== asked.turn) setAsked({ turn: state.turn, person: state.person ?? (asked.corrected ? undefined : asked.person) });
  return (
    <div className={cn("grid content-start gap-2", asked.person && "col-span-2")}>
      <PhoneField name={name} label="Mobile number" defaultValue={defaultValue} hint={hint} onChange={() => setAsked({ ...asked, corrected: true })} />
      {asked.person && <CheckField key={asked.person.id} name="sameParent" value={String(asked.person.id)} label={`Yes, this is ${asked.person.name}`} />}
    </div>
  );
}
