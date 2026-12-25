import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { batches, classes } from "@/db/schema";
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
  it("doesn't clash with a batch that ends before the new one starts", async () => {
    const next = await addBatch(db, a.branch.id, { startsOn: "2027-04-01", endsOn: "2028-03-31" });
    await expect(addSlot(db, a.manager, weekly({ batchId: next.id, weekday: 5, startTime: "16:00", endTime: "17:00" }), today)).resolves.toBeTruthy();
  });
  it("keeps past days when a weekly class is removed", async () => {
    await endSlot(db, a.manager, a.slot.id, today);
    const list = await classesBetween(db, { from: "2026-12-14", to: "2026-12-31", branchId: a.branch.id });
    expect(list.map((c) => c.date)).toEqual(["2026-12-18"]);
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
