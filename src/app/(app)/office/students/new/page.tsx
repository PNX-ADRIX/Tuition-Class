import type { Metadata } from "next";
import { openBatches } from "@/features/batches/service";
import { getEnquiry } from "@/features/enquiries/service";
import { getSettings } from "@/features/settings/service";
import { AdmissionForm } from "@/features/students/admission-form";
import { can } from "@/lib/permissions";
import { idFrom, one, orNotFound, staffPage } from "@/server/session";
import { LinkButton } from "@/ui/button";
import { PageHead } from "@/ui/page";

export const metadata: Metadata = { title: "Admit student" };

export default async function AdmitPage({ searchParams }: PageProps<"/office/students/new">) {
  const { db, actor, today } = await staffPage("admissions");
  const asked = one((await searchParams).enquiry);
  const [enquiry, batches, academy] = await Promise.all([
    asked ? orNotFound(getEnquiry(db, actor, idFrom(asked))) : null, openBatches(db, actor, today), getSettings(db),
  ]);
  const several = new Set(batches.map((batch) => batch.branchId)).size > 1;
  return (
    <>
      <PageHead title="Admit student" back={enquiry ? { href: `/office/enquiries/${enquiry.id}`, label: enquiry.studentName } : { href: "/office/students", label: "Students" }}>
        {!enquiry && can(actor, "fees.adjust") && <LinkButton href="/office/students/import" look="plain">Bring in a list</LinkButton>}
      </PageHead>
      <AdmissionForm
        key={asked} today={today} canDiscount={can(actor, "fees.adjust")} minimumAge={academy.minimumAge} academy={{ name: academy.name, phone: academy.phone, isSample: academy.isSample }}
        batches={batches.map((batch) => ({ ...batch, name: several ? `${batch.name} (${batch.branchName})` : batch.name }))}
        enquiry={enquiry && { id: enquiry.id, studentName: enquiry.studentName, parentName: enquiry.parentName, phone: enquiry.phone, classLevel: enquiry.classLevel, courseId: enquiry.courseId, joined: enquiry.status === "joined" }}
      />
    </>
  );
}
