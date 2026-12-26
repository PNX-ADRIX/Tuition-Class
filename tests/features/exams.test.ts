import { and, eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { batches, changes } from "@/db/schema";
import {
  createExam, deleteExam, examStage, getExam, listExams, publishExam, resultsFor, saveMarks, unpublishExam, upcomingExams, updateExam,
} from "@/features/exams/service";
import { addStudent, addSubject, smallAcademy, type Academy } from "../helpers/academy";
import { testDb } from "../helpers/db";
import { addPerson } from "../helpers/people";

let db: Db;
let a: Academy;
let asha: Awaited<ReturnType<typeof addStudent>>;
let rohan: Awaited<ReturnType<typeof addStudent>>;
const today = "2026-12-25";
beforeAll(async () => { db = await testDb(); });
beforeEach(async () => {
  a = await smallAcademy(db);
  asha = await addStudent(db, a, { name: "Asha" });
  rohan = await addStudent(db, a, { name: "Rohan" });
});

const make = (actor = a.teacher, values = {}) => createExam(db, actor, { batchId: a.batch.id, subjectId: a.subject.id, name: "Unit test 1", heldOn: today, maxMarks: 25, ...values }, today);
const entry = (score: number | null, absent = false) => ({ score, absent, remark: "" });
const enter = (examId: number, first: number | null, second: number | null, actor = a.teacher) =>
  saveMarks(db, actor, examId, { [asha.student.id]: entry(first), [rohan.student.id]: entry(second) });

describe("entering marks", () => {
  it("keeps half marks and lets a teacher save part of the list", async () => {
    const { id } = await make();
    await enter(id, 17.5, null);
    const exam = await getExam(db, a.teacher, id);
    expect(exam.students.map((s) => [s.name, s.score, s.absent])).toEqual([["Asha", 17.5, false], ["Rohan", null, false]]);
    expect(exam.missing).toBe(1);
  });
  it("never drops a remark that was written without marks", async () => {
    const { id } = await make();
    await expect(saveMarks(db, a.teacher, id, { [asha.student.id]: { score: null, absent: false, remark: "Left early" } }))
      .rejects.toMatchObject({ field: `score-${asha.student.id}`, message: "Write Asha's marks, or tick Absent." });
  });
  it("refuses marks above the maximum, below zero, or for someone else's student", async () => {
    const { id } = await make();
    await expect(enter(id, 25.5, 1)).rejects.toThrow("Asha: marks must be from 0 to 25.");
    await expect(enter(id, -1, 1)).rejects.toThrow("Asha: marks must be from 0 to 25.");
    const stranger = await addStudent(db, await smallAcademy(db));
    await expect(saveMarks(db, a.teacher, id, { [stranger.student.id]: entry(5) })).rejects.toThrow("The student list has changed.");
  });
  it("is for the batch's own teacher and managers", async () => {
    const { id } = await make();
    const other = await addPerson(db, "teacher", a.branch.id);
    await expect(make(other)).rejects.toThrow("Not found");
    await expect(getExam(db, other, id)).rejects.toThrow("Not found");
    await expect(enter(id, 5, 5, a.manager)).resolves.toBeUndefined();
    await expect(listExams(db, a.counsellor)).rejects.toThrow("You don't have access to this.");
    expect(await listExams(db, other)).toEqual([]);
  });
});

describe("where a test stands", () => {
  it("only misses marks once it's over and nobody has entered any", async () => {
    const { id } = await make();
    const coming = await make(a.teacher, { heldOn: "2026-12-26" });
    const stage = async (examId: number) => examStage((await listExams(db, a.teacher)).find((exam) => exam.id === examId)!, today);
    expect(await stage(coming.id)).toBe("coming");
    expect(await stage(id)).toBe("missing");
    await enter(id, 20, 10);
    expect(await stage(id)).toBe("entered");
    await publishExam(db, a.teacher, id, today);
    expect(await stage(id)).toBe("shown");
  });
});

describe("correcting a test", () => {
  const right = (values = {}) => ({ name: "Unit test 1", subjectId: a.subject.id, heldOn: today, maxMarks: 25, ...values });
  const edit = (id: number, values = {}, actor = a.teacher) => updateExam(db, actor, id, right(values), today);

  it("changes its name, subject, date and full marks", async () => {
    const { id } = await make();
    const chemistry = await addSubject(db);
    await edit(id, { name: " Unit test 2 ", subjectId: chemistry.id, heldOn: "2026-12-22", maxMarks: 50 });
    expect(await getExam(db, a.teacher, id)).toMatchObject({ name: "Unit test 2", subjectName: chemistry.name, heldOn: "2026-12-22", maxMarks: 50, batchId: a.batch.id });
  });
  it("never puts the full marks below a mark already given", async () => {
    const { id } = await make();
    await enter(id, 17.5, 9);
    await expect(edit(id, { maxMarks: 17 })).rejects.toMatchObject({ field: "maxMarks", message: "A mark of 17.5 is already given, so the full marks can't be less." });
    await edit(id, { maxMarks: 18 });
    await enter(id, 18, 9);
  });
  it("also works once families see it, and keeps what it said before", async () => {
    const { id } = await make();
    await enter(id, 20, 10);
    await publishExam(db, a.teacher, id, today);
    await edit(id, { maxMarks: 40 });
    expect((await resultsFor(db, asha.parent, asha.student.id))[0]).toMatchObject({ score: 20, maxMarks: 40, percent: 50 });
    const [change] = await db.select().from(changes).where(and(eq(changes.action, "edited test"), eq(changes.entityId, id)));
    expect(change).toMatchObject({ actorId: a.teacher.id, entity: "test", detail: { shown: true, from: { name: "Unit test 1", maxMarks: 25 }, to: { name: "Unit test 1", maxMarks: 40 } } });
  });
  it("keeps the date inside the batch, unless the date stays as it was", async () => {
    const { id } = await make();
    await expect(edit(id, { heldOn: "2027-04-01" })).rejects.toMatchObject({ field: "heldOn", message: "Pick a date while this batch is running." });
    await db.update(batches).set({ endsOn: "2026-12-20" }).where(eq(batches.id, a.batch.id));
    await expect(edit(id, { name: "Final test" })).resolves.toBeUndefined();
  });
  it("won't take a test with marks to a day that hides them", async () => {
    const { id } = await make();
    const zoya = await addStudent(db, a, { name: "Zoya", joinedOn: "2026-12-20" });
    await saveMarks(db, a.teacher, id, { [zoya.student.id]: entry(12) });
    await expect(edit(id, { heldOn: "2026-12-26" })).rejects.toMatchObject({ field: "heldOn", message: "This test already has marks, so its date can't be in the future." });
    await expect(edit(id, { heldOn: "2026-12-19" })).rejects.toMatchObject({ field: "heldOn", message: "Zoya has marks for this test but wasn't in the batch on that day." });
    await expect(edit(id, { heldOn: "2026-12-21" })).resolves.toBeUndefined();
  });
  it("is for the same people who may delete it", async () => {
    const { id } = await make();
    await expect(edit(id, {}, await addPerson(db, "teacher", a.branch.id))).rejects.toThrow("Not found");
    await expect(edit(id, {}, a.counsellor)).rejects.toThrow("You don't have access to this.");
    await expect(edit(id, {}, a.manager)).resolves.toBeUndefined();
  });
});

describe("showing marks to families", () => {
  it("waits until the test is published, which needs every student", async () => {
    const { id } = await make();
    await enter(id, 20, null);
    expect(await resultsFor(db, asha.parent, asha.student.id)).toEqual([]);
    await expect(publishExam(db, a.teacher, id, today)).rejects.toThrow("Enter marks for every student first. 1 is left.");
    await saveMarks(db, a.teacher, id, { [asha.student.id]: entry(20), [rohan.student.id]: entry(null, true) });
    await publishExam(db, a.teacher, id, today);
    expect(await resultsFor(db, asha.parent, asha.student.id)).toEqual([expect.objectContaining({ examName: "Unit test 1", score: 20, maxMarks: 25, percent: 80 })]);
    expect(await resultsFor(db, rohan.parent, rohan.student.id)).toEqual([expect.objectContaining({ score: null, percent: null })]);
  });
  it("gives the class average without absent students, and no other child's name or rank", async () => {
    const { id } = await make();
    const extra = await addStudent(db, a, { name: "Zoya" });
    await saveMarks(db, a.teacher, id, { [asha.student.id]: entry(20), [rohan.student.id]: entry(10), [extra.student.id]: entry(null, true) });
    await publishExam(db, a.teacher, id, today);
    const [result] = await resultsFor(db, asha.parent, asha.student.id);
    expect(result.average).toBe(15);
    expect(JSON.stringify(result)).not.toMatch(/Rohan|rank/i);
    await expect(resultsFor(db, asha.parent, rohan.student.id)).rejects.toThrow("Not found");
  });
  it("shows the dates of tests that are coming up", async () => {
    await make(a.teacher, { name: "Unit test 2", heldOn: "2027-01-10" });
    await make(a.teacher, { name: "Old test", heldOn: "2026-12-01" });
    expect((await upcomingExams(db, asha.parent, asha.student.id, today)).map((e) => e.name)).toEqual(["Unit test 2"]);
  });
  it("can't happen before the test does", async () => {
    const { id } = await make(a.teacher, { heldOn: "2027-01-10" });
    await expect(publishExam(db, a.teacher, id, today)).rejects.toThrow("This test hasn't happened yet.");
  });
  it("can be hidden again by a manager to fix a mistake", async () => {
    const { id } = await make();
    await enter(id, 20, 10);
    await publishExam(db, a.teacher, id, today);
    await expect(unpublishExam(db, a.teacher, id)).rejects.toThrow("Ask a manager to hide published marks.");
    await unpublishExam(db, a.manager, id);
    expect(await resultsFor(db, asha.parent, asha.student.id)).toEqual([]);
  });
  it("locks the marks, and the test can't be deleted", async () => {
    const { id } = await make();
    await enter(id, 20, 10);
    await publishExam(db, a.teacher, id, today);
    await expect(enter(id, 21, 10)).rejects.toThrow("These marks are published. Ask a manager to hide them first.");
    await expect(deleteExam(db, a.teacher, id)).rejects.toThrow("Hide the marks first.");
    await unpublishExam(db, a.manager, id);
    await deleteExam(db, a.teacher, id);
    await expect(getExam(db, a.teacher, id)).rejects.toThrow("Not found");
  });
});
