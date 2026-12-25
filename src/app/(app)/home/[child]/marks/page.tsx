import type { Metadata } from "next";
import { ResultsView } from "@/features/exams/results-view";
import { resultsFor, upcomingExams } from "@/features/exams/service";
import { familyPage } from "@/server/family";
import { PageHead } from "@/ui/page";

export const metadata: Metadata = { title: "Marks" };

export default async function ChildMarks({ params }: PageProps<"/home/[child]/marks">) {
  const { db, actor, today, child } = await familyPage((await params).child);
  const [results, coming] = await Promise.all([resultsFor(db, actor, child.id), upcomingExams(db, actor, child.id, today)]);
  return <><PageHead title="Marks" /><ResultsView results={results} coming={coming} /></>;
}
