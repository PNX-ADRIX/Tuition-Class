import type { Metadata } from "next";
import Link from "next/link";
import { listBatches } from "@/features/batches/service";
import { listBranches, timetableChoices } from "@/features/setup/service";
import { classHref, DayList } from "@/features/timetable/day-list";
import { LessonPopup } from "@/features/timetable/lesson-form";
import { classesBetween } from "@/features/timetable/service";
import { addDays, formatDayShort, formatTime, isDate, timeInIndia, weekdayOf } from "@/lib/dates";
import { can } from "@/lib/permissions";
import { one, staffPage } from "@/server/session";
import { LinkButton } from "@/ui/button";
import { cn } from "@/ui/cn";
import { Empty, PageHead, Panel } from "@/ui/page";
import { Filter } from "@/ui/search";

export const metadata: Metadata = { title: "Timetable" };

export default async function TimetablePage({ searchParams }: PageProps<"/office/timetable">) {
  const { db, actor, today } = await staffPage("batches.view");
  const query = await searchParams;
  const asked = one(query.week);
  const shown = isDate(asked) ? asked : today;
  const monday = addDays(shown, 1 - weekdayOf(shown));
  const [allBranches, batches, choices] = await Promise.all([
    actor.role === "owner" ? listBranches(db, actor) : [], listBatches(db, actor, { view: "running" }, today), timetableChoices(db, actor),
  ]);
  const branches = allBranches.filter((row) => row.active);
  const branch = branches.find((row) => String(row.id) === one(query.branch));
  const shownBatches = batches.filter((row) => !branch || row.branchId === branch.id);
  const batch = shownBatches.find((row) => String(row.id) === one(query.batch));
  const teacher = choices.teachers.find((row) => String(row.id) === one(query.teacher));
  const classes = await classesBetween(db, {
    from: monday, to: addDays(monday, 6), branchId: actor.role === "owner" ? branch?.id : actor.branchId ?? 0,
    teacherId: actor.role === "teacher" ? actor.id : teacher?.id, batchIds: batch ? [batch.id] : undefined,
  });
  const now = { today, time: timeInIndia() };
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i)).map((date) => ({ date, classes: classes.filter((day) => day.date === date) }));
  const link = (week: string) => `/office/timetable?${new URLSearchParams({ week, ...(branch && { branch: String(branch.id) }), ...(batch && { batch: String(batch.id) }), ...(teacher && { teacher: String(teacher.id) }) })}`;

  return (
    <>
      <PageHead title="Timetable" note={`${formatDayShort(monday)} to ${formatDayShort(addDays(monday, 6))}`}>
        {can(actor, "batches.edit") && batches.length > 0 && (
          <>
            <LessonPopup kind="extra" batches={batches} choices={choices} today={today} />
            <LessonPopup kind="weekly" batches={batches} choices={choices} today={today} />
          </>
        )}
      </PageHead>
      <div className="mb-5 flex flex-wrap items-center gap-2.5">
        <LinkButton href={link(addDays(monday, -7))} look="plain" size="sm">Week before</LinkButton>
        <LinkButton href={link(today)} look="plain" size="sm">This week</LinkButton>
        <LinkButton href={link(addDays(monday, 7))} look="plain" size="sm">Next week</LinkButton>
        {branches.length > 1 && <Filter label="Branch" name="branch" empty="All branches" options={branches.map((row) => ({ value: row.id, label: row.name }))} />}
        <Filter label="Batch" name="batch" empty="All batches" options={shownBatches.map((row) => ({ value: row.id, label: row.name }))} />
        {choices.teachers.length > 0 && <Filter label="Teacher" name="teacher" empty="All teachers" options={choices.teachers.map((row) => ({ value: row.id, label: row.name }))} />}
      </div>

      {classes.length === 0 ? (
        <Panel><Empty title="No classes this week">{can(actor, "batches.edit") && "Add a weekly class and it repeats until the batch ends."}</Empty></Panel>
      ) : (
        <>
          <div className="hidden grid-cols-7 overflow-hidden rounded-panel border border-line bg-sheet xl:grid">
            {days.map(({ date, classes: list }) => (
              <section key={date} className="min-w-0 border-l border-line first:border-l-0">
                <h2 className={cn("border-b border-line px-3 py-2.5 text-sm font-semibold", date === today ? "bg-pen text-white" : "text-soft")}>{formatDayShort(date)}</h2>
                <ul className="flex flex-col gap-1.5 p-1.5">
                  {list.map((day) => (
                    <li key={day.key}>
                      <Link href={classHref(day)} className={cn("block rounded-lg px-2 py-2 text-[13px] leading-snug transition-colors", day.status === "cancelled" ? "text-soft line-through hover:bg-paper" : "bg-pen-wash hover:bg-[#d9ddfc]")}>
                        <span className="block text-soft tabular-nums">{formatTime(day.startTime)}</span>
                        <span className="block font-semibold">{day.batchName}</span>
                        <span className="block">{day.subjectName}</span>
                        <span className="block truncate text-soft">{day.teacherName}</span>
                        {day.roomName && <span className="block truncate text-soft">{day.roomName}</span>}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
          <div className="grid gap-5 xl:hidden">
            {days.filter((day) => day.classes.length).map(({ date, classes: list }) => (
              <Panel key={date} title={date === today ? `Today, ${formatDayShort(date)}` : formatDayShort(date)} flush><DayList label={formatDayShort(date)} actor={actor} days={list} now={now} /></Panel>
            ))}
          </div>
        </>
      )}
    </>
  );
}
