import type { Metadata } from "next";
import { cancelReceipt } from "@/features/fees/actions";
import { Receipt } from "@/features/fees/receipt";
import { getReceipt, studentFees } from "@/features/fees/service";
import { waitingMessage } from "@/features/messages/service";
import { SendMessage } from "@/features/messages/whatsapp";
import { getSettings } from "@/features/settings/service";
import { can } from "@/lib/permissions";
import { idFrom, orNotFound, staffPage } from "@/server/session";
import { TextField } from "@/ui/fields";
import { Form, FormError, Submit } from "@/ui/form";
import { PageHead } from "@/ui/page";
import { Popup } from "@/ui/popup";
import { PrintButton } from "@/ui/print";

export const metadata: Metadata = { title: "Receipt" };

export default async function ReceiptPage({ params }: PageProps<"/office/receipts/[id]">) {
  const { db, actor, today } = await staffPage("fees.view");
  const receipt = await orNotFound(getReceipt(db, actor, idFrom((await params).id)));
  const [academy, plans, message] = await Promise.all([
    getSettings(db), studentFees(db, actor, receipt.studentId, today), can(actor, "messages") ? waitingMessage(db, actor, `receipt:${receipt.id}`) : null,
  ]);
  const plan = plans.find((row) => row.id === receipt.planId);
  return (
    <>
      <div className="no-print">
        <PageHead title={`Receipt ${receipt.receiptNo}`} back={{ href: `/office/students/${receipt.studentId}/fees`, label: `${receipt.studentName}'s fees` }}>
          {message && <SendMessage message={message} off={academy.isSample}>Send to {receipt.parentName ?? "parent"}</SendMessage>}
          <PrintButton />
          {can(actor, "fees.adjust") && !receipt.cancelledOn && (
            <Popup label="Cancel receipt" title={`Cancel receipt ${receipt.receiptNo}?`} look="danger">
              <Form action={cancelReceipt} send={{ id: receipt.id }} className="grid gap-4">
                <FormError />
                <p className="text-soft">The amount goes back to the balance. The receipt keeps its number and shows as cancelled, and if the parent already has it, a message about the change is written for them.</p>
                <TextField name="reason" label="Why" placeholder="Wrong amount typed" />
                <Submit look="danger">Cancel this receipt</Submit>
              </Form>
            </Popup>
          )}
        </PageHead>
      </div>
      <Receipt receipt={receipt} academy={academy} balancePaise={plan ? plan.ledger.balancePaise : null} today={today} />
    </>
  );
}
