import type { Metadata } from "next";
import { ClassList } from "@/features/family/class-list";
import { childClasses } from "@/features/family/service";
import { addDays, formatDayShort, isDate, weekdayOf } from "@/lib/dates";
import { familyPage } from "@/server/family";
import { one } from "@/server/session";
import { LinkButton } from "@/ui/button";
import { Empty, PageHead, Panel } from "@/ui/page";

export const metadata: Metadata = { title: "Timetable" };

export default async function ChildTimetable({ params, searchParams }: PageProps<"/home/[child]/timetable">) {
  const { db, actor, today, child, base } = await familyPage((await params).child);
  const asked = one((await searchParams).week);
  const shown = isDate(asked) ? asked : today;
  const monday = addDays(shown, 1 - weekdayOf(shown));
  const sunday = addDays(monday, 6);
  const classes = await childClasses(db, actor, child.id, { from: monday, to: sunday });
  const dates = [...new Set(classes.map((day) => day.date))];
  const here = monday <= today && today <= sunday;
  const link = (week: string) => `${base}/timetable?week=${week}`;
  return (
    <>
      <PageHead title="Timetable" note={`${formatDayShort(monday)} to ${formatDayShort(sunday)}`} />
      <div className="mb-5 flex gap-2.5">
        <LinkButton href={link(addDays(monday, -7))} look="plain" size="sm">Week before</LinkButton>
        {!here && <LinkButton href={`${base}/timetable`} look="plain" size="sm">This week</LinkButton>}
        <LinkButton href={link(addDays(monday, 7))} look="plain" size="sm">Next week</LinkButton>
      </div>
      {dates.length === 0 && <Panel><Empty title={here ? "No classes this week" : "No classes in this week"} /></Panel>}
      <div className="grid gap-4">
        {dates.map((date) => (
          <Panel key={date} title={date === today ? `Today, ${formatDayShort(date)}` : formatDayShort(date)} flush><ClassList list={classes.filter((day) => day.date === date)} /></Panel>
        ))}
      </div>
    </>
  );
}
