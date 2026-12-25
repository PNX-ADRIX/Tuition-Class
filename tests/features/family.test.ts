import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { students, users } from "@/db/schema";
import { attendanceFor } from "@/features/attendance/service";
import { upcomingExams, resultsFor } from "@/features/exams/service";
import { getReceipt, recordPayment, studentFees } from "@/features/fees/service";
import { childClasses, childrenOf } from "@/features/family/service";
import { questionsFor } from "@/features/questions/service";
import { addStudent, smallAcademy, type Academy } from "../helpers/academy";
import { testDb } from "../helpers/db";

let db: Db;
let a: Academy;
let mine: Awaited<ReturnType<typeof addStudent>>;
let theirs: Awaited<ReturnType<typeof addStudent>>;
const today = "2026-12-25";
beforeAll(async () => { db = await testDb(); });
beforeEach(async () => {
  a = await smallAcademy(db);
  mine = await addStudent(db, a, { name: "Asha", parentName: "Sunita" });
  theirs = await addStudent(db, a, { name: "Rohan" });
});

describe("a parent's children", () => {
  it("lists brothers and sisters together, with those who left at the end", async () => {
    const brother = await addStudent(db, a, { name: "Aarav", parentPhone: mine.parentPhone });
    await db.update(students).set({ leftOn: "2026-11-01" }).where(eq(students.id, brother.student.id));
    const list = await childrenOf(db, mine.parent);
    expect(list.map((child) => [child.name, child.leftOn])).toEqual([["Asha", null], ["Aarav", "2026-11-01"]]);
    expect(list[0]).toMatchObject({ classLevel: "Class 10", branchName: a.branch.name, batches: [{ id: a.batch.id, name: a.batch.name }] });
  });
  it("shows a student only themselves", async () => {
    expect((await childrenOf(db, mine.login)).map((child) => child.name)).toEqual(["Asha"]);
  });
  it("works for a teacher whose own child studies here", async () => {
    const [teacher] = await db.select().from(users).where(eq(users.id, a.teacher.id));
    const own = await addStudent(db, a, { name: "Meera", parentPhone: teacher.loginId });
    expect((await childrenOf(db, a.teacher)).map((child) => child.name)).toEqual(["Meera"]);
    expect(await studentFees(db, a.teacher, own.student.id, today)).toHaveLength(1);
    await expect(studentFees(db, a.teacher, mine.student.id, today)).rejects.toThrow("Not found");
  });
});

describe("another child's id in the address bar", () => {
  it("finds nothing on every family screen", async () => {
    const range = { from: "2026-12-01", to: "2026-12-31" };
    const { id } = await recordPayment(db, a.accountant, { planId: theirs.plan.id, amountPaise: 100, method: "cash", reference: "", receivedOn: today }, today);
    for (const actor of [mine.parent, mine.login]) {
      const child = theirs.student.id;
      await expect(attendanceFor(db, actor, child, range)).rejects.toThrow("Not found");
      await expect(studentFees(db, actor, child, today)).rejects.toThrow("Not found");
      await expect(resultsFor(db, actor, child)).rejects.toThrow("Not found");
      await expect(upcomingExams(db, actor, child, today)).rejects.toThrow("Not found");
      await expect(questionsFor(db, actor, child)).rejects.toThrow("Not found");
      await expect(childClasses(db, actor, child, range)).rejects.toThrow("Not found");
      await expect(getReceipt(db, actor, id)).rejects.toThrow("Not found");
    }
  });
});

describe("a child's classes", () => {
  it("come from the batches they are in, on the days they are in them", async () => {
    const list = await childClasses(db, mine.parent, mine.student.id, { from: "2026-12-21", to: "2027-01-03" });
    expect(list.map((c) => c.date)).toEqual(["2026-12-25", "2027-01-01"]);
    const late = await addStudent(db, a, { joinedOn: "2026-12-28" });
    expect((await childClasses(db, late.parent, late.student.id, { from: "2026-12-21", to: "2027-01-03" })).map((c) => c.date)).toEqual(["2027-01-01"]);
  });
});
