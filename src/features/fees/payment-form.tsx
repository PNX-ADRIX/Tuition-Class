"use client";

import { useState } from "react";
import type { PaymentMethod } from "@/db/schema";
import { METHOD_NAMES, options } from "@/lib/labels";
import { formatRupees } from "@/lib/money";
import { ChoiceField, DateField, MoneyField, TextField } from "@/ui/fields";
import { Form, FormError, Submit } from "@/ui/form";
import { refund, takeFee } from "./actions";

const REFERENCES: Record<PaymentMethod, string> = { cash: "Note, if any", upi: "UPI reference number", cheque: "Cheque number", card: "Card slip number", bank: "Bank reference number" };

function MethodFields({ label }: { label: string }) {
  const [method, setMethod] = useState<PaymentMethod>("cash");
  return (
    <>
      <ChoiceField name="method" label={label} options={options(METHOD_NAMES)} defaultValue="cash" onChange={(value) => setMethod(value as PaymentMethod)} className="col-span-2" />
      <TextField name="reference" label={REFERENCES[method]} className="col-span-2" />
    </>
  );
}

/** Makes a receipt. The amount starts at what's due now. */
export function PaymentForm({ planId, balancePaise, suggestPaise, today }: { planId: number; balancePaise: number; suggestPaise: number; today: string }) {
  return (
    <Form action={takeFee} send={{ planId }} className="grid grid-cols-2 gap-4">
      <FormError className="col-span-2" />
      <MoneyField name="amountPaise" label="Amount" defaultValue={suggestPaise / 100} hint={`Balance ${formatRupees(balancePaise)}`} />
      <DateField name="receivedOn" label="Received on" defaultValue={today} />
      <MethodFields label="Paid by" />
      <Submit className="col-span-2">Make receipt</Submit>
    </Form>
  );
}

export function RefundForm({ id }: { id: number }) {
  return (
    <Form action={refund} send={{ id }} className="grid grid-cols-2 gap-4">
      <FormError className="col-span-2" />
      <MethodFields label="Paid back by" />
      <Submit className="col-span-2">Mark as paid</Submit>
    </Form>
  );
}
