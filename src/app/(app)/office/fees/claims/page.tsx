import type { Metadata } from "next";
import { confirm, reject } from "@/features/fees/actions";
import { waitingClaims } from "@/features/fees/claims";
import { FeesTabs } from "@/features/fees/fees-tabs";
import { formatDate } from "@/lib/dates";
import { formatRupees } from "@/lib/money";
import { staffPage } from "@/server/session";
import { TextField } from "@/ui/fields";
import { ActionButton, Form, FormError, Submit } from "@/ui/form";
import { Empty, PageHead, Panel } from "@/ui/page";
import { Popup } from "@/ui/popup";
import Link from "next/link";

export const metadata: Metadata = { title: "UPI to check" };

export default async function ClaimsPage() {
  const { db, actor } = await staffPage("fees.collect");
  const list = await waitingClaims(db, actor);
  return (
    <>
      <PageHead title="Fees" note={list.length > 0 && "Look for each reference in your bank or UPI app first. Then press Money received, and the receipt is made."} />
      <FeesTabs view="claims" claims={list.length} />
      {list.length === 0 && <Panel><Empty title="Nothing to check">When a parent pays by UPI from their phone, it waits here until you&apos;ve seen the money.</Empty></Panel>}
      <ul className="grid gap-3">
        {list.map((claim) => (
          <li key={claim.id} className="flex flex-wrap items-center justify-between gap-4 rounded-panel border border-line bg-sheet p-4 sm:p-5">
            <div>
              <p className="text-lg font-semibold tabular-nums">{formatRupees(claim.amountPaise)}</p>
              <p>UPI reference <span className="font-medium tabular-nums select-all">{claim.reference}</span></p>
              <p className="text-soft"><Link href={`/office/students/${claim.studentId}/fees`} className="font-medium text-ink underline decoration-line-strong underline-offset-3 hover:decoration-ink">{claim.studentName}</Link>, {claim.title}. Sent by {claim.claimedBy} on {formatDate(claim.claimedOn)}.</p>
            </div>
            <div className="flex flex-wrap items-start gap-2">
              <Popup label="Not received" title="Payment not received?">
                <Form action={reject} send={{ id: claim.id }} className="grid gap-4">
                  <FormError />
                  <TextField name="reason" label="What should the parent know?" placeholder="We can't find this reference in our bank" />
                  <Submit>Tell the parent</Submit>
                </Form>
              </Popup>
              <ActionButton action={confirm} send={{ id: claim.id }}>Money received</ActionButton>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
