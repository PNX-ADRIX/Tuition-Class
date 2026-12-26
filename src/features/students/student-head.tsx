import type { ReactNode } from "react";
import { formatDate } from "@/lib/dates";
import type { Actor } from "@/lib/permissions";
import { Badge, PageHead, Tabs } from "@/ui/page";
import { studentTabs, type StudentTab } from "./access";

type Student = { id: number; name: string; admissionNo: string; classLevel: string; branchName: string; leftOn: string | null };
const TAB_NAMES: Record<StudentTab, string> = { details: "Details", attendance: "Attendance", marks: "Marks", fees: "Fees" };

/** The top of every page about one student. */
export function StudentHead({ student, actor, tab, children }: { student: Student; actor: Actor; tab: StudentTab; children?: ReactNode }) {
  const base = `/office/students/${student.id}`;
  const tabs = studentTabs(actor);
  return (
    <>
      <PageHead
        title={<span className="flex flex-wrap items-center gap-3">{student.name}{student.leftOn && <Badge>Left on {formatDate(student.leftOn)}</Badge>}</span>}
        note={`${student.admissionNo}, ${student.classLevel}, ${student.branchName}`} back={{ href: "/office/students", label: "Students" }}
      >
        {children}
      </PageHead>
      {tabs.length > 1 && <Tabs label="Student" items={tabs.map((key) => ({ href: key === "details" ? base : `${base}/${key}`, label: TAB_NAMES[key], active: key === tab }))} />}
    </>
  );
}
