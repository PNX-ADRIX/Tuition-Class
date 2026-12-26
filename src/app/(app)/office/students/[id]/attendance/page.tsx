import type { Metadata } from "next";
import { AttendanceView } from "@/features/attendance/attendance-view";
import { attendanceFor } from "@/features/attendance/service";
import { StudentHead } from "@/features/students/student-head";
import { getStudent } from "@/features/students/service";
import { addDays, addMonths, formatMonth, isDate } from "@/lib/dates";
import { idFrom, one, orNotFound, staffPage } from "@/server/session";
import { DateFilter } from "@/ui/search";

export const metadata: Metadata = { title: "Attendance" };

export default async function StudentAttendancePage({ params, searchParams }: PageProps<"/office/students/[id]/attendance">) {
  const { db, actor, today } = await staffPage("attendance.mark");
  const student = await orNotFound(getStudent(db, actor, idFrom((await params).id)));
  const asked = one((await searchParams).month);
  const month = isDate(`${asked}-01`) ? asked : today.slice(0, 7);
  const from = `${month}-01`;
  const attendance = await attendanceFor(db, actor, student.id, { from, to: addDays(addMonths(from, 1), -1) });
  return (
    <>
      <StudentHead student={student} actor={actor} tab="attendance" />
      <div className="mb-5"><DateFilter label="Month" name="month" type="month" value={month} /></div>
      <AttendanceView {...attendance} empty={`Nothing marked in ${formatMonth(month)}`} />
    </>
  );
}
