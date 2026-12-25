import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { getBatch, listBatches, saveBatch, saveCourse } from "@/features/batches/service";
import { addBatch, addSlotRow, addStudent, smallAcademy, type Academy } from "../helpers/academy";
import { testDb } from "../helpers/db";
import { addBranch, addPerson } from "../helpers/people";

let db: Db;
let a: Academy;
const today = "2026-12-25";
beforeAll(async () => { db = await testDb(); });
beforeEach(async () => { a = await smallAcademy(db); });

const course = (values = {}) => ({ name: `Maths ${a.branch.id}`, classLevel: "Class 10", teaches: "Maths", summary: "", months: 12, feePaise: 24_000_00, onWebsite: true, active: true, ...values });
const batch = (values = {}) => ({ branchId: a.branch.id, courseId: a.course.id, name: "Morning", seats: 20, startsOn: "2027-04-01", endsOn: "2028-03-31", ...values });

describe("courses", () => {
  it("are set by the owner, with one price for every branch", async () => {
    const { id } = await saveCourse(db, a.owner, null, course());
    await expect(saveCourse(db, a.manager, id, course({ feePaise: 1 }))).rejects.toThrow("You don't have access to this.");
    await expect(saveCourse(db, a.owner, null, course())).rejects.toThrow("There is already a course with this name.");
    await expect(saveCourse(db, a.owner, id, course({ summary: "New" }))).resolves.toEqual({ id });
  });
});

describe("batches", () => {
  it("show how many seats are taken", async () => {
    await addStudent(db, a);
    await addStudent(db, a);
    const [row] = await listBatches(db, a.manager, { view: "running" }, today);
    expect(row).toMatchObject({ name: a.batch.name, taken: 2, seats: 30, teachers: a.teacher.name });
    expect((await getBatch(db, a.manager, a.batch.id, today)).students).toHaveLength(2);
  });
  it("are split into running, coming and finished", async () => {
    await saveBatch(db, a.manager, null, batch());
    expect((await listBatches(db, a.manager, { view: "coming" }, today)).map((b) => b.name)).toEqual(["Morning"]);
    expect(await listBatches(db, a.manager, { view: "finished" }, today)).toEqual([]);
    expect(await listBatches(db, a.manager, { view: "finished" }, "2028-04-01")).toHaveLength(2);
  });
  it("can't have fewer seats than students, or end before they start", async () => {
    await addStudent(db, a);
    await addStudent(db, a);
    const same = batch({ name: a.batch.name, startsOn: a.batch.startsOn, endsOn: a.batch.endsOn });
    await expect(saveBatch(db, a.manager, a.batch.id, { ...same, seats: 1 })).rejects.toThrow("2 students are already in this batch.");
    await expect(saveBatch(db, a.manager, null, batch({ endsOn: "2027-04-01" }))).rejects.toThrow("The batch must end after it starts.");
    await expect(saveBatch(db, a.manager, null, batch({ name: a.batch.name }))).rejects.toThrow("This branch already has a batch with this name.");
  });
  it("can't run on into another batch's class", async () => {
    const next = await addBatch(db, a.branch.id, { name: "Next year", startsOn: "2027-04-01", endsOn: "2028-03-31" });
    await addSlotRow(db, { batchId: next.id, subjectId: a.subject.id, teacherId: a.teacher.id, fromDate: "2027-04-01" });
    const same = batch({ name: a.batch.name, startsOn: a.batch.startsOn });
    await expect(saveBatch(db, a.manager, a.batch.id, { ...same, endsOn: "2027-06-30" }, today)).rejects.toThrow(`${a.teacher.name} teaches Next year`);
    await expect(saveBatch(db, a.manager, a.batch.id, { ...same, endsOn: "2027-03-15" }, today)).resolves.toBeTruthy();
  });
  it("belong to one branch", async () => {
    const other = await addBranch(db);
    await expect(saveBatch(db, a.manager, null, batch({ branchId: other.id }))).rejects.toThrow("Not found");
    const stranger = await addPerson(db, "manager", other.id);
    await expect(getBatch(db, stranger, a.batch.id, today)).rejects.toThrow("Not found");
    await expect(saveBatch(db, a.counsellor, null, batch())).rejects.toThrow("You don't have access to this.");
  });
  it("show a teacher only the ones they teach", async () => {
    await saveBatch(db, a.manager, null, batch({ startsOn: "2026-04-01", endsOn: "2027-03-31" }));
    expect((await listBatches(db, a.teacher, { view: "running" }, today)).map((b) => b.name)).toEqual([a.batch.name]);
    const other = await addPerson(db, "teacher", a.branch.id);
    await expect(getBatch(db, other, a.batch.id, today)).rejects.toThrow("Not found");
  });
});
