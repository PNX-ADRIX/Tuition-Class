"use client";

import { useState } from "react";
import { formatRupees, parseRupees } from "@/lib/money";
import { Button, PlainLinkButton } from "@/ui/button";
import { MoneyField, TextField } from "@/ui/fields";
import { Form, FormError, Submit } from "@/ui/form";
import { Qr } from "@/ui/qr";
import { say } from "@/ui/toast";
import { claim } from "./actions";
import { upiLink } from "./upi";

type Props = {
  planId: number; academy: { upiId: string; name: string }; note: string; suggestPaise: number; mostPaise: number;
  /** The sample academy's code can be scanned but pays nobody. */
  sample: boolean;
};

/** Pay from any UPI app, then send its reference so the office can find the money. */
export function PayByUpi({ planId, academy, note, suggestPaise, mostPaise, sample }: Props) {
  const [typed, setTyped] = useState(String(suggestPaise / 100));
  const amountPaise = parseRupees(typed) ?? 0;
  const link = amountPaise > 0 && amountPaise <= mostPaise ? upiLink(academy, { amountPaise, note }) : null;
  const open = <>Open my UPI app</>;

  return (
    <Form action={claim} send={{ planId }} className="grid gap-5">
      <FormError />
      <MoneyField name="amountPaise" label="Amount" value={typed} onChange={(event) => setTyped(event.target.value)} hint={`You can pay up to ${formatRupees(mostPaise)}.`} />
      <div className="rounded-control bg-paper p-4">
        {link ? (
          <>
            <div className="hidden items-center gap-5 md:pointer-fine:flex">
              <Qr text={sample ? "Sample academy: this code pays nobody." : link} label={`Code to pay ${formatRupees(amountPaise)}`} className="size-40 shrink-0 rounded-control" />
              <p>Scan this with any UPI app to pay <strong className="font-semibold">{formatRupees(amountPaise)}</strong>.</p>
            </div>
            <div className="grid md:pointer-fine:hidden">
              {sample ? <Button onClick={() => say("UPI is off in the sample academy.")}>{open}</Button> : <PlainLinkButton href={link}>{open}</PlainLinkButton>}
            </div>
            <p className="mt-3 text-sm break-words text-soft">Or pay to the UPI ID <span className="font-medium text-ink">{academy.upiId}</span></p>
          </>
        ) : <p className="text-soft">Write an amount up to {formatRupees(mostPaise)} to pay.</p>}
      </div>
      <TextField name="reference" label="UPI reference, after you've paid" inputMode="numeric" placeholder="12 digits" hint="Your UPI app shows it with the payment, as UTR or UPI transaction ID." />
      <Submit className="w-full">I&apos;ve paid</Submit>
    </Form>
  );
}
