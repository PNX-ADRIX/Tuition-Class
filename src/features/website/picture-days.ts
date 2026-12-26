import { addDays, addMonths, weekdayOf } from "@/lib/dates";
import { splitEvenly } from "@/lib/money";

/*
  The one made-up child in the website's pictures, worked out from a real batch and today's date. The phone and the three
  windows all read from here, so the next fee, the percentage and the last test say the same wherever they show.
*/

export type Slot = { weekdays: number[]; from: string | null; to: string | null };
export type Lesson = { subject: string; from: string | null; to: string | null };
type Mark = "present" | "late" | "absent";

/* ---------- The batch's hours ---------- */

const NAMES = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const DAY = `\\b(${NAMES.join("|")})(?:s|rs?|nes|ur)?(?:day)?s?\\b`;
const TO = "\\s*(?:to|-|–)\\s*";
const TIME = "(\\d{1,2})(?:[:.](\\d{2}))?\\s*";
const WORKDAYS = [1, 2, 3, 4, 5];

/** Reads "Mon to Fri, 4 to 5 pm. Sat, 10 am to 12 pm" back. Monday to Friday when no day is named, no times when there are none. */
export function readHours(hours: string): Slot[] {
  const slots = hours.replace(/([ap])\.m\.?/gi, "$1m").split(/[.;\n](?:\s+|$)/).flatMap((text): Slot[] => {
    const weekdays = weekdaysIn(text);
    const time = timeIn(text);
    return weekdays.length || time ? [{ weekdays: weekdays.length ? weekdays : WORKDAYS, from: time?.from ?? null, to: time?.to ?? null }] : [];
  });
  return slots.length ? slots : [{ weekdays: WORKDAYS, from: null, to: null }];
}

function weekdaysIn(text: string): number[] {
  if (/\b(every day|daily|all days)\b/i.test(text)) return [1, 2, 3, 4, 5, 6, 7];
  const found = new Set<number>();
  for (const [, first, last = first] of text.matchAll(new RegExp(`${DAY}(?:${TO}${DAY})?`, "gi"))) {
    const end = NAMES.indexOf(last.toLowerCase());
    for (let day = NAMES.indexOf(first.toLowerCase()); ; day = (day + 1) % 7) {
      found.add(day + 1);
      if (day === end) break;
    }
  }
  return [...found].sort();
}

function timeIn(text: string): { from: string; to: string } | null {
  const match = new RegExp(`${TIME}(am|pm)?${TO}${TIME}(am|pm)`, "i").exec(text);
  if (!match) return null;
  const [, hour, minute, half, endHour, endMinute, endHalf] = match;
  const clock = (h: string, m = "00", part: string) => `${String((Number(h) % 12) + (part.toLowerCase() === "pm" ? 12 : 0)).padStart(2, "0")}:${m}`;
  const to = clock(endHour, endMinute, endHalf);
  const from = clock(hour, minute, half ?? endHalf);
  // "11 to 1 pm" starts in the morning.
  return { from: from < to ? from : clock(hour, minute, "am"), to };
}

const weekdaysOf = (hours: string) => new Set(readHours(hours).flatMap((slot) => slot.weekdays));

/** The last class days up to a date, newest first. */
function daysUpTo(date: string, weekdays: Set<number>, count: number): string[] {
  const days: string[] = [];
  for (let day = date; days.length < count; day = addDays(day, -1)) if (weekdays.has(weekdayOf(day))) days.push(day);
  return days;
}

function dayFrom(date: string, weekdays: Set<number>): string {
  while (!weekdays.has(weekdayOf(date))) date = addDays(date, 1);
  return date;
}

/* ---------- The phone: today's classes ---------- */

const MOST_LESSONS = 4;
const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
const timeAt = (minute: number) => { const at = Math.round(minute / 5) * 5; return `${String(Math.floor(at / 60)).padStart(2, "0")}:${String(at % 60).padStart(2, "0")}`; };

/** Today's classes, or those of the next day that has any. The subjects share the batch's time, an hour or more each. */
export function nextLessons(today: string, hours: string, subjects: string[]): { date: string; lessons: Lesson[] } {
  const date = dayFrom(today, weekdaysOf(hours));
  const lessons: Lesson[] = [];
  for (const { from, to } of readHours(hours).filter((slot) => slot.weekdays.includes(weekdayOf(date)))) {
    if (!from || !to) { lessons.push(...subjects.slice(0, 3).map((subject) => ({ subject, from, to }))); continue; }
    const start = minutes(from);
    const length = minutes(to) - start;
    const parts = Math.max(1, Math.min(Math.floor(length / 60), subjects.length, MOST_LESSONS - lessons.length));
    for (let i = 0; i < parts; i++) {
      lessons.push({ subject: subjects[lessons.length % subjects.length], from: timeAt(start + (length * i) / parts), to: timeAt(start + (length * (i + 1)) / parts) });
    }
  }
  return { date, lessons: lessons.slice(0, MOST_LESSONS) };
}

/* ---------- Attendance ---------- */

const ROWS: Mark[] = ["present", "late", "present", "absent", "present"];

/** This month up to yesterday, once five of its class days are over. Before that, the month that just ended. */
export function exampleAttendance(today: string, hours: string, subjects: string[]) {
  const weekdays = weekdaysOf(hours);
  const first = `${today.slice(0, 7)}-01`;
  const held = (from: string, to: string) => { let count = 0; for (let day = from; day <= to; day = addDays(day, 1)) if (weekdays.has(weekdayOf(day))) count++; return count; };
  const started = held(first, addDays(today, -1)) >= ROWS.length;
  const [from, to] = started ? [first, addDays(today, -1)] : [addMonths(first, -1), addDays(first, -1)];
  const classes = held(from, to);
  const absent = 1;
  const leave = classes >= 12 ? 1 : 0;
  const came = classes - absent - leave;
  return {
    month: from.slice(0, 7), came, late: 1, absent, leave, percent: Math.round((came / (came + absent)) * 100),
    days: daysUpTo(to, weekdays, ROWS.length).map((date, i) => {
      const subject = subjects[(subjects.length * ROWS.length - 1 - i) % subjects.length];
      return { date, subject, topic: topicOf(subject, Math.floor(i / subjects.length)), mark: ROWS[i] };
    }),
  };
}

/** Short topics that belong to school classes and entrance exams alike. */
const TOPICS: [RegExp, string[]][] = [
  [/math/i, ["Quadratic equations", "Trigonometry", "Probability", "Coordinate geometry"]],
  [/physics/i, ["Light and lenses", "Work and energy", "Current electricity", "Laws of motion"]],
  [/chem/i, ["Acids and bases", "Carbon compounds", "Chemical bonding", "Metals and non-metals"]],
  [/bio|botany|zoology/i, ["Genetics", "Cell structure", "Human physiology", "Plant kingdom"]],
  [/social|history|geography|civics|politic/i, ["Map work", "Sources and dates", "The Constitution", "Resources"]],
  [/computer|informatics|coding/i, ["Loops", "Lists and tables", "Networks", "Databases"]],
  [/science/i, ["Chemical reactions", "Life processes", "Electricity", "Heredity"]],
  [/english|hindi|marathi|sanskrit/i, ["Letter writing", "Reading practice", "Grammar", "Essay writing"]],
  [/account|commerce/i, ["Balance sheet", "Journal entries", "Cash book", "Depreciation"]],
  [/econom/i, ["Demand and supply", "National income", "Money and banking", "Trade"]],
  [/reason|aptitude|mental/i, ["Number series", "Coding and decoding", "Directions", "Analogies"]],
];
const ANY_TOPIC = ["Practice questions", "New chapter", "Revision", "Class test"];

function topicOf(subject: string, time: number): string {
  const list = TOPICS.find(([name]) => name.test(subject))?.[1] ?? ANY_TOPIC;
  return list[time % list.length];
}

/* ---------- Tests ---------- */

const OUT_OF = 50;
/** The child's marks and the batch average. One test is a little under it, as real ones are. */
const RESULTS = [[41, 34.2], [38, 35.6], [33, 34.8], [44, 36.1]];

export function exampleTests(today: string, hours: string, subjects: string[]) {
  const weekdays = weekdaysOf(hours);
  return {
    past: RESULTS.map(([score, average], i) => ({
      name: `Unit test ${RESULTS.length - i}`, subject: subjects[i % subjects.length], score, average, outOf: OUT_OF, date: daysUpTo(addDays(today, -9 - 23 * i), weekdays, 1)[0],
    })),
    coming: { name: `Unit test ${RESULTS.length + 1}`, subject: subjects[1 % subjects.length], outOf: OUT_OF, date: dayFrom(addDays(today, 9), weekdays) },
  };
}

/* ---------- Fees ---------- */

/** Four instalments due on the 5th: the last two are paid, the next one is due, one comes later. */
export function exampleFees(today: string, feePaise: number) {
  const fifth = `${today.slice(0, 7)}-05`;
  const lastDue = fifth <= today ? fifth : addMonths(fifth, -1);
  const standings = ["paid", "paid", "next", "later"] as const;
  const lines = splitEvenly(feePaise, standings.length).map((amountPaise, i) => ({ dueOn: addMonths(lastDue, i - 1), amountPaise, standing: standings[i] }));
  const paidPaise = lines[0].amountPaise + lines[1].amountPaise;
  return { lines, paidPaise, balancePaise: feePaise - paidPaise, next: lines[2], receipt: { number: "0148", date: addDays(lastDue, -1), amountPaise: lines[1].amountPaise } };
}
