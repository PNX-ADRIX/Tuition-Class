import { eq } from "drizzle-orm";
import { beforeAll, describe, it } from "vitest";
import type { Db } from "@/db/client";
import { consents, enrolments, feePlans, guardians, instalments, settings, students, users } from "@/db/schema";
import { createEnquiry, getEnquiry } from "@/features/enquiries/service";
import { admitStudent } from "@/features/students/admission";
import { signIn } from "@/lib/auth/service";
import { smallAcademy } from "../helpers/academy";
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
    expect(second.parent).toEqual({ loginId: row.phone, password: null });
    const links = await db.select().from(guardians).innerJoin(users, eq(users.id, guardians.userId)).where(eq(users.phone, row.phone!));
    expect(links).toHaveLength(2);
  });

  it.concurrent("moves the enquiry to joined and links it", async ({ expect }) => {
    const a = await smallAcademy(db);
    const input = form(a);
    const { id } = await createEnquiry(db, a.counsellor, { branchId: a.branch.id, studentName: input.name, parentName: input.parentName, phone: input.parentPhone, classLevel: "Class 10", courseId: null, source: "phone", referredBy: "", message: "" }, today);
    const result = await admitStudent(db, a.counsellor, { ...input, enquiryId: id }, today);
    expect(await getEnquiry(db, a.counsellor, id)).toMatchObject({ status: "joined", studentId: result.studentId, nextCallOn: null });
    await expect(admitStudent(db, a.counsellor, { ...input, name: "Another", enquiryId: id }, today)).rejects.toThrow("This enquiry has already joined.");
  });

  it.concurrent("stops the same child being admitted twice, and leaves nothing half done", async ({ expect }) => {
    const a = await smallAcademy(db);
    const input = form(a);
    const first = await admitStudent(db, a.counsellor, input, today);
    await expect(admitStudent(db, a.counsellor, { ...input, name: " asha  verma" }, today)).rejects.toThrow(`already admitted (${first.admissionNo})`);
    expect(await db.select().from(students).where(eq(students.branchId, a.branch.id))).toHaveLength(1);
  });
});
