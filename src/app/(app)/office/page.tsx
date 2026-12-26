import { ArrowRight } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { enquiryCounts } from "@/features/enquiries/service";
import { examStage, listExams } from "@/features/exams/service";
import { waitingClaims } from "@/features/fees/claims";
import { feesDue } from "@/features/fees/service";
import { countWaiting } from "@/features/messages/service";
import { classesToMark, ownerNumbers } from "@/features/numbers/service";
import { listQuestions } from "@/features/questions/service";
import { listBranches } from "@/features/setup/service";
import { DayList } from "@/features/timetable/day-list";
import { classesBetween } from "@/features/timetable/service";
import { addDays, addMonths, formatDate, formatMonth, timeInIndia, weekdayOf, WEEKDAYS } from "@/lib/dates";
import { count, SOURCE_NAMES } from "@/lib/labels";
import { formatRupees } from "@/lib/money";
import { can } from "@/lib/permissions";
import { one, staffPage } from "@/server/session";
import { Bars } from "@/ui/bars";
import { Empty, Figure, PageHead, Panel } from "@/ui/page";
import { Filter } from "@/ui/search";

export const metadata: Metadata = { title: "Today" };

export default async function TodayPage({ searchParams }: PageProps<"/office">) {
  const { db, actor, today } = await staffPage();
  const now = { today, time: timeInIndia() };
  const may = (permission: Parameters<typeof can>[1]) => can(actor, permission);
  const branches = actor.role === "owner" ? (await listBranches(db, actor)).filter((branch) => branch.active) : [];
  const picked = one((await searchParams).branch);
  const branchId = branches.find((branch) => String(branch.id) === picked)?.id;

  const [numbers, unmarked, classes, enquiries, claims, refunds, questions, messages, tests] = await Promise.all([
    may("numbers") ? ownerNumbers(db, actor, today, branchId) : null,
    may("attendance.mark") ? classesToMark(db, actor, now) : [],
    may("batches.view") ? classesBetween(db, {
      from: today, to: today, teacherId: actor.role === "teacher" ? actor.id : undefined, branchId: actor.role === "owner" ? branchId : actor.branchId ?? 0,
    }) : [],
    may("enquiries") ? enquiryCounts(db, actor, today) : null,
    may("fees.collect") ? waitingClaims(db, actor) : [],
    may("fees.adjust") ? feesDue(db, actor, { view: "refunds" }, today) : [],
    may("questions") ? listQuestions(db, actor, "open") : [],
    may("messages") ? countWaiting(db, actor) : 0,
    may("tests") ? listExams(db, actor) : [],
  ]);
  const early = unmarked.filter((day) => day.date < today);
  const withoutMarks = tests.filter((test) => examStage(test, today) === "missing");

  const todo: [number, string, string][] = [
    [unmarked.length, `${count(unmarked.length, "class", "classes")} without attendance`, early.length ? "#unmarked" : "#classes"],
    [enquiries?.due ?? 0, `${count(enquiries?.due ?? 0, "enquiry", "enquiries")} to call`, "/office/enquiries"],
    [claims.length, `${count(claims.length, "UPI payment")} to check against the bank`, "/office/fees/claims"],
    [refunds.length, `${count(refunds.length, "refund")} to pay`, "/office/fees?view=refunds"],
    [questions.length, `${count(questions.length, "question")} from families`, "/office/questions"],
    [messages, `${count(messages, "WhatsApp message")} to send`, "/office/messages"],
    [withoutMarks.length, `${count(withoutMarks.length, "test")} waiting for marks`, "/office/tests"],
  ];
  const waiting = todo.filter(([n]) => n > 0);

  return (
    <>
      <PageHead title={`${WEEKDAYS[weekdayOf(today) - 1]}, ${formatDate(today).replace(/ \d+$/, "")}`}>
        {branches.length > 1 && <Filter label="Branch" name="branch" empty="All branches" options={branches.map((branch) => ({ value: branch.id, label: branch.name }))} />}
      </PageHead>

      {numbers && (
        <div className="mb-5 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <Figure label="Collected today" value={formatRupees(numbers.money.todayPaise)} note={`${formatRupees(numbers.money.monthPaise)} this month`} href={`/office/fees/collected?from=${today.slice(0, 7)}-01&to=${today}`} />
          <Figure label="Overdue fees" value={formatRupees(numbers.money.overduePaise)} note={`from ${count(numbers.money.overdueStudents, "student")}`} href="/office/fees" tone={numbers.money.overduePaise ? "bad" : undefined} />
          <Figure label="Students" value={numbers.students.current} note={`${numbers.students.joinedThisMonth} joined and ${numbers.students.leftThisMonth} left this month`} href="/office/students" />
          <Figure label="Attendance" value={numbers.attendance.last30.percent === null ? "–" : `${numbers.attendance.last30.percent}%`} note="in the last 30 days" href="/office/timetable" />
        </div>
      )}

      <div className={numbers ? "grid items-start gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]" : "grid gap-5"}>
        <div className="grid min-w-0 gap-5">
          <Panel title="To do" flush>
            {waiting.length === 0 ? <Empty title="Nothing is waiting" /> : (
              <ul className="divide-y divide-line">
                {waiting.map(([, text, href]) => (
                  <li key={href}>
                    <Link href={href} className="group flex min-h-12 items-center justify-between gap-4 px-4 py-2.5 font-medium hover:bg-paper/60 sm:px-5">
                      {text}<ArrowRight size={18} className="shrink-0 text-soft transition-transform group-hover:translate-x-0.5" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          {early.length > 0 && (
            <div id="unmarked"><Panel title="Not marked yesterday" flush><DayList label="Classes not marked yesterday" actor={actor} days={early} now={now} /></Panel></div>
          )}
          {may("batches.view") && (
            <div id="classes">
              <Panel title={actor.role === "teacher" ? "Your classes today" : "Classes today"} flush>
                {classes.length ? <DayList label="Classes today" actor={actor} days={classes} now={now} /> : <Empty title="No classes today" />}
              </Panel>
            </div>
          )}
        </div>

        {numbers && (
          <div className="grid min-w-0 gap-5">
            <Panel title="Fees collected" note={`${formatRupees(numbers.money.lastMonthToDatePaise)} by this day last month`}>
              <Bars label="Fees collected each month" heads={["Month", "Collected"]} rows={numbers.money.months.map(({ month, paise }) => ({
                key: month, label: formatMonth(month).split(" ")[0], value: paise, shown: formatRupees(paise),
                href: `/office/fees/collected?from=${month}-01&to=${month === today.slice(0, 7) ? today : addDays(addMonths(`${month}-01`, 1), -1)}`,
              }))} />
            </Panel>
            {numbers.enquiries.sources.length > 0 && (
              <Panel title="Where enquiries come from" note={`${count(numbers.enquiries.newThisMonth, "enquiry", "enquiries")} this month. The list covers 90 days.`}>
                <Bars label="Enquiries by source" heads={["Source", "Enquiries"]} rows={numbers.enquiries.sources.map((row) => ({
                  key: row.source, label: SOURCE_NAMES[row.source], value: row.total, shown: row.total, note: `${row.joined} joined`,
                }))} />
              </Panel>
            )}
            {numbers.batches.length > 0 && (
              <Panel title="Seats taken">
                <Bars label="Seats taken in each batch" heads={["Batch", "Seats taken"]} rows={numbers.batches.map((batch) => ({
                  key: batch.id, label: batch.name, value: batch.taken, limit: batch.seats, shown: batch.taken, note: `of ${batch.seats}`, href: `/office/batches/${batch.id}`,
                }))} />
              </Panel>
            )}
          </div>
        )}
      </div>
    </>
  );
}
