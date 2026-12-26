import { daysBetween, formatDate, formatDayShort, WEEKDAYS, weekdayOf } from "@/lib/dates";
import { count } from "@/lib/labels";
import { formatRupees } from "@/lib/money";
import type { Shown } from "./pictures";
import type { PublicBatch, PublicBranch, PublicCourse, PublicSite } from "./public";
import type { WeekTime } from "./week-times";

/* The website's sentences that depend on what the academy has entered. */

/** "A, B and C" */
export const list = (words: string[]) => (words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`);

const classNumber = (level: string) => Number(/^class\s+(\d+)$/i.exec(level.trim())?.[1] ?? NaN) || null;

/** "Class 10, 11 and 12", or "Class 8 to 12" when more than three follow each other. */
export function classRange(levels: string[]): string {
  const numbered = new Set<number>();
  const others = new Set<string>();
  for (const level of levels) {
    const number = classNumber(level);
    if (number === null) others.add(level.trim());
    else numbered.add(number);
  }
  const classes = [...numbered].sort((a, b) => a - b);
  const first = classes[0];
  const last = classes.at(-1)!;
  const range = classes.length > 3 && last - first === classes.length - 1;
  const named = [...others].sort();
  if (!classes.length) return list(named);
  if (range) return list([`Class ${first} to ${last}`, ...named]);
  return list([...classes.map((n, i) => (i ? String(n) : `Class ${n}`)), ...named]);
}

export function headline(site: PublicSite): string {
  if (site.headline.trim()) return site.headline.trim();
  const classes = classRange(site.courses.map((course) => course.classLevel));
  return classes ? `Coaching for ${classes}` : "Classroom coaching for students";
}

/** A batch size worth telling parents about. */
const SMALL_BATCH = 40;

export function lead(site: PublicSite): string {
  const biggest = Math.max(0, ...site.courses.flatMap((course) => course.batches.map((batch) => batch.seats)));
  const fees = [...new Set(site.courses.map((course) => course.feePaise))].sort((a, b) => a - b);
  if (!fees.length) return "Classes are held in the classroom. You follow attendance, marks and fees on your phone.";
  const size = biggest && biggest <= SMALL_BATCH ? `No batch has more than ${biggest} students. ` : "";
  const fee = fees.length > 1 ? `Courses start at ${formatRupees(fees[0])}` : `The course fee is ${formatRupees(fees[0])}`;
  return `${size}${fee}, and you follow attendance, marks and fees on your phone.`;
}

/** The towns, or the branches' own names when no town was written down. */
export function where(branches: PublicBranch[]): string {
  const towns = [...new Set(branches.map((branch) => branch.city.trim()).filter(Boolean))];
  return list(towns.length ? towns : branches.map((branch) => branch.name));
}

/** A branch's area and city, without what its name already says. */
export function placeOf({ name, area, city }: PublicBranch): string {
  return [area.trim(), city.trim()].filter((part) => part && !name.toLowerCase().includes(part.toLowerCase())).join(", ");
}

/** "4 to 5 pm", "11:30 am to 1 pm" */
export function hours(from: string, to: string): string {
  const say = (time: string) => {
    const [hour, minute] = time.split(":").map(Number);
    return { clock: `${hour % 12 || 12}${minute ? `:${String(minute).padStart(2, "0")}` : ""}`, half: hour < 12 ? "am" : "pm" };
  };
  const [start, end] = [say(from), say(to)];
  return `${start.clock}${start.half === end.half ? "" : ` ${start.half}`} to ${end.clock} ${end.half}`;
}

/** "7 am", "4 pm": a row of the week. */
export const hourName = (hour: number) => `${hour % 12 || 12} ${hour < 12 ? "am" : "pm"}`;

export const batchHours = (times: WeekTime[]) => times.map((time) => `${time.days}, ${hours(time.from, time.to)}`).join(". ");

/** A batch's days and hours, or that they aren't known yet. */
export const batchTime = (times: WeekTime[]) => batchHours(times) || "Days not fixed yet";

const DAY = /^(mon|tue|wed|thu|fri|sat|sun)[a-z]*$/i;

/** Rows of days and hours, with a key that lets the page mark today. Null when the text has no such shape. */
export function officeRows(text: string): { days: string; hours: string; key?: string }[] | null {
  const parts = text.split(/[;\n]/).map((part) => part.trim()).filter(Boolean).map((part) => /^([^,]+),\s*(.+)$/.exec(part));
  if (!parts.length || parts.some((part) => !part)) return null;
  return parts.map((part) => {
    const [, days, open] = part!;
    const ends = days.split(/\s+(?:to|-|–)\s+/i);
    const key = ends.length < 3 && ends.every((day) => DAY.test(day)) ? ends.map((day) => day.slice(0, 3).toLowerCase()).join("-") : undefined;
    return { days, hours: open, key };
  });
}

/** "Today", "Tomorrow", "Monday", and from a week away "Fri, 1 Jan". */
export function dayName(date: string, today: string): string {
  const days = daysBetween(today, date);
  if (days < 2) return days ? "Tomorrow" : "Today";
  return days < 7 ? WEEKDAYS[weekdayOf(date) - 1] : formatDayShort(date);
}

/** "Class 10 Evening, Main Road branch, 13 seats open" */
export function batchNote(batch: PublicBatch, { today, branches }: { today: string; branches: number }): string {
  return [
    batch.name,
    branches > 1 && batch.branchName,
    batch.startsOn > today && `starts on ${formatDate(batch.startsOn)}`,
    batch.open ? `${count(batch.open, "seat")} open` : "full now",
  ].filter(Boolean).join(", ");
}

/** The batch the website's pictures show: the first real one with a timetable, or an example until there is one. */
export function exampleOf(site: PublicSite, today: string): Shown {
  for (const course of site.courses) {
    const batch = course.batches.find((one) => one.times.length);
    if (batch) return { batch: batch.name, hours: batchHours(batch.times), subjects: course.teaches.split(",").map((subject) => subject.trim()).filter(Boolean), feePaise: course.feePaise, today };
  }
  return { batch: "Evening batch", hours: "Mon to Fri, 4 to 6 pm", subjects: [], feePaise: 24_000_00, today };
}

/** The menu's columns: one for each class, or three that share them. */
export function courseGroups(courses: PublicCourse[]): { label: string; courses: PublicCourse[] }[] {
  const levels = [...new Set(courses.map((course) => course.classLevel.trim()))]
    .sort((a, b) => (classNumber(a) ?? Infinity) - (classNumber(b) ?? Infinity) || a.localeCompare(b));
  const each = Math.max(1, Math.ceil(levels.length / 3));
  return Array.from({ length: Math.ceil(levels.length / each) }, (_, i) => levels.slice(i * each, (i + 1) * each)).map((column) => ({
    label: classRange(column),
    courses: column.flatMap((level) => courses.filter((course) => course.classLevel.trim() === level)),
  }));
}
