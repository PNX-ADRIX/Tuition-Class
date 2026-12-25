import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { consents, messages, settings, users } from "@/db/schema";
import { attendanceFor } from "@/features/attendance/service";
import { recordPayment, studentFees } from "@/features/fees/service";
import {
  addGuardian, getStudent, listStudents, removeGuardian, saveDocuments, setConsent, setMainGuardian, updateGuardian, updateStudent,
} from "@/features/students/service";
import { addBatch, addStudent, smallAcademy, type Academy } from "../helpers/academy";
import { testDb } from "../helpers/db";
import { addBranch, addPerson } from "../helpers/people";

let db: Db;
let a: Academy;
let s: Awaited<ReturnType<typeof addStudent>>;
const today = "2026-12-25";
beforeAll(async () => { db = await testDb(); await db.insert(settings).values({}); });
beforeEach(async () => { a = await smallAcademy(db); s = await addStudent(db, a, { name: "Asha", parentName: "Sunita" }); });

const cash = (rupees: number) => ({ planId: s.plan.id, amountPaise: rupees * 100, method: "cash" as const, reference: "", receivedOn: today });
const waiting = async () => (await db.select().from(messages).where(eq(messages.studentId, s.student.id))).filter((m) => m.status === "waiting");

const names = async (actor = a.counsellor, filter = {}) => (await listStudents(db, actor, { view: "current", ...filter })).map((row) => row.name);

describe("the student list", () => {
  it("finds a student by name, admission number or the parent's number", async () => {
    await addStudent(db, a, { name: "Rohan" });
    expect(await names()).toEqual(["Asha", "Rohan"]);
    expect(await names(a.counsellor, { search: "ash" })).toEqual(["Asha"]);
    expect(await names(a.counsellor, { search: s.student.admissionNo.toLowerCase() })).toEqual(["Asha"]);
    expect(await names(a.counsellor, { search: s.parentPhone })).toEqual(["Asha"]);
    expect(await names(a.counsellor, { search: "Sunita" })).toEqual(["Asha"]);
  });
  it("gives a teacher only their own batches, without phone numbers", async () => {
    await addStudent(db, { ...a, batch: await addBatch(db, a.branch.id, { courseId: a.course.id }) }, { name: "Not mine" });
    const list = await listStudents(db, a.teacher, { view: "current" });
    expect(list.map((row) => row.name)).toEqual(["Asha"]);
    expect(list[0].parentPhone).toBeNull();
    expect((await listStudents(db, a.manager, { view: "current" }))[0].parentPhone).toBe(s.parentPhone);
  });
  it("stays inside the branch", async () => {
    const other = await addPerson(db, "manager", (await addBranch(db)).id);
    expect(await names(other)).toEqual([]);
  });
});

describe("one student's record", () => {
  it("hides contact details from a teacher, and hides other batches completely", async () => {
    const mine = await getStudent(db, a.teacher, s.student.id);
    expect(mine).toMatchObject({ name: "Asha", contact: null });
    expect((await getStudent(db, a.counsellor, s.student.id)).contact?.guardians[0]).toMatchObject({ name: "Sunita", phone: s.parentPhone, isMain: true });

    const elsewhere = await addStudent(db, { ...a, batch: await addBatch(db, a.branch.id, { courseId: a.course.id }) });
    await expect(getStudent(db, a.teacher, elsewhere.student.id)).rejects.toThrow("Not found");
    await expect(attendanceFor(db, a.teacher, elsewhere.student.id, { from: today, to: today })).rejects.toThrow("Not found");
  });
  it("can be corrected by the office", async () => {
    await updateStudent(db, a.counsellor, s.student.id, { name: " Asha   Verma ", classLevel: "Class 11", school: "City School", dateOfBirth: null, phone: "98765 11111", address: "Civil Lines" });
    const saved = await getStudent(db, a.counsellor, s.student.id);
    expect(saved).toMatchObject({ name: "Asha Verma", classLevel: "Class 11" });
    expect(saved.contact?.phone).toBe("9876511111");
    await expect(updateStudent(db, a.accountant, s.student.id, { name: "x", classLevel: "x", school: "", dateOfBirth: null, phone: "", address: "" })).rejects.toThrow("You don't have access to this.");
  });
  it("changes the parent's sign-in when their number changes, unless it's taken", async () => {
    await updateGuardian(db, a.counsellor, { studentId: s.student.id, userId: s.parent.id, name: "Sunita Verma", phone: "+91 90000 11111", relation: "Mother" });
    const [row] = await db.select().from(users).where(eq(users.id, s.parent.id));
    expect(row).toMatchObject({ loginId: "9000011111", phone: "9000011111", name: "Sunita Verma" });
    const other = await addStudent(db, a, { parentName: "Meena" });
    await expect(updateGuardian(db, a.counsellor, { studentId: s.student.id, userId: s.parent.id, name: "x", phone: other.parentPhone, relation: "Mother" })).rejects.toThrow("Meena already uses this number.");
  });
  it("sends messages that are still waiting to the corrected number", async () => {
    await recordPayment(db, a.accountant, cash(100), today);
    await updateGuardian(db, a.counsellor, { studentId: s.student.id, userId: s.parent.id, name: "Sunita Verma", phone: "9000033333", relation: "Mother" });
    expect(await waiting()).toEqual([expect.objectContaining({ toName: "Sunita Verma", toPhone: "9000033333" })]);
  });
  it("lets the office choose who gets the messages, and take a parent's access away", async () => {
    const { userId } = await addGuardian(db, a.counsellor, { studentId: s.student.id, name: "Anil", phone: "9000044444", relation: "Father" });
    await expect(removeGuardian(db, a.counsellor, { studentId: s.student.id, userId: s.parent.id })).rejects.toThrow("Make another parent the main contact first.");
    await setMainGuardian(db, a.counsellor, { studentId: s.student.id, userId });
    await recordPayment(db, a.accountant, cash(100), today);
    expect((await waiting()).map((m) => m.toName)).toEqual(["Anil"]);
    await removeGuardian(db, a.counsellor, { studentId: s.student.id, userId: s.parent.id });
    await expect(studentFees(db, s.parent, s.student.id, today)).rejects.toThrow("Not found");
  });
  it("can have a second parent with their own login", async () => {
    const added = await addGuardian(db, a.counsellor, { studentId: s.student.id, name: "Anil", phone: "9000022222", relation: "Father" });
    expect(added.password).toMatch(/^.{8}$/);
    const list = (await getStudent(db, a.counsellor, s.student.id)).contact!.guardians;
    expect(list.map((g) => [g.name, g.isMain])).toEqual([["Sunita", true], ["Anil", false]]);
    await expect(addGuardian(db, a.counsellor, { studentId: s.student.id, name: "Anil", phone: "9000022222", relation: "Father" })).rejects.toThrow("Anil is already linked to this student.");
  });
  it("keeps the day each paper came in, and lets a wrong tick be undone", async () => {
    const papers = async () => (await getStudent(db, a.counsellor, s.student.id)).contact?.documents.map((d) => [d.kind, d.receivedOn]).sort();
    await saveDocuments(db, a.counsellor, { studentId: s.student.id, kinds: ["photo", "id"] }, "2026-12-20");
    await saveDocuments(db, a.counsellor, { studentId: s.student.id, kinds: ["photo", "marksheet"] }, today);
    expect(await papers()).toEqual([["marksheet", today], ["photo", "2026-12-20"]]);
    await expect(saveDocuments(db, a.accountant, { studentId: s.student.id, kinds: [] }, today)).rejects.toThrow("You don't have access to this.");
  });
  it("keeps when WhatsApp consent was given and withdrawn", async () => {
    await recordPayment(db, a.accountant, cash(100), today);
    await setConsent(db, a.counsellor, { studentId: s.student.id, kind: "whatsapp", given: false, by: "Sunita" }, today);
    expect(await waiting()).toEqual([]);
    await setConsent(db, a.counsellor, { studentId: s.student.id, kind: "whatsapp", given: true, by: "Sunita" }, today);
    const rows = await db.select().from(consents).where(eq(consents.studentId, s.student.id));
    expect(rows.filter((row) => row.kind === "whatsapp").map((row) => row.withdrawnOn)).toEqual([today, null]);
    await expect(setConsent(db, a.counsellor, { studentId: s.student.id, kind: "data", given: false, by: "Sunita" }, today)).rejects.toThrow("Mark the student as left first.");
  });
});
