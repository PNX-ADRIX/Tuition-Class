import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { batches, classes } from "@/db/schema";
import { saveBatch } from "@/features/batches/service";
import { addExtraClass, addSlot, cancelClass, classesBetween, endSlot, findClass, restoreClass, setTeacherForDay } from "@/features/timetable/service";
import { addBatch, addRoom, addSlotRow, smallAcademy, type Academy } from "../helpers/academy";
import { testDb } from "../helpers/db";
import { addBranch, addPerson } from "../helpers/people";

let db: Db;
let a: Academy;
const today = "2026-12-21"; // Monday
const friday = "2026-12-25";
beforeAll(async () => { db = await testDb(); });
beforeEach(async () => { a = await smallAcademy(db); });

const onFriday = (filter = {}) => classesBetween(db, { from: friday, to: friday, branchId: a.branch.id, ...filter });
const weekly = (values = {}) => ({
  batchId: a.batch.id, weekday: 1, startTime: "18:00", endTime: "19:00", subjectId: a.subject.id, teacherId: a.teacher.id, roomId: a.room.id, ...values,
});

describe("the weekly timetable", () => {
  it("repeats a class every week inside the batch dates", async () => {
    const list = await classesBetween(db, { from: "2027-03-15", to: "2027-04-15", branchId: a.branch.id });
    expect(list.map((c) => c.date)).toEqual(["2027-03-19", "2027-03-26"]);
    expect(list[0]).toMatchObject({ key: `s${a.slot.id}`, status: "planned", batchName: a.batch.name, teacherName: a.teacher.name });
  });
  it("adds a class from today on, and past weeks don't change", async () => {
    await addSlot(db, a.manager, weekly(), today);
    const list = await classesBetween(db, { from: "2026-12-14", to: "2026-12-28", branchId: a.branch.id });
    expect(list.filter((c) => c.startTime === "18:00").map((c) => c.date)).toEqual(["2026-12-21", "2026-12-28"]);
  });
  it("refuses a class that clashes and says with what", async () => {
    const other = await addBatch(db, a.branch.id, { name: `Other ${a.branch.id}` });
    await expect(addSlot(db, a.manager, weekly({ batchId: other.id, weekday: 5, startTime: "16:30", endTime: "17:30", roomId: null }), today))
      .rejects.toThrow(`${a.teacher.name} teaches ${a.batch.name} ${a.subject.name} from 4:00 pm to 5:00 pm.`);
  });
  it("refuses a class that meets an extra class on a later date, and names the date", async () => {
    const other = await addBatch(db, a.branch.id, { name: `Evening ${a.branch.id}` });
    const extra = { batchId: other.id, subjectId: a.subject.id, teacherId: a.teacher.id, roomId: null, startTime: "18:30", endTime: "19:30" };
    await addExtraClass(db, a.manager, { ...extra, date: "2026-12-14" });
    await expect(addSlot(db, a.manager, weekly({ startTime: "19:00", endTime: "20:00" }), today)).resolves.toBeTruthy();
    await addExtraClass(db, a.manager, { ...extra, date: "2026-12-29", startTime: "10:00", endTime: "11:00" });
    await expect(addSlot(db, a.manager, weekly({ weekday: 2, startTime: "10:30", endTime: "11:30" }), today))
      .rejects.toThrow(`${a.teacher.name} teaches ${other.name} ${a.subject.name} on 29 Dec 2026 from 10:00 am to 11:00 am.`);
  });
  it("refuses a class for a teacher who stands in for a colleague at that time", async () => {
    const helper = await addPerson(db, "teacher", a.branch.id, "Helper");
    const other = await addBatch(db, a.branch.id);
    const input = weekly({ batchId: other.id, weekday: 5, startTime: "16:00", endTime: "17:00", teacherId: helper.id, roomId: null });
    await setTeacherForDay(db, a.manager, { date: friday, key: `s${a.slot.id}`, teacherId: helper.id });
    await expect(addSlot(db, a.manager, input, today)).rejects.toThrow(`Helper teaches ${a.batch.name} ${a.subject.name} on 25 Dec 2026 from 4:00 pm to 5:00 pm.`);
    await cancelClass(db, a.manager, { date: friday, key: `s${a.slot.id}`, reason: "Holiday" });
    await expect(addSlot(db, a.manager, input, today)).resolves.toBeTruthy();
  });
  it("doesn't clash with a batch that ends before the new one starts", async () => {
    const next = await addBatch(db, a.branch.id, { startsOn: "2027-04-01", endsOn: "2028-03-31" });
    await expect(addSlot(db, a.manager, weekly({ batchId: next.id, weekday: 5, startTime: "16:00", endTime: "17:00" }), today)).resolves.toBeTruthy();
  });
  it("keeps past days when a weekly class is removed", async () => {
    await endSlot(db, a.manager, a.slot.id, today);
    const list = await classesBetween(db, { from: "2026-12-14", to: "2026-12-31", branchId: a.branch.id });
    expect(list.map((c) => c.date)).toEqual(["2026-12-18"]);
  });
  it("keeps today's class when it was held before the weekly class was removed", async () => {
    await db.insert(classes).values({ batchId: a.batch.id, slotId: a.slot.id, onDate: friday, startTime: "16:00", endTime: "17:00", subjectId: a.subject.id, teacherId: a.teacher.id, status: "held" });
    await endSlot(db, a.manager, a.slot.id, friday);
    const list = await classesBetween(db, { from: friday, to: "2027-01-08", branchId: a.branch.id });
    expect(list.map((c) => [c.date, c.status])).toEqual([[friday, "held"]]);
  });
  it("checks the times, the teacher and the room", async () => {
    await expect(addSlot(db, a.manager, weekly({ endTime: "18:00" }), today)).rejects.toThrow("The class must end after it starts.");
    await expect(addSlot(db, a.manager, weekly({ teacherId: a.counsellor.id }), today)).rejects.toThrow("Pick a teacher.");
    const farRoom = await addRoom(db, (await addBranch(db)).id);
    await expect(addSlot(db, a.manager, weekly({ roomId: farRoom.id }), today)).rejects.toThrow("Pick a room in this branch.");
  });
  it("is changed only by the owner or this branch's manager", async () => {
    const otherManager = await addPerson(db, "manager", (await addBranch(db)).id);
    await expect(addSlot(db, a.counsellor, weekly(), today)).rejects.toThrow("You don't have access to this.");
    await expect(addSlot(db, otherManager, weekly(), today)).rejects.toThrow("Not found");
    await expect(endSlot(db, otherManager, a.slot.id, today)).rejects.toThrow("Not found");
  });
});

describe("one day's changes", () => {
  it("cancels one date and leaves the next week alone", async () => {
    await cancelClass(db, a.manager, { date: friday, key: `s${a.slot.id}`, reason: "Teacher is ill" });
    const list = await classesBetween(db, { from: friday, to: "2027-01-01", branchId: a.branch.id });
    expect(list.map((c) => [c.date, c.status, c.cancelReason])).toEqual([[friday, "cancelled", "Teacher is ill"], ["2027-01-01", "planned", ""]]);
    await restoreClass(db, a.manager, { date: friday, key: `s${a.slot.id}` });
    expect((await onFriday())[0].status).toBe("planned");
  });
  it("puts a class back only while its teacher, room and batch are still free", async () => {
    const key = `s${a.slot.id}`;
    const other = await addBatch(db, a.branch.id, { name: `Evening ${a.branch.id}` });
    const extra = { date: friday, startTime: "16:00", endTime: "17:00", subjectId: a.subject.id, teacherId: a.teacher.id, roomId: a.room.id };
    const back = () => restoreClass(db, a.manager, { date: friday, key });
    await cancelClass(db, a.manager, { date: friday, key, reason: "Teacher is ill" });

    // The same teacher, room and time: allowed when two batches are planned together, but this one only took the free place.
    const evening = await addExtraClass(db, a.manager, { ...extra, batchId: other.id });
    await expect(back()).rejects.toThrow(`${a.teacher.name} teaches ${other.name} ${a.subject.name} from 4:00 pm to 5:00 pm. ${a.room.name} is used by ${other.name}`);
    await cancelClass(db, a.manager, { date: friday, key: evening.key, reason: "Not needed" });
    const own = await addExtraClass(db, a.manager, { ...extra, batchId: a.batch.id, startTime: "16:30", endTime: "17:30" });
    await expect(back()).rejects.toThrow(`${a.batch.name} already has ${a.subject.name} from 4:30 pm to 5:30 pm.`);
    await cancelClass(db, a.manager, { date: friday, key: own.key, reason: "Not needed" });
    await back();
    expect((await findClass(db, friday, key))?.status).toBe("planned");
  });
  it("puts a class back beside the batch it always sits with", async () => {
    const other = await addBatch(db, a.branch.id);
    await addSlotRow(db, { batchId: other.id, subjectId: a.subject.id, teacherId: a.teacher.id, roomId: a.room.id });
    await cancelClass(db, a.manager, { date: friday, key: `s${a.slot.id}`, reason: "School trip" });
    await expect(restoreClass(db, a.manager, { date: friday, key: `s${a.slot.id}` })).resolves.toBeUndefined();
  });
  it("won't cancel a class whose attendance is saved", async () => {
    await db.insert(classes).values({ batchId: a.batch.id, slotId: a.slot.id, onDate: friday, startTime: "16:00", endTime: "17:00", subjectId: a.subject.id, teacherId: a.teacher.id, status: "held" });
    await expect(cancelClass(db, a.manager, { date: friday, key: `s${a.slot.id}`, reason: "x" })).rejects.toThrow("Attendance is already saved for this class.");
  });
  it("adds an extra class, unless it clashes that day", async () => {
    const extra = { batchId: a.batch.id, date: friday, startTime: "10:00", endTime: "11:00", subjectId: a.subject.id, teacherId: a.teacher.id, roomId: a.room.id };
    const { key } = await addExtraClass(db, a.manager, extra);
    expect((await onFriday()).map((c) => [c.startTime, c.extra])).toEqual([["10:00", true], ["16:00", false]]);
    expect((await findClass(db, friday, key))?.startTime).toBe("10:00");
    await expect(addExtraClass(db, a.manager, { ...extra, startTime: "16:15", endTime: "17:15" })).rejects.toThrow("already has");
  });
  it("lets an extra class use the time of a cancelled one", async () => {
    await cancelClass(db, a.manager, { date: friday, key: `s${a.slot.id}`, reason: "Moved" });
    await expect(addExtraClass(db, a.manager, { batchId: a.batch.id, date: friday, startTime: "16:00", endTime: "17:00", subjectId: a.subject.id, teacherId: a.teacher.id, roomId: a.room.id })).resolves.toBeTruthy();
  });
  it("puts another teacher in for one day", async () => {
    const helper = await addPerson(db, "teacher", a.branch.id, "Helper");
    await setTeacherForDay(db, a.manager, { date: friday, key: `s${a.slot.id}`, teacherId: helper.id });
    expect((await onFriday())[0].teacherName).toBe("Helper");
    expect(await onFriday({ teacherId: a.teacher.id })).toHaveLength(0);
    expect(await onFriday({ teacherId: helper.id })).toHaveLength(1);
  });
});

describe("two people changing the timetable at the same moment", () => {
  const refused = async (...jobs: Promise<unknown>[]) =>
    (await Promise.allSettled(jobs)).flatMap((result) => (result.status === "rejected" ? [(result.reason as Error).message] : []));
  let other: Awaited<ReturnType<typeof addBatch>>;
  beforeEach(async () => { other = await addBatch(db, a.branch.id, { name: `Other ${a.branch.id}` }); });

  it("can't give one teacher two weekly classes", async () => {
    const add = (batchId: number) => addSlot(db, a.manager, weekly({ batchId, roomId: null }), today);
    expect(await refused(add(a.batch.id), add(other.id))).toEqual([expect.stringContaining(`${a.teacher.name} teaches`)]);
  });
  it("can't add the same extra class twice", async () => {
    const add = () => addExtraClass(db, a.manager, { batchId: other.id, date: friday, startTime: "10:00", endTime: "11:00", subjectId: a.subject.id, teacherId: a.teacher.id, roomId: null });
    expect(await refused(add(), add())).toEqual([`${other.name} already has ${a.subject.name} from 10:00 am to 11:00 am.`]);
  });
  it("can't put one stand-in in two places", async () => {
    const helper = await addPerson(db, "teacher", a.branch.id, "Helper");
    const second = await addSlotRow(db, { batchId: other.id, subjectId: a.subject.id, teacherId: (await addPerson(db, "teacher", a.branch.id)).id });
    const standIn = (slotId: number) => setTeacherForDay(db, a.manager, { date: friday, key: `s${slotId}`, teacherId: helper.id });
    expect(await refused(standIn(a.slot.id), standIn(second.id))).toEqual([expect.stringContaining("Helper teaches")]);
  });
  it("can't make a batch longer into a class that is being added", async () => {
    const next = await addBatch(db, a.branch.id, { name: `Next ${a.branch.id}`, startsOn: "2027-04-01", endsOn: "2028-03-31" });
    const { id, ...batch } = a.batch;
    const adding = addSlot(db, a.manager, weekly({ batchId: next.id, weekday: 5, startTime: "16:30", endTime: "17:30", roomId: null }), today);
    // One more question to the database, so the new class is already checked but not yet saved.
    await db.select({ id: batches.id }).from(batches).limit(1);
    expect(await refused(adding, saveBatch(db, a.manager, id, { ...batch, endsOn: "2027-06-30" }, today)))
      .toEqual([`${a.teacher.name} teaches ${next.name} ${a.subject.name} from 4:30 pm to 5:30 pm.`]);
  });
});

describe("finding one class", () => {
  it("finds a weekly class only on its own weekday and dates", async () => {
    expect((await findClass(db, friday, `s${a.slot.id}`))?.batchId).toBe(a.batch.id);
    expect(await findClass(db, "2026-12-24", `s${a.slot.id}`)).toBeNull();
    expect(await findClass(db, "2028-12-22", `s${a.slot.id}`)).toBeNull();
    expect(await findClass(db, friday, "nonsense")).toBeNull();
  });
  it("filters by batch", async () => {
    const other = await addBatch(db, a.branch.id);
    await addSlotRow(db, { batchId: other.id, subjectId: a.subject.id, teacherId: a.teacher.id, startTime: "08:00", endTime: "09:00" });
    expect(await onFriday({ batchIds: [other.id] })).toHaveLength(1);
    expect(await onFriday({ batchIds: [] })).toHaveLength(0);
    await db.update(batches).set({ endsOn: "2026-12-24" }).where(eq(batches.id, other.id));
    expect(await onFriday({ batchIds: [other.id] })).toHaveLength(0);
  });
});
