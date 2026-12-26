import type { PublicCourse } from "./public";

/** One class of the week, as the website's table shows it. `hour` is the row it stands in. */
export type WeekSlot = { courseId: number; weekday: number; hour: number; from: string; to: string; subject: string; batchName: string; branchName: string };
export type Subject = { name: string; symbol: string };
export type Week = { /** The rows: every hour in which a class starts. */ hours: number[]; subjects: Subject[]; slots: WeekSlot[] };

/** The academy's week as a table: a column for each day and a row for each hour in which something starts. */
export function weekOf(courses: PublicCourse[]): Week {
  const slots = courses.flatMap((course) => course.batches.flatMap((batch) => batch.classes.map(({ weekday, from, to, subject }) => (
    { courseId: course.id, weekday, hour: Number(from.slice(0, 2)), from, to, subject, batchName: batch.name, branchName: batch.branchName }
  )))).sort((a, b) => a.weekday - b.weekday || a.from.localeCompare(b.from));
  // By name, so a subject keeps its place and with it its colour when the timetable changes.
  const names = [...new Set(slots.map((slot) => slot.subject))].sort((a, b) => a.localeCompare(b));
  return {
    hours: [...new Set(slots.map((slot) => slot.hour))].sort((a, b) => a - b),
    subjects: [...symbolsFor(names)].map(([name, symbol]) => ({ name, symbol })),
    slots,
  };
}

/** A symbol for each subject, written as an element is: Maths is Ma, Physics is Ph. The next one that starts the same takes its next free letter. */
export function symbolsFor(names: string[]): Map<string, string> {
  const taken = new Set<string>();
  return new Map(names.map((name): [string, string] => {
    const [first = name.slice(0, 1), ...rest] = name.match(/\p{L}/gu) ?? [];
    const pairs = rest.map((letter) => first.toUpperCase() + letter.toLowerCase());
    const numbered = Array.from({ length: names.length }, (_, i) => `${first.toUpperCase()}${i + 1}`);
    const symbol = [...pairs, first.toUpperCase(), ...numbered].find((one) => !taken.has(one))!;
    taken.add(symbol);
    return [name, symbol];
  }));
}
