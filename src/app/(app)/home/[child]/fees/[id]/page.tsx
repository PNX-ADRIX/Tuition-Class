import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Receipt } from "@/features/fees/receipt";
import { getReceipt, studentFees } from "@/features/fees/service";
import { getSettings } from "@/features/settings/service";
import { familyPage } from "@/server/family";
import { idFrom, orNotFound } from "@/server/session";
import { PageHead } from "@/ui/page";
import { PrintButton } from "@/ui/print";

export const metadata: Metadata = { title: "Receipt" };

export default async function ChildReceipt({ params }: PageProps<"/home/[child]/fees/[id]">) {
  const { child: address, id } = await params;
  const { db, actor, today, child, base } = await familyPage(address);
  const receipt = await orNotFound(getReceipt(db, actor, idFrom(id)));
  if (receipt.studentId !== child.id) notFound();
  const [academy, plans] = await Promise.all([getSettings(db), studentFees(db, actor, child.id, today)]);
  return (
    <>
      <div className="no-print">
        <PageHead title={`Receipt ${receipt.receiptNo}`} back={{ href: `${base}/fees`, label: "Fees" }}><PrintButton /></PageHead>
      </div>
      <Receipt receipt={receipt} academy={academy} balancePaise={plans.find((plan) => plan.id === receipt.planId)?.ledger.balancePaise ?? null} today={today} />
    </>
  );
}
