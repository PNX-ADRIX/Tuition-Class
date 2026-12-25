"use client";

import { useState } from "react";
import { AUDIENCE_NAMES, options } from "@/lib/labels";
import { SelectField, TextArea, TextField, type Option } from "@/ui/fields";
import { Form, FormError, Submit } from "@/ui/form";
import { post } from "./actions";

/** `branches` is for the owner, who may write to all of them. A teacher writes to one of their batches. */
type Props = { batches: Option[]; branches: Option[] | null; branchId: number | null; onlyBatches: boolean };

export function NoticeForm({ batches, branches, branchId, onlyBatches }: Props) {
  const [batchId, setBatchId] = useState("");
  const oneBatch = onlyBatches || batchId !== "";
  return (
    <Form action={post} send={{ ...(oneBatch ? { audience: "families" } : {}), ...(branches && !oneBatch ? {} : { branchId }) }} className="grid gap-4">
      <FormError />
      <TextField name="title" label="Title" placeholder="Class on Sunday" />
      <TextArea name="body" label="Notice" rows={5} />
      <SelectField
        name="batchId" label="Batch" options={batches} empty={onlyBatches ? "Pick a batch" : "All batches"} value={batchId} onChange={(event) => setBatchId(event.target.value)}
        hint={oneBatch ? "The students, their parents and the batch's teachers see it." : undefined}
      />
      {!oneBatch && <SelectField name="audience" label="Who sees it" options={options(AUDIENCE_NAMES)} />}
      {!oneBatch && branches && <SelectField name="branchId" label="Branch" options={branches} empty="Every branch" />}
      <Submit>Put it up</Submit>
    </Form>
  );
}
