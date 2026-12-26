import { and, asc, eq, gte, isNull, lte, or, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { batches, branches, courses, enrolments, slots, subjects } from "@/db/schema";
import { getSettings } from "@/features/settings/service";
import { classesBetween } from "@/features/timetable/service";
import { addDays } from "@/lib/dates";
import { publicResults, publicTeachers } from "./service";
import { weekTimes, type WeekTime } from "./week-times";

/* What anyone on the internet may read. Every field is named here one by one, so nothing else gets out by accident. */

export type PublicBatch = { id: number; name: string; branchId: number; branchName: string; startsOn: string; endsOn: string; seats: number; open: number; times: WeekTime[]; /** 1 is Monday. */ weekdays: number[]; /** Its classes in a week, the first day first. */ classes: PublicClass[] };
export type PublicClass = { weekday: number; from: string; to: string; subject: string };
export type PublicCourse = { id: number; name: string; classLevel: string; teaches: string; summary: string; months: number; feePaise: number; batches: PublicBatch[] };
export type PublicBranch = { id: number; name: string; area: string; city: string; phone: string };
export type NextClass = { date: string; from: string; to: string; subjectName: string; batchName: string; branchName: string; /** Seats still open in the batch. */ open: number };
export type PublicSite = {
  name: string; headline: string; about: string[]; phone: string; whatsapp: string; email: string; officeHours: string;
  paysByUpi: boolean; refundWithinDays: number; minimumAge: number | null; feePolicy: string[]; isSample: boolean;
  branches: PublicBranch[]; courses: PublicCourse[];
  teachers: Awaited<ReturnType<typeof publicTeachers>>; results: Awaited<ReturnType<typeof publicResults>>;
};

export async function publicSite(db: Db, today: string): Promise<PublicSite> {
  const [academy, places, offers, groups, weekly, teachers, results] = await Promise.all([
    getSettings(db), openBranches(db), shownCourses(db), shownBatches(db, today), weeklyClasses(db, today), publicTeachers(db), publicResults(db),
  ]);
  const { name, headline, phone, whatsapp, email, officeHours, refundWithinDays, minimumAge, isSample } = academy;
  return {
    name, headline, phone, whatsapp, email, officeHours, refundWithinDays, minimumAge, isSample, teachers, results, branches: places,
    about: paragraphs(academy.about), feePolicy: paragraphs(academy.feePolicy), paysByUpi: academy.upiId !== "",
    courses: offers.map((course) => ({
      ...course,
      batches: groups.filter((row) => row.courseId === course.id).map(({ batch }) => {
        const week = weekly.filter((c) => c.batchId === batch.id);
        return {
          ...batch, times: weekTimes(week), weekdays: [...new Set(week.map((c) => c.weekday))].sort(),
          classes: week.map(({ weekday, startTime, endTime, subject }) => ({ weekday, from: startTime, to: endTime, subject })),
        };
      }),
    })),
  };
}

/** Each batch's next class within a week, the soonest first. */
export async function nextClasses(db: Db, today: string, now: string): Promise<NextClass[]> {
  const shown = (await shownBatches(db, today)).map((row) => row.batch);
  const week = await classesBetween(db, { from: today, to: addDays(today, 7), batchIds: shown.map((batch) => batch.id) });
  const coming = week.filter((c) => c.status !== "cancelled" && (c.date > today || c.startTime > now));
  return shown.flatMap(({ id, name, branchName, open }) => {
    const next = coming.find((c) => c.batchId === id);
    return next ? [{ date: next.date, from: next.startTime, to: next.endTime, subjectName: next.subjectName, batchName: name, branchName, open }] : [];
  }).sort((a, b) => `${a.date} ${a.from}`.localeCompare(`${b.date} ${b.from}`));
}

/** The office leaves a line empty between two paragraphs. */
const paragraphs = (text: string) => text.split(/\n\s*\n/).map((part) => part.trim()).filter(Boolean);

/** The owner switches a course off, or keeps it off the website, without touching its batches. */
const offered = and(eq(courses.active, true), eq(courses.onWebsite, true));

export function openBranches(db: Db) {
  return db.select({ id: branches.id, name: branches.name, area: branches.area, city: branches.city, phone: branches.phone })
    .from(branches).where(eq(branches.active, true)).orderBy(asc(branches.name));
}

export function shownCourses(db: Db) {
  return db.select({
    id: courses.id, name: courses.name, classLevel: courses.classLevel, teaches: courses.teaches, summary: courses.summary, months: courses.months, feePaise: courses.feePaise,
  }).from(courses).where(offered).orderBy(asc(courses.name));
}

function shownBatches(db: Db, today: string) {
  return db.select({
    courseId: batches.courseId,
    batch: {
      id: batches.id, name: batches.name, branchId: batches.branchId, branchName: branches.name, startsOn: batches.startsOn, endsOn: batches.endsOn, seats: batches.seats,
      open: sql<number>`greatest(0, ${batches.seats} - (select count(*) from ${enrolments} where ${enrolments.batchId} = ${batches.id} and (${enrolments.leftOn} is null or ${enrolments.leftOn} > ${today})))`.mapWith(Number),
    },
  })
    .from(batches).innerJoin(branches, eq(branches.id, batches.branchId)).innerJoin(courses, eq(courses.id, batches.courseId))
    .where(and(gte(batches.endsOn, today), eq(branches.active, true), offered)).orderBy(asc(batches.name), asc(batches.id));
}

/** The weekly timetable as it stands today, or on the first day of a batch that hasn't started. */
function weeklyClasses(db: Db, today: string) {
  const day = sql`greatest(${batches.startsOn}, ${today}::date)`;
  return db.select({ batchId: slots.batchId, weekday: slots.weekday, startTime: slots.startTime, endTime: slots.endTime, subject: subjects.name })
    .from(slots).innerJoin(batches, eq(batches.id, slots.batchId)).innerJoin(subjects, eq(subjects.id, slots.subjectId))
    .where(and(lte(slots.fromDate, day), or(isNull(slots.toDate), gte(slots.toDate, day)))).orderBy(asc(slots.weekday), asc(slots.startTime));
}
