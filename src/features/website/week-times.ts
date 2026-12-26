import { WEEKDAYS } from "@/lib/dates";

export type WeekTime = { days: string; from: string; to: string };
type WeeklyClass = { weekday: number; startTime: string; endTime: string };

/** Turns a batch's weekly classes into the few lines a parent reads: "Mon, Wed and Fri", 07:00 to 09:00. */
export function weekTimes(classes: WeeklyClass[]): WeekTime[] {
  // Going through the week day by day also puts the lines in order: first day first, then earliest time.
  const lines = new Map<string, { weekdays: number[]; from: string; to: string }>();
  for (let weekday = 1; weekday <= 7; weekday++) {
    for (const { from, to } of stretches(classes.filter((c) => c.weekday === weekday))) {
      const line = lines.get(from + to) ?? { weekdays: [], from, to };
      line.weekdays.push(weekday);
      lines.set(from + to, line);
    }
  }
  return [...lines.values()].map(({ weekdays, from, to }) => ({ days: dayNames(weekdays), from, to }));
}

/** One day's classes, with those that follow each other or overlap joined. */
function stretches(day: WeeklyClass[]) {
  const list: { from: string; to: string }[] = [];
  for (const { startTime, endTime } of day.sort((a, b) => a.startTime.localeCompare(b.startTime))) {
    const last = list.at(-1);
    if (!last || startTime > last.to) list.push({ from: startTime, to: endTime });
    else if (endTime > last.to) last.to = endTime;
  }
  return list;
}

/** "Sat and Sun", "Mon, Wed and Fri", and from three days in a row "Mon to Fri". */
function dayNames(weekdays: number[]): string {
  const runs: number[][] = [];
  for (const weekday of weekdays) {
    const run = runs.at(-1);
    if (run?.at(-1) === weekday - 1) run.push(weekday);
    else runs.push([weekday]);
  }
  const names = runs.flatMap((run) => (run.length >= 3 ? `${short(run[0])} to ${short(run.at(-1)!)}` : run.map(short)));
  const last = names.pop();
  return names.length ? `${names.join(", ")} and ${last}` : `${last}`;
}

const short = (weekday: number) => WEEKDAYS[weekday - 1].slice(0, 3);
