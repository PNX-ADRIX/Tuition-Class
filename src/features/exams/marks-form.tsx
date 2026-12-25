"use client";

import { useState } from "react";
import { cn } from "@/ui/cn";
import { Form, FormError, Submit, useForm } from "@/ui/form";
import { enterMarks } from "./actions";

type Pupil = { id: number; name: string; admissionNo: string; score: number | null; absent: boolean; remark: string };

export function MarksForm({ examId, maxMarks, students }: { examId: number; maxMarks: number; students: Pupil[] }) {
  return (
    <Form action={enterMarks} send={{ examId }} keep className="rounded-panel border border-line bg-sheet">
      <ul className="divide-y divide-line">
        {students.map((pupil) => <MarkRow key={pupil.id} pupil={pupil} maxMarks={maxMarks} />)}
      </ul>
      <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-3 rounded-b-panel border-t border-line bg-sheet px-4 py-3 sm:px-5">
        <p className="text-soft">You can save part of the list and come back.</p>
        <Submit className="max-sm:w-full">Save marks</Submit>
        <FormError className="w-full" />
      </div>
    </Form>
  );
}

const box = "h-11 rounded-control border border-line-strong bg-sheet px-3 text-base outline-none hover:border-ink/40 focus:border-pen focus:ring-3 focus:ring-pen/15 aria-invalid:border-bad disabled:bg-paper disabled:text-soft sm:h-10 sm:text-[15px]";

function MarkRow({ pupil, maxMarks }: { pupil: Pupil; maxMarks: number }) {
  const [absent, setAbsent] = useState(pupil.absent);
  const problem = useForm().state.errors?.[`score-${pupil.id}`];
  return (
    <li className="grid grid-cols-[1fr_auto_auto] items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-5 lg:grid-cols-[minmax(10rem,1fr)_auto_auto_minmax(10rem,1fr)]">
      <p className="min-w-0 max-lg:col-span-3"><span className="font-medium">{pupil.name}</span> <span className="text-soft">{pupil.admissionNo}</span></p>
      <label className="flex items-center gap-2 max-lg:justify-self-start">
        <span className="sr-only">Marks for {pupil.name}</span>
        {/* Read-only, because a disabled box isn't sent and the student would drop off the list. */}
        <input name={`score-${pupil.id}`} inputMode="decimal" autoComplete="off" defaultValue={absent ? "" : pupil.score ?? ""} key={`${absent} ${pupil.score}`} readOnly={absent} aria-invalid={problem ? true : undefined} aria-describedby={problem ? `problem-${pupil.id}` : undefined} className={cn(box, "w-20 text-right tabular-nums read-only:bg-paper read-only:text-soft")} />
        <span className="text-soft">of {maxMarks}</span>
      </label>
      <label className="flex min-h-11 cursor-pointer items-center gap-2">
        <input type="checkbox" name={`absent-${pupil.id}`} checked={absent} onChange={(event) => setAbsent(event.target.checked)} className="size-5 accent-pen" />Absent
      </label>
      <input name={`remark-${pupil.id}`} aria-label={`Remark for ${pupil.name}`} placeholder="Remark" autoComplete="off" maxLength={200} defaultValue={pupil.remark} className={cn(box, "w-full min-w-0 max-lg:col-span-3")} />
      {problem && <p id={`problem-${pupil.id}`} className="col-span-full text-sm font-medium text-bad">{problem}</p>}
    </li>
  );
}
