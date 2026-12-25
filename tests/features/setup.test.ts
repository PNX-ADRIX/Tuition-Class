import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { sessions, users } from "@/db/schema";
import { signIn } from "@/lib/auth/service";
import {
  addStaff, listStaff, removeRoom, resetFamilyPassword, resetStaffPassword, saveBranch, saveRoom, saveSubject, saveTeacherProfile, setStaffActive, updateStaff,
} from "@/features/setup/service";
import { getSettings, saveSettings, type SettingsDetails } from "@/features/settings/service";
import { publicResults, publicTeachers, saveResult } from "@/features/website/service";
import { addStudent, smallAcademy, type Academy } from "../helpers/academy";
import { testDb } from "../helpers/db";
import { addBranch, addPerson } from "../helpers/people";

let db: Db;
let a: Academy;
let phone = 9_300_000_000;
const today = "2026-12-25";
const nextPhone = () => String(++phone);
beforeAll(async () => { db = await testDb(); });
beforeEach(async () => { a = await smallAcademy(db); });

describe("branches, rooms and subjects", () => {
  it("branches belong to the owner", async () => {
    const values = { name: `City ${a.branch.id}`, area: "MP Nagar", city: "Bhopal", phone: "", active: true };
    const { id } = await saveBranch(db, a.owner, null, values);
    await expect(saveBranch(db, a.owner, null, { ...values, name: values.name.toUpperCase() })).rejects.toThrow("There is already a branch with this name.");
    await expect(saveBranch(db, a.manager, id, values)).rejects.toThrow("You don't have access to this.");
  });
  it("rooms belong to a branch, and one in use can't be removed", async () => {
    const { id } = await saveRoom(db, a.manager, null, { branchId: a.branch.id, name: "Lab", seats: 20 });
    await expect(saveRoom(db, a.manager, null, { branchId: a.branch.id, name: "lab", seats: 20 })).rejects.toThrow("There is already a room with this name.");
    await expect(saveRoom(db, a.manager, null, { branchId: (await addBranch(db)).id, name: "Lab", seats: 20 })).rejects.toThrow("Not found");
    await removeRoom(db, a.manager, id);
    await expect(removeRoom(db, a.manager, a.room.id)).rejects.toThrow("Classes use this room, so it can't be removed.");
  });
  it("subjects have one spelling", async () => {
    await saveSubject(db, a.manager, null, `Maths ${a.branch.id}`);
    await expect(saveSubject(db, a.manager, null, `maths ${a.branch.id}`)).rejects.toThrow("There is already a subject with this name.");
  });
});

describe("staff accounts", () => {
  const person = (values = {}) => ({ name: "Kavita Rao", phone: nextPhone(), role: "counsellor" as const, branchId: a.branch.id, ...values });

  it("start with a one-time password that signs them in", async () => {
    const input = person();
    const made = await addStaff(db, a.owner, input);
    const session = await signIn(db, { login: input.phone, password: made.password });
    expect(session).toMatchObject({ role: "counsellor", mustChangePassword: true });
    await expect(addStaff(db, a.manager, person())).rejects.toThrow("You don't have access to this.");
    await expect(addStaff(db, a.owner, person({ phone: input.phone }))).rejects.toThrow("Kavita Rao already uses this number.");
  });
  it("need a branch, except the owner", async () => {
    await expect(addStaff(db, a.owner, person({ branchId: null }))).rejects.toThrow("Pick a branch.");
    const { userId } = await addStaff(db, a.owner, person({ role: "owner" }));
    const [row] = await db.select().from(users).where(eq(users.id, userId));
    expect(row.branchId).toBeNull();
  });
  it("change the sign-in when the number changes", async () => {
    const number = nextPhone();
    await updateStaff(db, a.owner, a.counsellor.id, { name: "Asha Jain", phone: number, role: "manager", branchId: a.branch.id }, today);
    const [row] = await db.select().from(users).where(eq(users.id, a.counsellor.id));
    expect(row).toMatchObject({ name: "Asha Jain", loginId: number, phone: number, role: "manager" });
    await expect(updateStaff(db, a.owner, a.accountant.id, person({ phone: number }), today)).rejects.toThrow("Asha Jain already uses this number.");
  });
  it("stop working at once when switched off", async () => {
    const { password } = await resetStaffPassword(db, a.owner, a.counsellor.id);
    const [row] = await db.select().from(users).where(eq(users.id, a.counsellor.id));
    await signIn(db, { login: row.loginId, password });
    await setStaffActive(db, a.owner, a.counsellor.id, false, today);
    expect(await db.select().from(sessions).where(eq(sessions.userId, a.counsellor.id))).toEqual([]);
    await expect(signIn(db, { login: row.loginId, password })).rejects.toThrow();
    expect((await listStaff(db, a.owner)).find((s) => s.id === a.counsellor.id)?.active).toBe(false);
  });
  it("can't be switched off while they still have classes, or by themselves", async () => {
    await expect(setStaffActive(db, a.owner, a.teacher.id, false, today)).rejects.toThrow(`${a.teacher.name} still teaches ${a.batch.name}. Give those classes to someone else first.`);
    await expect(updateStaff(db, a.owner, a.teacher.id, person({ role: "accountant" }), today)).rejects.toThrow("Give those classes to someone else first.");
    await expect(setStaffActive(db, a.owner, a.owner.id, false, today)).rejects.toThrow("You can't switch off your own account.");
    await expect(updateStaff(db, a.owner, a.owner.id, person({ role: "manager" }), today)).rejects.toThrow("You can't change your own role.");
  });
  it("don't include parents and students", async () => {
    const s = await addStudent(db, a);
    await expect(setStaffActive(db, a.owner, s.parent.id, false, today)).rejects.toThrow("Not found");
    await expect(resetStaffPassword(db, a.owner, s.parent.id)).rejects.toThrow("Not found");
  });
});

describe("a family that forgot its password", () => {
  it("gets a new one-time password from the office of its own branch", async () => {
    const s = await addStudent(db, a);
    const { loginId, password } = await resetFamilyPassword(db, a.counsellor, { studentId: s.student.id, userId: s.parent.id });
    expect(await signIn(db, { login: loginId, password })).toMatchObject({ role: "parent", mustChangePassword: true });
    await expect(resetFamilyPassword(db, a.counsellor, { studentId: s.student.id, userId: s.login.id })).resolves.toBeTruthy();
    await expect(resetFamilyPassword(db, a.counsellor, { studentId: s.student.id, userId: a.owner.id })).rejects.toThrow("Not found");
    const other = await addPerson(db, "counsellor", (await addBranch(db)).id);
    await expect(resetFamilyPassword(db, other, { studentId: s.student.id, userId: s.parent.id })).rejects.toThrow("Not found");
  });
  it("can't be used to take over a staff account", async () => {
    const s = await addStudent(db, a, { parentPhone: (await db.select().from(users).where(eq(users.id, a.owner.id)))[0].loginId });
    await expect(resetFamilyPassword(db, a.counsellor, { studentId: s.student.id, userId: a.owner.id })).rejects.toThrow("This parent is on the staff list. The owner can reset their password.");
  });
});

describe("academy settings", () => {
  const values = (extra: Partial<SettingsDetails> = {}): SettingsDetails => ({
    name: "Ingenious Academy", code: "IA", headline: "", about: "", phone: "", whatsapp: "", email: "", officeHours: "", upiId: "academy@upi", gstin: "",
    reminderDays: [3, -3, 0, 3], refundWithinDays: 10, minimumAge: null, feePolicy: "", ...extra,
  });
  it("are checked before they're saved", async () => {
    await saveSettings(db, a.owner, values());
    expect(await getSettings(db)).toMatchObject({ upiId: "academy@upi", reminderDays: [-3, 0, 3] });
    await expect(saveSettings(db, a.manager, values())).rejects.toThrow("You don't have access to this.");
    await expect(saveSettings(db, a.owner, values({ upiId: "academy" }))).rejects.toThrow("A UPI ID looks like name@bank.");
    await expect(saveSettings(db, a.owner, values({ gstin: "23AAAAA" }))).rejects.toThrow("A GST number has 15 letters and digits.");
    await expect(saveSettings(db, a.owner, values({ whatsapp: "12345" }))).rejects.toThrow("Write a 10-digit mobile number.");
    await expect(saveSettings(db, a.owner, values({ code: "I/A" }))).rejects.toThrow("Use 2 to 6 letters.");
    await expect(saveSettings(db, a.owner, values({ email: "office@academy" }))).rejects.toThrow("An email address looks like name@example.com.");
    await saveSettings(db, a.owner, values({ email: " office@academy.example " }));
    expect((await getSettings(db)).email).toBe("office@academy.example");
  });
});

describe("what the website shows", () => {
  it("lists only teachers who are on, and never their numbers", async () => {
    await saveTeacherProfile(db, a.owner, a.teacher.id, { qualification: "M.Sc. Physics", teaches: "Physics", about: "", onWebsite: true });
    const list = await publicTeachers(db);
    expect(list.find((t) => t.name === a.teacher.name)).toEqual({ name: a.teacher.name, qualification: "M.Sc. Physics", teaches: "Physics", about: "" });
    await db.update(users).set({ active: false }).where(eq(users.id, a.teacher.id));
    expect((await publicTeachers(db)).some((t) => t.name === a.teacher.name)).toBe(false);
  });
  it("shows a result only when the student agreed after it came out", async () => {
    const result = { studentName: "Asha", exam: "Class 10 board", score: "92%", resultOn: "2026-05-15", consentOn: null, onWebsite: true };
    await expect(saveResult(db, a.owner, null, result)).rejects.toThrow("Write the date the student agreed.");
    await expect(saveResult(db, a.owner, null, { ...result, consentOn: "2026-05-14" })).rejects.toThrow("The student has to agree after the result came out.");
    await saveResult(db, a.owner, null, { ...result, consentOn: "2026-05-16" });
    await saveResult(db, a.owner, null, { ...result, studentName: "Hidden", onWebsite: false });
    expect(await publicResults(db)).toEqual([{ studentName: "Asha", exam: "Class 10 board", score: "92%", resultOn: "2026-05-15" }]);
    await expect(saveResult(db, a.manager, null, result)).rejects.toThrow("You don't have access to this.");
  });
});
