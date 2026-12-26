import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { users } from "@/db/schema";
import { createEnquiry } from "@/features/enquiries/service";
import { listStudents, updateGuardian } from "@/features/students/service";
import { addStudent, smallAcademy, type Academy } from "../helpers/academy";
import { testDb } from "../helpers/db";

let db: Db;
let a: Academy;
const today = "2026-12-25";
beforeAll(async () => { db = await testDb(); });
beforeEach(async () => { a = await smallAcademy(db); });

describe("a phone number", () => {
  it("that a colleague signs in with can't be changed through their child", async () => {
    const number = async () => (await db.select().from(users).where(eq(users.id, a.teacher.id)))[0].loginId;
    const before = await number();
    const { student } = await addStudent(db, a, { parentPhone: before });
    await expect(updateGuardian(db, a.counsellor, { studentId: student.id, userId: a.teacher.id, name: "x", phone: "9000066666", relation: "Father" }))
      .rejects.toThrow("This parent is on the staff list. Change their details there.");
    expect(await number()).toBe(before);
  });
  it("can ask from the website five times a day, also for the same child", async () => {
    const ask = () => createEnquiry(db, null, {
      branchId: a.branch.id, studentName: "Asha Verma", parentName: "Sunita Verma", phone: "9876522222", classLevel: "Class 10",
      courseId: null, source: "website", referredBy: "", message: "Please call",
    }, today);
    for (let i = 0; i < 5; i++) await ask();
    await expect(ask()).rejects.toThrow("We already have your request. We'll call you soon.");
  });
  it("doesn't help a teacher find a student, and neither does the parent's name", async () => {
    const { parentPhone } = await addStudent(db, a, { name: "Asha", parentName: "Sunita" });
    for (const search of [parentPhone, "Sunita"]) {
      expect(await listStudents(db, a.teacher, { view: "current", search }), search).toEqual([]);
      expect(await listStudents(db, a.counsellor, { view: "current", search }), search).toHaveLength(1);
    }
  });
});
