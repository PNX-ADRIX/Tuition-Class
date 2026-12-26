import type { Metadata } from "next";
import Link from "next/link";
import { attendanceFor } from "@/features/attendance/service";
import { resultsFor, upcomingExams } from "@/features/exams/service";
import { ClassList } from "@/features/family/class-list";
import { childClasses } from "@/features/family/service";
import { openLines, payNext } from "@/features/fees/ledger";
import { studentFees } from "@/features/fees/service";
import { familyNotices } from "@/features/notices/service";
import { addDays, formatDate, formatDayShort, formatTime, timeInIndia } from "@/lib/dates";
import { formatRupees } from "@/lib/money";
import { familyPage } from "@/server/family";
import { Empty, Figure, PageHead, Panel } from "@/ui/page";
import { PhoneLink } from "@/ui/phone-link";

export const metadata: Metadata = { title: "Home" };

export default async function ChildHome({ params }: PageProps<"/home/[child]">) {
  const { db, actor, today, child, base } = await familyPage((await params).child);
  const [classes, plans, { summary }, results, tests, notices] = await Promise.all([
    childClasses(db, actor, child.id, { from: today, to: addDays(today, 7) }),
    studentFees(db, actor, child.id, today),
    attendanceFor(db, actor, child.id, { from: `${today.slice(0, 8)}01`, to: today }),
    resultsFor(db, actor, child.id),
    upcomingExams(db, actor, child.id, today),
    familyNotices(db, actor, 3),
  ]);
  const todays = classes.filter((day) => day.date === today);
  const time = timeInIndia();
  const next = classes.find((day) => day.status !== "cancelled" && (day.date > today || day.startTime > time));
  const pay = payNext(plans.flatMap((plan) => openLines(plan.ledger, plan.checkingPaise)), today);
  const checking = plans.reduce((total, plan) => total + plan.checkingPaise, 0);
  const back = plans.reduce((total, plan) => total + plan.ledger.refundDuePaise, 0);
  const settled = back > 0 ? `${formatRupees(back)} to come back to you` : plans.length ? "All paid" : "None";
  const [last] = results;
  const [test] = tests;

  return (
    <>
      <PageHead title={child.name} note={child.leftOn ? `Left on ${formatDate(child.leftOn)}` : child.batches.map((batch) => batch.name).join(", ") || child.classLevel} />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <div className="col-span-2 grid lg:col-span-1">
          <Figure
            href={`${base}/fees`} label={pay ? "Fees to pay" : "Fees"} value={pay ? formatRupees(pay.amountPaise) : settled} tone={pay && pay.dueOn < today ? "bad" : undefined}
            note={[pay && (pay.dueOn < today ? `Late since ${formatDate(pay.dueOn)}` : pay.dueOn === today ? "Due today" : `Due on ${formatDate(pay.dueOn)}`), checking > 0 && `${formatRupees(checking)} being checked`].filter(Boolean).join(", ") || undefined}
          />
        </div>
        <Figure href={`${base}/attendance`} label="Attendance" value={summary.percent === null ? "–" : `${summary.percent}%`} tone={summary.percent !== null && summary.percent < 75 ? "bad" : undefined} note={summary.percent === null ? "Nothing marked this month" : `This month, ${summary.absent} absent`} />
        <Figure href={`${base}/marks`} label="Last test" value={last ? (last.score === null ? "Absent" : `${last.score} of ${last.maxMarks}`) : "–"} note={last ? last.subjectName : "No marks yet"} />
      </div>

      <div className="grid gap-5">
        {!child.leftOn && (
          <Panel title="Today" flush side={<Link href={`${base}/timetable`} className="inline-flex min-h-8 items-center text-sm font-semibold text-pen hover:underline">Timetable</Link>}>
            {todays.length > 0 ? <ClassList list={todays} /> : (
              <Empty title="No classes today">{next && <>Next: {next.subjectName}, {formatDayShort(next.date)} at {formatTime(next.startTime)}</>}</Empty>
            )}
          </Panel>
        )}
        {test && (
          <Panel title="Next test">
            <p className="font-medium">{test.name}, {test.subjectName}</p>
            <p className="text-soft">{formatDate(test.heldOn)}, {test.maxMarks} marks</p>
          </Panel>
        )}
        {notices.length > 0 && (
          <Panel title="Notices" flush side={<Link href={`${base}/notices`} className="inline-flex min-h-8 items-center text-sm font-semibold text-pen hover:underline">All notices</Link>}>
            <ul>
              {notices.map((notice) => (
                <li key={notice.id} className="border-t border-line px-4 py-3.5 first:border-t-0 sm:px-5">
                  <p className="font-medium">{notice.title}</p>
                  <p className="mt-0.5 line-clamp-2 text-soft">{notice.body}</p>
                </li>
              ))}
            </ul>
          </Panel>
        )}
        <p className="text-soft">
          Something to ask? <Link href={`${base}/ask`} className="font-semibold text-pen hover:underline">Write to the office</Link>
          {child.branchPhone && <> or call {/^\d{10}$/.test(child.branchPhone) ? <PhoneLink phone={child.branchPhone} /> : child.branchPhone}</>}.
        </p>
      </div>
    </>
  );
}
