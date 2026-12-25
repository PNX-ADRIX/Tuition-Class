"use client";

import { useState } from "react";
import type { AttendanceMark } from "@/db/schema";
import { count, MARK_NAMES } from "@/lib/labels";
import { Button } from "@/ui/button";
import { cn } from "@/ui/cn";
import { TextField } from "@/ui/fields";
import { Form, FormError, Submit, type FormAction } from "@/ui/form";

type Pupil = { id: number; name: string; admissionNo: string; mark: AttendanceMark | null };

const PICKED: Record<AttendanceMark, string> = {
  present: "has-checked:bg-good has-checked:text-white", late: "has-checked:bg-[#ffd36b] has-checked:text-ink",
  absent: "has-checked:bg-bad has-checked:text-white", leave: "has-checked:bg-soft has-checked:text-white",
};
const KINDS = Object.keys(PICKED) as AttendanceMark[];

/** One tap marks everyone present, then only the exceptions are changed. */
export function Register({ action, date, classKey, topic, students }: { action: FormAction; date: string; classKey: string; topic: string; students: Pupil[] }) {
  const [marks, setMarks] = useState<Record<number, AttendanceMark | null>>(() => Object.fromEntries(students.map((pupil) => [pupil.id, pupil.mark])));
  const left = students.filter((pupil) => !marks[pupil.id]);
  const tally = KINDS.map((kind) => [kind, students.filter((pupil) => marks[pupil.id] === kind).length] as const).filter(([, n]) => n > 0);
  const fillRest = () => setMarks((now) => Object.fromEntries(students.map((pupil) => [pupil.id, now[pupil.id] ?? "present"])));

  return (
    <Form action={action} send={{ date, key: classKey }} keep className="rounded-panel border border-line bg-sheet">
      <div className="flex flex-wrap items-end justify-between gap-4 p-4 sm:p-5">
        <TextField name="topic" label="What was taught" placeholder="Chapter or topic" defaultValue={topic} maxLength={200} className="w-full sm:max-w-sm" />
        {left.length > 0 && <Button look="plain" onClick={fillRest}>{left.length === students.length ? "Mark all present" : "Mark the rest present"}</Button>}
      </div>
      <ul className="divide-y divide-line border-t border-line">
        {students.map((pupil) => (
          <li key={pupil.id}>
            <fieldset className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 sm:px-5">
              <legend className="float-left contents"><span className="font-medium">{pupil.name} <span className="font-normal text-soft">{pupil.admissionNo}</span></span></legend>
              <div className="grid w-full grid-cols-4 overflow-hidden rounded-control border border-line-strong sm:w-auto">
                {KINDS.map((kind) => (
                  <label key={kind} className={cn("grid min-h-11 cursor-pointer place-items-center border-l border-line px-3 text-[15px] font-medium text-soft transition-colors select-none first:border-l-0 hover:bg-paper has-checked:font-semibold has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-pen sm:min-h-9.5 sm:min-w-20", PICKED[kind])}>
                    <input type="radio" name={`mark-${pupil.id}`} value={kind} checked={marks[pupil.id] === kind} onChange={() => setMarks((now) => ({ ...now, [pupil.id]: kind }))} className="sr-only" />
                    {MARK_NAMES[kind]}
                  </label>
                ))}
              </div>
            </fieldset>
          </li>
        ))}
      </ul>
      <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-3 rounded-b-panel border-t border-line bg-sheet px-4 py-3 sm:px-5">
        <p className="text-soft" aria-live="polite">
          {left.length ? `${count(left.length, "student")} left to mark` : tally.map(([kind, n]) => `${n} ${MARK_NAMES[kind].toLowerCase()}`).join(", ")}
        </p>
        <Submit className="max-sm:w-full">Save attendance</Submit>
        <FormError className="w-full" />
      </div>
    </Form>
  );
}
