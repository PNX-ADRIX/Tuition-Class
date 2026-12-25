import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import {
  createExam, deleteExam, getExam, listExams, publishExam, resultsFor, saveMarks, unpublishExam, upcomingExams,
} from "@/features/exams/service";
import { addStudent, smallAcademy, type Academy } from "../helpers/academy";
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
