import type { Metadata } from "next";
import { ResultsView } from "@/features/exams/results-view";
import { resultsFor, upcomingExams } from "@/features/exams/service";
import { StudentHead } from "@/features/students/student-head";
import { getStudent } from "@/features/students/service";
import { idFrom, orNotFound, staffPage } from "@/server/session";

export const metadata: Metadata = { title: "Marks" };

export default async function StudentMarksPage({ params }: PageProps<"/office/students/[id]/marks">) {
  const { db, actor, today } = await staffPage("students.view");
  const student = await orNotFound(getStudent(db, actor, idFrom((await params).id)));
  const [results, coming] = await Promise.all([resultsFor(db, actor, student.id), upcomingExams(db, actor, student.id, today)]);
  return <><StudentHead student={student} actor={actor} tab="marks" /><ResultsView results={results} coming={coming} /></>;
}
