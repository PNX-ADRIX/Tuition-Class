import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ImportForm } from "@/features/import/import-form";
import { getSettings } from "@/features/settings/service";
import { can } from "@/lib/permissions";
import { staffPage } from "@/server/session";
import { PageHead } from "@/ui/page";

export const metadata: Metadata = { title: "Bring in a list" };

export default async function ImportPage() {
  const { db, actor } = await staffPage("admissions");
  if (!can(actor, "fees.adjust")) notFound();
  const academy = await getSettings(db);
  return (
    <>
      <div className="no-print"><PageHead title="Bring in a list" note="For students you already have on paper or in another system. Either every row is saved, or none is." back={{ href: "/office/students", label: "Students" }} /></div>
      <ImportForm academy={academy.name} />
    </>
  );
}
