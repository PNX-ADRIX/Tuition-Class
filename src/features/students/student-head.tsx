import type { ReactNode } from "react";
import { formatDate } from "@/lib/dates";
import { can, type Actor } from "@/lib/permissions";
import { Badge, PageHead, Tabs } from "@/ui/page";

type Student = { id: number; name: string; admissionNo: string; classLevel: string; branchName: string; leftOn: string | null };
type Tab = "details" | "attendance" | "marks" | "fees";

/** The top of every page about one student. */
export function StudentHead({ student, actor, tab, children }: { student: Student; actor: Actor; tab: Tab; children?: ReactNode }) {
  const base = `/office/students/${student.id}`;
  const tabs: [Tab, string, string][] = [
    ["details", "Details", base], ["attendance", "Attendance", `${base}/attendance`], ["marks", "Marks", `${base}/marks`],
    ...(can(actor, "fees.view") ? [["fees", "Fees", `${base}/fees`] as [Tab, string, string]] : []),
  ];
  return (
    <>
      <PageHead
        title={<span className="flex flex-wrap items-center gap-3">{student.name}{student.leftOn && <Badge>Left on {formatDate(student.leftOn)}</Badge>}</span>}
        note={`${student.admissionNo}, ${student.classLevel}, ${student.branchName}`} back={{ href: "/office/students", label: "Students" }}
      >
        {children}
      </PageHead>
      <Tabs label="Student" items={tabs.map(([key, label, href]) => ({ href, label, active: key === tab }))} />
    </>
  );
}
