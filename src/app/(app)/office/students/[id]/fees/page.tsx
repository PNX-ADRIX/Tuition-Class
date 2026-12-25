import type { Metadata } from "next";
import Link from "next/link";
import { discount, dropCharge, newCharge } from "@/features/fees/actions";
import { PaymentForm, RefundForm } from "@/features/fees/payment-form";
import { PlanLines, PlanReceipts, PlanTotals } from "@/features/fees/plan-view";
import { studentFees } from "@/features/fees/service";
import { feeText } from "@/features/messages/texts";
import { WhatsAppButton } from "@/features/messages/whatsapp";
import { getSettings } from "@/features/settings/service";
import { StudentHead } from "@/features/students/student-head";
import { getStudent } from "@/features/students/service";
import { formatDate } from "@/lib/dates";
import { CHARGE_NAMES, METHOD_NAMES, options } from "@/lib/labels";
import { formatRupees } from "@/lib/money";
import { can } from "@/lib/permissions";
import { idFrom, orNotFound, staffPage } from "@/server/session";
import { DateField, MoneyField, SelectField, TextField } from "@/ui/fields";
import { Form, FormError, Submit } from "@/ui/form";
import { Badge, Empty, Panel } from "@/ui/page";
import { Popup } from "@/ui/popup";

export const metadata: Metadata = { title: "Fees" };

export default async function StudentFeesPage({ params }: PageProps<"/office/students/[id]/fees">) {
  const { db, actor, today } = await staffPage("fees.view");
  const student = await orNotFound(getStudent(db, actor, idFrom((await params).id)));
  const [plans, academy] = await Promise.all([studentFees(db, actor, student.id, today), getSettings(db)]);
  const collects = can(actor, "fees.collect");
  const adjusts = can(actor, "fees.adjust");
  const agreed = student.contact?.consents.some((row) => row.kind === "whatsapp" && row.withdrawnOn === null);
  const main = agreed ? student.contact?.guardians.find((person) => person.isMain && person.phone) : undefined;

  return (
    <>
      <StudentHead student={student} actor={actor} tab="fees" />
      {plans.length === 0 && <Panel><Empty title="No fees yet" /></Panel>}
      <div className="grid gap-5">
        {plans.map((plan) => {
          const { ledger } = plan;
          const waiting = plan.claims.filter((claim) => claim.status === "waiting");
          return (
            <Panel
              key={plan.id} title={plan.title} flush
              side={
                <>
                  {adjusts && !plan.closedOn && ledger.balancePaise > 0 && (
                    <Popup label="Discount" title="Give a discount" size="sm">
                      <Form action={discount} send={{ planId: plan.id }} className="grid gap-4">
                        <FormError />
                        <MoneyField name="amountPaise" label="Discount" hint="Comes off the last payments first." />
                        <TextField name="reason" label="Reason" placeholder="Brother studies here" />
                        <Submit>Give discount</Submit>
                      </Form>
                    </Popup>
                  )}
                  {collects && !plan.closedOn && (
                    <Popup label="Add charge" title="Add a charge" size="sm">
                      <Form action={newCharge} send={{ planId: plan.id }} className="grid grid-cols-2 gap-4">
                        <FormError className="col-span-2" />
                        <SelectField name="kind" label="For" options={options(CHARGE_NAMES)} />
                        <MoneyField name="amountPaise" label="Amount" />
                        <TextField name="note" label="Note" placeholder="Physics book" />
                        <DateField name="dueOn" label="Due on" defaultValue={today} />
                        <Submit className="col-span-2">Add charge</Submit>
                      </Form>
                    </Popup>
                  )}
                  {main && ledger.dueNowPaise > 0 && ledger.next && (
                    <WhatsAppButton
                      phone={main.phone!} size="sm" off={academy.isSample}
                      text={feeText(academy, { amountPaise: ledger.dueNowPaise, dueOn: ledger.next.dueOn }, today)({ parent: main.name, student: student.name })}
                    >
                      Remind
                    </WhatsAppButton>
                  )}
                  {collects && ledger.balancePaise > 0 && (
                    <Popup label="Take payment" title={`Payment for ${student.name}`} look="main" size="sm">
                      <PaymentForm planId={plan.id} balancePaise={ledger.balancePaise} suggestPaise={ledger.dueNowPaise || ledger.next?.leftPaise || ledger.balancePaise} today={today} />
                    </Popup>
                  )}
                </>
              }
            >
              {waiting.length > 0 && (
                <p className="border-b border-line bg-due-wash px-4 py-3 text-due sm:px-5">
                  The parent says {formatRupees(waiting.reduce((total, claim) => total + claim.amountPaise, 0))} was paid by UPI. {collects && <Link href="/office/fees/claims" className="font-semibold underline underline-offset-2">Check it against the bank</Link>}
                </p>
              )}
              <PlanTotals plan={plan} />
              {plan.refunds.map((row) => (
                <div key={row.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 sm:px-5">
                  {row.paidOn
                    ? <p>Refund of {formatRupees(row.amountPaise)} paid on {formatDate(row.paidOn)} <span className="text-soft">{row.method && METHOD_NAMES[row.method]}{row.reference && `, ${row.reference}`}</span></p>
                    : <p><span className="font-medium">Pay back {formatRupees(row.amountPaise)}</span> by {formatDate(row.dueOn)} {row.dueOn < today && <Badge tone="bad">Late</Badge>}</p>}
                  {!row.paidOn && adjusts && <Popup label="Mark as paid" title={`Refund of ${formatRupees(row.amountPaise)}`} size="sm"><RefundForm id={row.id} /></Popup>}
                </div>
              ))}
              <div className="border-t border-line">
                <PlanLines plan={plan} side={(line) => adjusts && line.kind === "charge" && !plan.closedOn && ledger.balancePaise >= line.amountPaise && (
                  <span className="ml-3 inline-block">
                    <Popup label="Cancel" title={`Cancel ${line.label}?`} look="danger" size="sm">
                      <Form action={dropCharge} send={{ id: line.id }} className="grid gap-4">
                        <FormError />
                        <TextField name="reason" label="Why" placeholder="Added by mistake" />
                        <Submit look="danger">Cancel this charge</Submit>
                      </Form>
                    </Popup>
                  </span>
                )} />
              </div>
              {plan.payments.length > 0 && <div className="border-t border-line"><PlanReceipts plan={plan} base="/office/receipts" /></div>}
            </Panel>
          );
        })}
      </div>
    </>
  );
}
