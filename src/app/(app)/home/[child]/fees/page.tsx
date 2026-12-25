import type { Metadata } from "next";
import Link from "next/link";
import { openLines, payNext } from "@/features/fees/ledger";
import { PayByUpi } from "@/features/fees/pay-upi";
import { PlanLines, PlanReceipts, PlanTotals } from "@/features/fees/plan-view";
import { studentFees } from "@/features/fees/service";
import { getSettings } from "@/features/settings/service";
import { addDays, formatDate } from "@/lib/dates";
import { formatRupees } from "@/lib/money";
import { familyPage } from "@/server/family";
import { Empty, PageHead, Panel } from "@/ui/page";
import { Popup } from "@/ui/popup";

export const metadata: Metadata = { title: "Fees" };

export default async function ChildFees({ params }: PageProps<"/home/[child]/fees">) {
  const { db, actor, today, child, base } = await familyPage((await params).child);
  const [plans, academy] = await Promise.all([studentFees(db, actor, child.id, today), getSettings(db)]);
  return (
    <>
      <PageHead title="Fees" />
      {plans.length === 0 && <Panel><Empty title="No fees yet" /></Panel>}
      <div className="grid gap-5">
        {plans.map((plan) => {
          const next = payNext(openLines(plan.ledger, plan.checkingPaise), today);
          const most = plan.ledger.balancePaise - plan.checkingPaise;
          // An old refusal is no longer news.
          const claims = plan.claims.filter((claim) => claim.status === "waiting" || claim.claimedOn >= addDays(today, -30));
          return (
            <Panel
              key={plan.id} title={plan.title} flush
              side={next && academy.upiId && (
                <Popup label="Pay by UPI" title="Pay by UPI" look="main">
                  <PayByUpi planId={plan.id} academy={{ upiId: academy.upiId, name: academy.name }} note={`${child.admissionNo} fees`} suggestPaise={next.amountPaise} mostPaise={most} sample={academy.isSample} />
                </Popup>
              )}
            >
              {claims.map((claim) => (
                <p key={claim.id} className={claim.status === "waiting" ? "border-b border-line bg-due-wash px-4 py-3 text-due sm:px-5" : "border-b border-line bg-bad-wash px-4 py-3 text-bad sm:px-5"}>
                  {claim.status === "waiting"
                    ? <>The office is checking your UPI payment of {formatRupees(claim.amountPaise)} from {formatDate(claim.claimedOn)}. The receipt appears here after that.</>
                    : <>The office didn&apos;t accept your UPI payment of {formatRupees(claim.amountPaise)} from {formatDate(claim.claimedOn)}: {claim.rejectReason}</>}
                </p>
              ))}
              <PlanTotals plan={plan} />
              {plan.refunds.map((row) => (
                <p key={row.id} className="border-t border-line px-4 py-3 sm:px-5">
                  {row.paidOn ? `${formatRupees(row.amountPaise)} was paid back to you on ${formatDate(row.paidOn)}.` : `The academy will pay back ${formatRupees(row.amountPaise)} by ${formatDate(row.dueOn)}.`}
                </p>
              ))}
              {next && !academy.upiId && <p className="border-t border-line px-4 py-3 text-soft sm:px-5">Pay at the office. <Link href={`${base}/ask`} className="font-semibold text-pen hover:underline">Ask how</Link> if you can&apos;t come in.</p>}
              <div className="border-t border-line"><PlanLines plan={plan} /></div>
              {plan.payments.length > 0 && <div className="border-t border-line"><PlanReceipts plan={plan} base={`${base}/fees`} /></div>}
            </Panel>
          );
        })}
      </div>
      {academy.feePolicy && <p className="mt-5 max-w-prose text-sm whitespace-pre-line text-soft">{academy.feePolicy}</p>}
    </>
  );
}
