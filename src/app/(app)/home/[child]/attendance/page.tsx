import type { Metadata } from "next";
import { AttendanceView } from "@/features/attendance/attendance-view";
import { attendanceFor } from "@/features/attendance/service";
import { addDays, addMonths, formatMonth, isDate } from "@/lib/dates";
import { familyPage } from "@/server/family";
import { one } from "@/server/session";
import { PageHead } from "@/ui/page";
import { DateFilter } from "@/ui/search";

export const metadata: Metadata = { title: "Attendance" };

export default async function ChildAttendance({ params, searchParams }: PageProps<"/home/[child]/attendance">) {
  const { db, actor, today, child } = await familyPage((await params).child);
  const asked = one((await searchParams).month);
  const month = isDate(`${asked}-01`) ? asked : today.slice(0, 7);
  const attendance = await attendanceFor(db, actor, child.id, { from: `${month}-01`, to: addDays(addMonths(`${month}-01`, 1), -1) });
  return (
    <>
      <PageHead title="Attendance"><DateFilter label="Month" name="month" type="month" value={month} /></PageHead>
      <AttendanceView {...attendance} empty={`Nothing marked in ${formatMonth(month)}`} />
    </>
  );
}
