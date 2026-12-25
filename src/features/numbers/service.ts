import { and, between, count, eq, gte, isNotNull, isNull, sql, sum } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import type { Db } from "@/db/client";
import { ownBranch } from "@/db/filters";
import { attendance, batches, classes, enquiries, feePlans, payments, students, type AttendanceMark } from "@/db/schema";
import { summarise, type AttendanceSummary } from "@/features/attendance/service";
import { listBatches } from "@/features/batches/service";
import { enquiryCounts } from "@/features/enquiries/service";
import { planBalances } from "@/features/fees/service";
import { classesBetween } from "@/features/timetable/service";
import { addDays, addMonths } from "@/lib/dates";
import { can, requireBranch, requirePermission, type Actor } from "@/lib/permissions";

const MONTHS_SHOWN = 6;
const SOURCE_DAYS = 90;

/** What an owner or manager wants to know first, for one branch or all of theirs. */
export async function ownerNumbers(db: Db, actor: Actor, today: string, branchId?: number) {
  requirePermission(actor, "numbers");
  if (branchId !== undefined) requireBranch(actor, branchId);
  const here = (column: PgColumn) => and(ownBranch(actor, column), branchId === undefined ? undefined : eq(column, branchId));
  const monthStart = `${today.slice(0, 7)}-01`;

  const [money, people, marksToday, marks30, asked, day, running] = await Promise.all([
    moneyNumbers(db, actor, here, today, monthStart, branchId),
    db.select({
      current: sql<number>`count(*) filter (where ${students.leftOn} is null)`.mapWith(Number),
      joinedThisMonth: sql<number>`count(*) filter (where ${students.joinedOn} between ${monthStart} and ${today})`.mapWith(Number),
      leftThisMonth: sql<number>`count(*) filter (where ${students.leftOn} between ${monthStart} and ${today})`.mapWith(Number),
    }).from(students).where(here(students.branchId)),
    markCounts(db, here, today, today),
    markCounts(db, here, addDays(today, -29), today),
    enquiryNumbers(db, actor, here, today, monthStart),
    classesBetween(db, { from: today, to: today, branchId: branchId ?? (actor.role === "owner" ? undefined : actor.branchId ?? 0) }),
    listBatches(db, actor, { view: "running" }, today),
  ]);
  return {
    money, students: people[0], attendance: { today: marksToday, last30: marks30 }, enquiries: asked,
    classes: { today: day.length, held: day.filter((c) => c.status === "held").length, cancelled: day.filter((c) => c.status === "cancelled").length },
    batches: running.filter((batch) => branchId === undefined || batch.branchId === branchId)
      .map(({ id, name, taken, seats, branchName }) => ({ id, name, taken, seats, branchName })),
  };
}

type Scope = (column: PgColumn) => ReturnType<typeof and>;

async function moneyNumbers(db: Db, actor: Actor, here: Scope, today: string, monthStart: string, branchId?: number) {
  const firstMonth = addMonths(monthStart, 1 - MONTHS_SHOWN);
  const lastMonth = { from: addMonths(monthStart, -1), to: addMonths(today, -1) };
  const month = sql<string>`to_char(${payments.receivedOn}, 'YYYY-MM')`;
  const [byMonth, [now], plans] = await Promise.all([
    db.select({ month, paise: sum(payments.amountPaise).mapWith(Number) }).from(payments)
      .innerJoin(feePlans, eq(feePlans.id, payments.planId)).innerJoin(students, eq(students.id, feePlans.studentId))
      .where(and(here(students.branchId), isNull(payments.cancelledOn), between(payments.receivedOn, firstMonth, today))).groupBy(month),
    db.select({
      today: sql<number>`coalesce(sum(${payments.amountPaise}) filter (where ${payments.receivedOn} = ${today}), 0)`.mapWith(Number),
      lastMonthToDate: sql<number>`coalesce(sum(${payments.amountPaise}) filter (where ${payments.receivedOn} between ${lastMonth.from} and ${lastMonth.to}), 0)`.mapWith(Number),
    }).from(payments).innerJoin(feePlans, eq(feePlans.id, payments.planId)).innerJoin(students, eq(students.id, feePlans.studentId))
      .where(and(here(students.branchId), isNull(payments.cancelledOn), gte(payments.receivedOn, lastMonth.from))),
    planBalances(db, actor, { branchId }, today),
  ]);
  const paise = new Map(byMonth.map((row) => [row.month, row.paise]));
  const months = Array.from({ length: MONTHS_SHOWN }, (_, i) => addMonths(firstMonth, i).slice(0, 7)).map((key) => ({ month: key, paise: paise.get(key) ?? 0 }));
  const total = (key: "overduePaise" | "refundDuePaise" | "balancePaise") => plans.reduce((all, plan) => all + plan[key], 0);
  return {
    todayPaise: now.today, monthPaise: months[MONTHS_SHOWN - 1].paise, lastMonthToDatePaise: now.lastMonthToDate, months,
    overduePaise: total("overduePaise"), overdueStudents: new Set(plans.filter((plan) => plan.overduePaise > 0).map((plan) => plan.studentId)).size,
    balancePaise: total("balancePaise"), refundsDuePaise: total("refundDuePaise"),
  };
}

async function markCounts(db: Db, here: Scope, from: string, to: string): Promise<AttendanceSummary> {
  const rows = await db.select({ mark: attendance.mark, n: count() }).from(attendance)
    .innerJoin(classes, eq(classes.id, attendance.classId)).innerJoin(batches, eq(batches.id, classes.batchId))
    .where(and(here(batches.branchId), between(classes.onDate, from, to))).groupBy(attendance.mark);
  return summarise(rows.flatMap((row) => Array<AttendanceMark>(row.n).fill(row.mark)));
}

async function enquiryNumbers(db: Db, actor: Actor, here: Scope, today: string, monthStart: string) {
  const [counts, [month], [joined], sources] = await Promise.all([
    enquiryCounts(db, actor, today),
    db.select({ n: count() }).from(enquiries).where(and(here(enquiries.branchId), between(enquiries.createdOn, monthStart, today))),
    db.select({ n: count() }).from(enquiries).innerJoin(students, eq(students.id, enquiries.studentId))
      .where(and(here(enquiries.branchId), isNotNull(enquiries.studentId), between(students.joinedOn, monthStart, today))),
    db.select({ source: enquiries.source, total: count(), joined: sql<number>`count(*) filter (where ${enquiries.status} = 'joined')`.mapWith(Number) })
      .from(enquiries).where(and(here(enquiries.branchId), between(enquiries.createdOn, addDays(today, 1 - SOURCE_DAYS), today)))
      .groupBy(enquiries.source).orderBy(sql`count(*) desc`, enquiries.source),
  ]);
  return { due: counts.due, open: counts.open, newThisMonth: month.n, joinedThisMonth: joined.n, sources };
}

/** Classes from yesterday and today that are over but have no attendance. */
export async function classesToMark(db: Db, actor: Actor, now: { today: string; time: string }) {
  requirePermission(actor, "attendance.mark");
  const everyone = can(actor, "attendance.anyDay");
  const list = await classesBetween(db, {
    from: addDays(now.today, -1), to: now.today,
    ...(everyone ? (actor.role === "owner" ? {} : { branchId: actor.branchId ?? 0 }) : { teacherId: actor.id }),
  });
  return list.filter((c) => c.status === "planned" && (c.date < now.today || c.endTime <= now.time));
}
