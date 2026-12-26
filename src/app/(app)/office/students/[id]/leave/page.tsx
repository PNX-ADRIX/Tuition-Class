import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSettings } from "@/features/settings/service";
import { leave } from "@/features/students/actions";
import { getStudent, lastDayProblem, leavingPreview } from "@/features/students/service";
import { addDays, formatDate, isDate } from "@/lib/dates";
import { formatRupees } from "@/lib/money";
import { idFrom, one, orNotFound, staffPage } from "@/server/session";
import { TextField } from "@/ui/fields";
import { Form, FormError, Submit } from "@/ui/form";
import { Facts, PageHead, Panel } from "@/ui/page";
import { DateFilter } from "@/ui/search";

export const metadata: Metadata = { title: "Leaving" };

export default async function LeavePage({ params, searchParams }: PageProps<"/office/students/[id]/leave">) {
  const { db, actor, today } = await staffPage("fees.adjust");
  const student = await orNotFound(getStudent(db, actor, idFrom((await params).id)));
  if (student.leftOn) redirect(`/office/students/${student.id}`);
  const asked = one((await searchParams).on);
  const leftOn = isDate(asked) ? asked : today;
  const problem = lastDayProblem(student.joinedOn, leftOn, today);
  const [plans, academy] = await Promise.all([problem ? [] : leavingPreview(db, actor, student.id, leftOn), getSettings(db)]);

  return (
    <>
      <PageHead title={`${student.name} is leaving`} note="Pick the last day first: the fee is worked out for the days used up to then." back={{ href: `/office/students/${student.id}`, label: student.name }} />
      <div className="mb-5"><DateFilter label="Last day" name="on" value={leftOn} /></div>
      {problem ? <p role="alert" className="max-w-3xl rounded-panel bg-bad-wash px-5 py-4 text-bad">{problem}</p> : (
        <div className="grid max-w-3xl gap-5">
          {plans.map((plan) => (
            <Panel key={plan.planId} title={plan.title}>
              <Facts items={[
                ["Fee used", `${formatRupees(plan.usedFeePaise)} up to ${formatDate(leftOn)}`], ["Other charges", plan.chargesPaise > 0 && formatRupees(plan.chargesPaise)], ["Paid so far", formatRupees(plan.paidPaise)],
              ].map(([name, value]) => [name, value || null])} />
              <p className="mt-4 border-t border-line pt-4 text-lg font-semibold">
                {plan.refundPaise > 0 ? `Pay back ${formatRupees(plan.refundPaise)} by ${formatDate(addDays(leftOn, academy.refundWithinDays))}`
                  : plan.stillOwedPaise > 0 ? `${formatRupees(plan.stillOwedPaise)} still to pay` : "Nothing left to pay either way"}
              </p>
            </Panel>
          ))}
          <Panel>
            <Form action={leave} send={{ studentId: student.id, leftOn }} className="grid gap-4">
              <FormError />
              <TextField name="reason" label="Why" placeholder="Family is moving to another city" />
              <p className="text-soft">{student.name}&apos;s own sign-in is switched off and their seat becomes free. The parent keeps theirs, to see receipts{plans.some((plan) => plan.refundPaise > 0) && " and the refund"}.</p>
              <Submit look="danger" className="justify-self-start">Mark as left on {formatDate(leftOn)}</Submit>
            </Form>
          </Panel>
        </div>
      )}
    </>
  );
}
