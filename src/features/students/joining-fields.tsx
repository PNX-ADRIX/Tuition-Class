"use client";

import { useState } from "react";
import { monthlyInstalments } from "@/features/fees/ledger";
import { formatDate, isDate } from "@/lib/dates";
import { formatRupees, parseRupees } from "@/lib/money";
import { DateField, MoneyField, SelectField, TextField } from "@/ui/fields";

export type BatchChoice = { id: number; name: string; courseId: number; courseName: string; feePaise: number; seats: number; taken: number; startsOn: string };

const PARTS = Array.from({ length: 12 }, (_, i) => ({ value: i + 1, label: i === 0 ? "One payment" : `${i + 1} monthly parts` }));

/** A place in a batch and how its fee is paid, with the dates and amounts shown before saving. */
export function JoiningFields({ batches, today, canDiscount, first }: { batches: BatchChoice[]; today: string; canDiscount: boolean; first?: number }) {
  const [batchId, setBatchId] = useState(first ? String(first) : "");
  const [parts, setParts] = useState("1");
  const [dueOn, setDueOn] = useState(today);
  const [discount, setDiscount] = useState("");
  const batch = batches.find((row) => String(row.id) === batchId);
  const off = parseRupees(discount) ?? 0;
  const payable = batch ? batch.feePaise - off : 0;
  const split = isDate(dueOn) ? monthlyInstalments(payable, Number(parts), dueOn) : [];
  return (
    <>
      <SelectField
        name="batchId" label="Batch" empty={batches.length ? "Pick a batch" : "No batch is open"} value={batchId} onChange={(event) => setBatchId(event.target.value)} className="col-span-2"
        options={batches.map((row) => ({ value: row.id, label: `${row.name}, ${row.taken >= row.seats ? "full" : `${row.seats - row.taken} ${row.seats - row.taken === 1 ? "seat" : "seats"} left`}` }))}
      />
      <DateField name="joinedOn" label="Joins on" defaultValue={today} className="col-span-2 sm:col-span-1" />
      <SelectField name="instalments" label="Pays in" options={PARTS} value={parts} onChange={(event) => setParts(event.target.value)} />
      <DateField name="firstDueOn" label="First payment due" value={dueOn} onChange={(event) => setDueOn(event.target.value)} />
      {canDiscount && <MoneyField name="discountPaise" label="Discount" placeholder="0" value={discount} onChange={(event) => setDiscount(event.target.value)} />}
      {canDiscount && off > 0 && <TextField name="discountReason" label="Reason for the discount" placeholder="Brother studies here" className="col-span-2" />}
      {batch && (
        <div className="col-span-2 rounded-control bg-paper px-4 py-3.5">
          <p className="flex flex-wrap justify-between gap-x-4"><span className="text-soft">{batch.courseName}</span><span className="tabular-nums">{formatRupees(batch.feePaise)}{off > 0 && ` − ${formatRupees(off)}`}</span></p>
          {payable < 0 ? <p className="mt-1 font-medium text-bad">The discount is more than the fee.</p> : (
            <ul className="mt-2 border-t border-line-strong/60 pt-2">
              {split.map((part, i) => (
                <li key={part.dueOn} className="flex justify-between gap-4 py-0.5"><span>{split.length > 1 ? `Part ${i + 1}, ` : ""}{formatDate(part.dueOn)}</span><span className="font-medium tabular-nums">{formatRupees(part.amountPaise)}</span></li>
              ))}
              {split.length === 0 && <li>Nothing to pay</li>}
            </ul>
          )}
        </div>
      )}
    </>
  );
}
