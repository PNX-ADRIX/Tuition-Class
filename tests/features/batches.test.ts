import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { batches, enrolments } from "@/db/schema";
import { getBatch, listBatches, saveBatch, saveCourse } from "@/features/batches/service";
import { addExtraClass, cancelClass, classesBetween, endSlot } from "@/features/timetable/service";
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
  it("can't run on into another batch's extra class either, and keep their old dates then", async () => {
    const next = await addBatch(db, a.branch.id, { name: "Next year", endsOn: "2028-03-31" });
    const extra = await addExtraClass(db, a.manager, { batchId: next.id, date: "2027-04-09", startTime: "16:30", endTime: "17:30", subjectId: a.subject.id, teacherId: a.teacher.id, roomId: null });
    const longer = () => saveBatch(db, a.manager, a.batch.id, batch({ name: a.batch.name, startsOn: a.batch.startsOn, endsOn: "2027-06-30" }), today);
    await expect(longer()).rejects.toMatchObject({ message: `${a.teacher.name} teaches Next year ${a.subject.name} on 9 Apr 2027 from 4:30 pm to 5:30 pm.`, field: "endsOn" });
    expect((await getBatch(db, a.manager, a.batch.id, today)).endsOn).toBe("2027-03-31");
    await cancelClass(db, a.manager, { date: "2027-04-09", key: extra.key, reason: "Not needed" });
    await expect(longer()).resolves.toBeTruthy();
  });
  it("don't mind a class that uses the time of their own cancelled one", async () => {
    const other = await addBatch(db, a.branch.id);
    await cancelClass(db, a.manager, { date: "2027-01-01", key: `s${a.slot.id}`, reason: "Holiday" });
    await addExtraClass(db, a.manager, { batchId: other.id, date: "2027-01-01", startTime: "16:30", endTime: "17:30", subjectId: a.subject.id, teacherId: a.teacher.id, roomId: null });
    await expect(saveBatch(db, a.manager, a.batch.id, batch({ name: a.batch.name, startsOn: a.batch.startsOn, endsOn: "2027-06-30" }), today)).resolves.toBeTruthy();
  });
  it("can get a new name or more seats without their timetable being checked again", async () => {
    const other = await addBatch(db, a.branch.id);
    await addSlotRow(db, { batchId: other.id, subjectId: a.subject.id, teacherId: a.teacher.id, startTime: "16:30", endTime: "17:30" });
    await expect(saveBatch(db, a.manager, a.batch.id, batch({ name: "New name", startsOn: a.batch.startsOn, endsOn: a.batch.endsOn, seats: 35 }), today)).resolves.toBeTruthy();
  });
  it("can't be made to end before today by mistake", async () => {
    const past = { message: "This date is in the past. Pick today or later.", field: "endsOn" };
    const coming = await addBatch(db, a.branch.id, { courseId: a.course.id, name: "Coming", startsOn: "2027-04-01", endsOn: "2028-03-31" });
    const dates = { startsOn: "2026-04-01", endsOn: "2026-12-24" };
    await expect(saveBatch(db, a.manager, null, batch(dates), today)).rejects.toMatchObject(past);
    await expect(saveBatch(db, a.manager, a.batch.id, batch({ ...dates, name: a.batch.name }), today)).rejects.toMatchObject(past);
    await expect(saveBatch(db, a.manager, coming.id, batch({ ...dates, name: "Coming" }), today)).rejects.toMatchObject(past);
    await expect(saveBatch(db, a.manager, a.batch.id, batch({ ...dates, name: a.batch.name, endsOn: today }), today)).resolves.toBeTruthy();
  });
  it("can be corrected after they finished, and then have their classes and students again", async () => {
    await addStudent(db, a, { name: "Asha" });
    const other = await addBatch(db, a.branch.id, { name: "Other" });
    const theirs = await addSlotRow(db, { batchId: other.id, subjectId: a.subject.id, teacherId: a.teacher.id, startTime: "16:30", endTime: "17:30" });
    await db.update(batches).set({ endsOn: "2026-12-01" }).where(eq(batches.id, a.batch.id));
    const classDays = async () => (await classesBetween(db, { from: today, to: "2027-01-08", batchIds: [a.batch.id] })).map((c) => c.date);
    const endOn = (endsOn: string) => saveBatch(db, a.manager, a.batch.id, batch({ name: a.batch.name, startsOn: a.batch.startsOn, endsOn }), today);
    expect(await classDays()).toEqual([]);
    await endOn("2026-12-15");
    expect((await getBatch(db, a.manager, a.batch.id, today)).view).toBe("finished");
    await expect(endOn("2027-03-31")).rejects.toThrow(`${a.teacher.name} teaches Other`);
    await endSlot(db, a.manager, theirs.id, today);
    await endOn("2027-03-31");
    expect(await classDays()).toEqual(["2026-12-25", "2027-01-01", "2027-01-08"]);
    expect(await getBatch(db, a.manager, a.batch.id, today)).toMatchObject({ view: "running", students: [{ name: "Asha", joinedOn: "2026-04-01" }] });
    expect(await db.select().from(enrolments).where(eq(enrolments.batchId, a.batch.id))).toMatchObject([{ joinedOn: "2026-04-01", leftOn: null }]);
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
