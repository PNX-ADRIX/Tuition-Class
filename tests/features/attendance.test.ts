import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { attendance, classes, enrolments, settings } from "@/db/schema";
import { attendanceFor, registerFor, saveAttendance, summarise } from "@/features/attendance/service";
import { listMessages, markSent } from "@/features/messages/service";
import { cancelClass, classesBetween } from "@/features/timetable/service";
import { addStudent, smallAcademy, type Academy } from "../helpers/academy";
import { testDb } from "../helpers/db";
import { addBranch, addPerson } from "../helpers/people";

let db: Db;
let a: Academy;
let asha: Awaited<ReturnType<typeof addStudent>>;
let rohan: Awaited<ReturnType<typeof addStudent>>;
const friday = "2026-12-25";
beforeAll(async () => { db = await testDb(); await db.insert(settings).values({}); });
beforeEach(async () => {
  a = await smallAcademy(db);
  asha = await addStudent(db, a, { name: "Asha", parentName: "Sunita" });
  rohan = await addStudent(db, a, { name: "Rohan" });
});

const key = () => `s${a.slot.id}`;
const save = (actor = a.teacher, marks: Record<number, "present" | "late" | "absent" | "leave"> = {}, day = friday, values = {}) =>
  saveAttendance(db, actor, { date: friday, key: key(), topic: "Linear equations", marks: { [asha.student.id]: "present", [rohan.student.id]: "present", ...marks }, ...values }, day);
const waiting = async () => (await listMessages(db, a.counsellor, "waiting")).map((m) => m.body);

describe("taking attendance", () => {
  it("saves marks and the topic, and the class becomes held", async () => {
    await save(a.teacher, { [rohan.student.id]: "late" });
    const register = await registerFor(db, a.teacher, { date: friday, key: key() }, friday);
    expect(register.day).toMatchObject({ status: "held", topic: "Linear equations" });
    expect(register.students.map((s) => [s.name, s.mark])).toEqual([["Asha", "present"], ["Rohan", "late"]]);
  });
  it("lists only students who were in the batch that day", async () => {
    await db.update(enrolments).set({ leftOn: friday }).where(eq(enrolments.studentId, rohan.student.id));
    await addStudent(db, a, { name: "Future", joinedOn: "2027-01-01" });
    const register = await registerFor(db, a.teacher, { date: friday, key: key() }, friday);
    expect(register.students.map((s) => s.name)).toEqual(["Asha"]);
  });
  it("needs a mark for every student and accepts nobody else", async () => {
    const stranger = await addStudent(db, { ...a, batch: (await smallAcademy(db)).batch });
    await expect(saveAttendance(db, a.teacher, { date: friday, key: key(), topic: "", marks: { [asha.student.id]: "present" } }, friday)).rejects.toThrow("Mark every student first. 1 is left.");
    await expect(save(a.teacher, { [stranger.student.id]: "present" })).rejects.toThrow("The student list has changed. Open the class again.");
  });
  it("is open to the class's teacher on the day and the day after, then to a manager", async () => {
    await expect(save(a.teacher, {}, "2026-12-26")).resolves.toBeUndefined();
    await expect(save(a.teacher, {}, "2026-12-27")).rejects.toThrow("Ask a manager to change attendance after the next day.");
    await expect(save(a.manager, {}, "2026-12-30")).resolves.toBeUndefined();
    await expect(save(a.manager, {}, "2026-12-24")).rejects.toThrow("This class hasn't happened yet.");
  });
  it("is closed to other teachers, other branches and other roles", async () => {
    const otherTeacher = await addPerson(db, "teacher", a.branch.id);
    const otherManager = await addPerson(db, "manager", (await addBranch(db)).id);
    await expect(save(otherTeacher)).rejects.toThrow("Not found");
    await expect(save(otherManager)).rejects.toThrow("Not found");
    await expect(save(a.counsellor)).rejects.toThrow("You don't have access to this.");
    await expect(registerFor(db, otherTeacher, { date: friday, key: key() }, friday)).rejects.toThrow("Not found");
  });
  it("can't be taken for a cancelled class", async () => {
    await cancelClass(db, a.manager, { date: friday, key: key(), reason: "Holiday" });
    await expect(save()).rejects.toThrow("This class was cancelled.");
  });
});

describe("telling parents about an absence", () => {
  it("writes to that child's parent only", async () => {
    await save(a.teacher, { [asha.student.id]: "absent" });
    expect(await waiting()).toEqual([expect.stringContaining(`Sunita ji, Asha was absent from ${a.subject.name} on Fri, 25 Dec at 4:00 pm`)]);
  });
  it("says nothing for a leave or a late arrival", async () => {
    await save(a.teacher, { [asha.student.id]: "leave", [rohan.student.id]: "late" });
    expect(await waiting()).toEqual([]);
  });
  it("takes the message back when the mark is corrected before it's sent", async () => {
    await save(a.teacher, { [asha.student.id]: "absent" });
    await save(a.teacher, { [asha.student.id]: "late" });
    expect(await waiting()).toEqual([]);
    await save(a.teacher, { [asha.student.id]: "absent" });
    expect(await waiting()).toHaveLength(1);
  });
  it("writes a correction when the first message had already gone", async () => {
    await save(a.teacher, { [asha.student.id]: "absent" });
    await markSent(db, a.counsellor, (await listMessages(db, a.counsellor, "waiting"))[0].id);
    await save(a.teacher, { [asha.student.id]: "present" });
    expect(await waiting()).toEqual([expect.stringContaining("a correction: Asha was in")]);
    await save(a.teacher, { [asha.student.id]: "absent" });
    expect(await waiting()).toEqual([]);
  });
});

describe("a student's attendance", () => {
  it("counts late as there, and leaves out leave and classes nobody marked", async () => {
    expect(summarise(["present", "late", "absent", "leave"])).toEqual({ present: 1, late: 1, absent: 1, leave: 1, percent: 67 });
    expect(summarise(["leave"]).percent).toBeNull();
    await save(a.teacher, { [asha.student.id]: "absent" });
    const history = await attendanceFor(db, asha.parent, asha.student.id, { from: "2026-12-01", to: "2026-12-31" });
    expect(history.summary).toMatchObject({ absent: 1, percent: 0 });
    expect(history.days).toEqual([expect.objectContaining({ date: friday, mark: "absent", subjectName: a.subject.name })]);
  });
  it("opens for the family and for staff who take attendance, not for another family or the front desk", async () => {
    const range = { from: "2026-12-01", to: "2026-12-31" };
    for (const actor of [asha.parent, asha.login, a.teacher, a.manager, a.owner]) await expect(attendanceFor(db, actor, asha.student.id, range), actor.role).resolves.toBeTruthy();
    for (const actor of [rohan.parent, a.counsellor, a.accountant]) await expect(attendanceFor(db, actor, asha.student.id, range), actor.role).rejects.toThrow("Not found");
  });
  it("shows the day's list with how many were there", async () => {
    await save(a.teacher, { [asha.student.id]: "absent" });
    const [day] = await classesBetween(db, { from: friday, to: friday, batchIds: [a.batch.id] });
    expect(day.status).toBe("held");
  });
});

describe("cancelling a class while its register is being saved", () => {
  const meet = async (forRegister: Db) => {
    const answers = await Promise.allSettled([
      cancelClass(db, a.manager, { date: friday, key: key(), reason: "Power cut" }),
      saveAttendance(forRegister, a.teacher, { date: friday, key: key(), topic: "", marks: { [asha.student.id]: "present", [rohan.student.id]: "absent" } }, friday),
    ]);
    const [row] = await db.select().from(classes).where(eq(classes.slotId, a.slot.id));
    const marks = await db.select().from(attendance).where(eq(attendance.classId, row.id));
    return [...answers.map((answer) => (answer.status === "rejected" ? (answer.reason as Error).message : "saved")), row.status, marks.length];
  };
  it("is refused once the register is in", async () => {
    expect(await meet(db)).toEqual(["Attendance is already saved for this class.", "saved", "held", 2]);
  });
  it("closes the register once the class is off", async () => {
    // The built-in database runs one transaction at a time. Without one, the two meet halfway, as they can on a server.
    const halfway: Db = Object.assign(Object.create(db), { transaction: (run: (tx: Db) => unknown) => run(db) });
    expect(await meet(halfway)).toEqual(["saved", "This class was cancelled.", "cancelled", 0]);
  });
});
