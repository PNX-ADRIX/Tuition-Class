import { eq, isNull } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { classes, feePlans, instalments, payments, ROLES, students, subjects, users } from "@/db/schema";
import { enquiryCounts } from "@/features/enquiries/service";
import { waitingClaims } from "@/features/fees/claims";
import { feesDue } from "@/features/fees/service";
import { countWaiting } from "@/features/messages/service";
import { classesToMark, ownerNumbers } from "@/features/numbers/service";
import { listQuestions } from "@/features/questions/service";
import { getSettings } from "@/features/settings/service";
import { classesBetween } from "@/features/timetable/service";
import { signIn } from "@/lib/auth/service";
import { addDays, overlaps } from "@/lib/dates";
import type { Actor } from "@/lib/permissions";
import { fillSample, SAMPLE_PASSWORD } from "../../scripts/sample-data";
import { testDb } from "../helpers/db";
import { addPerson } from "../helpers/people";

const TODAY = "2026-12-25";

describe("the sample academy", () => {
  let db: Db;
  let owner: Actor;
  beforeAll(async () => {
    db = await testDb();
    await fillSample(db, TODAY);
    const [row] = await db.select().from(users).where(eq(users.role, "owner"));
    owner = { id: row.id, role: row.role, name: row.name, branchId: row.branchId };
  });

  it("never goes into a database that already has people in it", async () => {
    const real = await testDb();
    await addPerson(real, "owner");
    await expect(fillSample(real, TODAY)).rejects.toThrow("already has people");
    expect(await real.select().from(students)).toEqual([]);
    expect((await getSettings(real)).isSample).toBe(false);
  });

  it("is marked as a sample, so nothing is sent to anyone", async () => {
    expect((await getSettings(db)).isSample).toBe(true);
  });

  it("has someone in every role who can sign in straight away", async () => {
    for (const role of ROLES) {
      const [person] = await db.select().from(users).where(eq(users.role, role)).orderBy(users.id).limit(1);
      const session = await signIn(db, { login: person.loginId, password: SAMPLE_PASSWORD });
      expect(session).toMatchObject({ role, mustChangePassword: false });
    }
  });

  it("has no teacher, room or batch in two places at once", async () => {
    const week = await classesBetween(db, { from: TODAY, to: addDays(TODAY, 6) });
    expect(week.length).toBeGreaterThan(20);
    for (const a of week) {
      for (const b of week) {
        if (a.key >= b.key || a.date !== b.date || !overlaps(a.startTime, a.endTime, b.startTime, b.endTime)) continue;
        expect([a.teacherId === b.teacherId, a.roomId === b.roomId, a.batchId === b.batchId], `${a.date} ${a.key} ${b.key}`).toEqual([false, false, false]);
      }
    }
  });

  it("says what was taught in every class that was held, and never a topic from two subjects", async () => {
    const held = await db.select({ topic: classes.topic, subject: subjects.name }).from(classes).innerJoin(subjects, eq(subjects.id, classes.subjectId)).where(eq(classes.status, "held"));
    expect(held.length).toBeGreaterThan(50);
    expect(held.filter((row) => !row.topic)).toEqual([]);
    const subjectOf = new Map(held.map((row) => [row.topic, row.subject]));
    expect(held.filter((row) => subjectOf.get(row.topic) !== row.subject)).toEqual([]);
  });

  it("has fees that add up, and receipt numbers without gaps", async () => {
    const plans = await db.select().from(feePlans).where(isNull(feePlans.closedOn));
    const parts = await db.select().from(instalments);
    for (const plan of plans) {
      const total = parts.filter((part) => part.planId === plan.id).reduce((sum, part) => sum + part.amountPaise, 0);
      expect(total, plan.title).toBe(plan.feePaise - plan.discountPaise);
    }
    const receipts = (await db.select().from(payments)).sort((a, b) => a.serial - b.serial);
    expect(receipts.map((row) => row.serial)).toEqual(receipts.map((_, i) => i + 1));
    expect(receipts.every((row, i) => i === 0 || row.receivedOn >= receipts[i - 1].receivedOn)).toBe(true);
    expect(receipts.at(-1)!.receivedOn <= TODAY).toBe(true);
  });

  it("leaves something to do on every first page", async () => {
    const [claims, open, enquiries, overdue, refunds, unmarked, messages, numbers] = await Promise.all([
      waitingClaims(db, owner), listQuestions(db, owner, "open"), enquiryCounts(db, owner, TODAY), feesDue(db, owner, { view: "overdue" }, TODAY),
      feesDue(db, owner, { view: "refunds" }, TODAY), classesToMark(db, owner, { today: TODAY, time: "21:00" }), countWaiting(db, owner), ownerNumbers(db, owner, TODAY),
    ]);
    expect(claims.length).toBeGreaterThan(0);
    expect(open.length).toBeGreaterThan(0);
    expect(enquiries.due).toBeGreaterThan(0);
    expect(overdue.length).toBeGreaterThan(2);
    expect(refunds.length).toBe(1);
    expect(unmarked.length).toBeGreaterThan(0);
    expect(messages).toBeGreaterThan(0);
    expect(numbers.money.months.every((month) => month.paise > 0)).toBe(true);
    expect(numbers.money.todayPaise).toBeGreaterThan(0);
  });
});
