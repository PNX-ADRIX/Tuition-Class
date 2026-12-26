import { eq } from "drizzle-orm";
import { beforeAll, describe, it } from "vitest";
import type { Db } from "@/db/client";
import { consents, enrolments, feePlans, guardians, instalments, settings, students, users } from "@/db/schema";
import { createEnquiry, eraseEnquiry, getEnquiry, logCall } from "@/features/enquiries/service";
import { admitStudent, type Admission } from "@/features/students/admission";
import { signIn } from "@/lib/auth/service";
import { smallAcademy, type Academy } from "../helpers/academy";
import { form, today } from "../helpers/admission";
import { testDb } from "../helpers/db";

let db: Db;
beforeAll(async () => { db = await testDb(); await db.insert(settings).values({}); });

// Each test makes its own academy, so they can run side by side while passwords are hashed.
describe("admitting a student", () => {
  it.concurrent("makes the record, both logins, the place in the batch and the fee plan", async ({ expect }) => {
    const a = await smallAcademy(db);
    const input = form(a);
    const result = await admitStudent(db, a.counsellor, input, today);
    expect(result.admissionNo).toMatch(/^IA-2026-\d{4}$/);

    const [student] = await db.select().from(students).where(eq(students.id, result.studentId));
    expect(student).toMatchObject({ name: "Asha Verma", branchId: a.branch.id, joinedOn: today });
    const [plan] = await db.select().from(feePlans).where(eq(feePlans.studentId, student.id));
    const parts = await db.select().from(instalments).where(eq(instalments.planId, plan.id));
    expect(plan).toMatchObject({ feePaise: 24_000_00, startsOn: today, endsOn: a.batch.endsOn });
    expect(parts.map((p) => [p.dueOn, p.amountPaise])).toEqual([["2026-12-25", 6_000_00], ["2027-01-25", 6_000_00], ["2027-02-25", 6_000_00], ["2027-03-25", 6_000_00]]);
    expect(await db.select().from(enrolments).where(eq(enrolments.studentId, student.id))).toHaveLength(1);
    expect(await db.select().from(consents).where(eq(consents.studentId, student.id))).toHaveLength(2);

    const parent = await signIn(db, { login: input.parentPhone, password: result.parent.password! });
    const child = await signIn(db, { login: result.admissionNo, password: result.student.password });
    expect([parent.role, parent.mustChangePassword, child.role]).toEqual(["parent", true, "student"]);
  });

  it.concurrent("keeps one login for a parent with two children", async ({ expect }) => {
    const a = await smallAcademy(db);
    const first = await admitStudent(db, a.counsellor, form(a), today);
    const [row] = await db.select({ phone: users.phone }).from(guardians).innerJoin(users, eq(users.id, guardians.userId)).where(eq(guardians.studentId, first.studentId));
    const second = await admitStudent(db, a.counsellor, form(a, { name: "Rohan Verma", parentPhone: `+91 ${row.phone}` }), today);
    expect(second.parent).toEqual({ name: "Sunita Verma", loginId: row.phone, password: null });
    const links = await db.select().from(guardians).innerJoin(users, eq(users.id, guardians.userId)).where(eq(users.phone, row.phone!));
    expect(links).toHaveLength(2);
  });

  it.concurrent("asks before a child joins the account of someone with another name", async ({ expect }) => {
    const a = await smallAcademy(db);
    const first = form(a, { parentName: "Rekha Bhosale" });
    await admitStudent(db, a.counsellor, first, today);
    const [rekha] = await db.select({ id: users.id, name: users.name }).from(users).where(eq(users.loginId, first.parentPhone));

    const child = form(a, { name: "Om Kale", parentName: "Meena Kale", parentPhone: first.parentPhone });
    const question = { message: "This number belongs to Rekha Bhosale. Tick the box if this is the same person, or correct the number.", field: "parentPhone", person: rekha };
    await expect(admitStudent(db, a.counsellor, child, today)).rejects.toMatchObject(question);
    // A tick given for one person says nothing about another.
    await expect(admitStudent(db, a.counsellor, { ...child, sameParent: rekha.id + 1 }, today)).rejects.toMatchObject(question);
    expect(await db.select().from(students).where(eq(students.branchId, a.branch.id))).toHaveLength(1);

    const made = await admitStudent(db, a.counsellor, { ...child, sameParent: rekha.id }, today);
    expect(made.parent).toEqual({ name: "Rekha Bhosale", loginId: first.parentPhone, password: null });
    const given = await db.select({ by: consents.givenBy }).from(consents).where(eq(consents.studentId, made.studentId));
    expect(given).toEqual([{ by: "Rekha Bhosale" }, { by: "Rekha Bhosale" }]);
  });

  it.concurrent("doesn't ask when only capitals or spaces differ, and keeps the name as the account has it", async ({ expect }) => {
    const a = await smallAcademy(db);
    const first = form(a, { parentName: "Rekha Bhosale" });
    await admitStudent(db, a.counsellor, first, today);
    const made = await admitStudent(db, a.counsellor, { ...first, name: "Om", parentName: " REKHA  bhosale " }, today);
    expect(made.parent.name).toBe("Rekha Bhosale");
  });

  const ask = (a: Academy, input: Admission) => createEnquiry(db, a.counsellor, {
    branchId: a.branch.id, studentName: input.name, parentName: input.parentName, phone: input.parentPhone, classLevel: "Class 10", courseId: null, source: "phone", referredBy: "", message: "",
  }, today);

  it.concurrent("moves the enquiry to joined and links it", async ({ expect }) => {
    const a = await smallAcademy(db);
    const input = form(a);
    const { id } = await ask(a, input);
    const result = await admitStudent(db, a.counsellor, { ...input, enquiryId: id }, today);
    expect(await getEnquiry(db, a.counsellor, id)).toMatchObject({ status: "joined", studentId: result.studentId, nextCallOn: null });
    await expect(admitStudent(db, a.counsellor, { ...input, name: "Another", enquiryId: id }, today)).rejects.toThrow("This enquiry has already joined.");
  });

  it.concurrent("doesn't use an enquiry whose details were removed", async ({ expect }) => {
    const a = await smallAcademy(db);
    const input = form(a);
    const { id } = await ask(a, input);
    await logCall(db, a.counsellor, id, { note: "", status: "lost", lostReason: "Too far", nextCallOn: null, demoOn: null }, today);
    await eraseEnquiry(db, a.owner, id);
    await expect(admitStudent(db, a.counsellor, { ...input, enquiryId: id }, today)).rejects.toThrow("This family's details were removed.");
    expect(await getEnquiry(db, a.counsellor, id)).toMatchObject({ status: "lost", studentId: null });
  });

  it.concurrent("stops the same child being admitted twice, and leaves nothing half done", async ({ expect }) => {
    const a = await smallAcademy(db);
    const input = form(a);
    const first = await admitStudent(db, a.counsellor, input, today);
    await expect(admitStudent(db, a.counsellor, { ...input, name: " asha  verma" }, today)).rejects.toThrow(`already admitted (${first.admissionNo})`);
    expect(await db.select().from(students).where(eq(students.branchId, a.branch.id))).toHaveLength(1);
  });
});
