import { eq, getTableName, is } from "drizzle-orm";
import { PgTable } from "drizzle-orm/pg-core";
import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import * as schema from "@/db/schema";
import { createEnquiry, logCall } from "@/features/enquiries/service";
import { createExam, saveMarks } from "@/features/exams/service";
import { queueMessages } from "@/features/messages/service";
import { askQuestion } from "@/features/questions/service";
import { admitStudent } from "@/features/students/admission";
import { eraseStudent, markLeft } from "@/features/students/service";
import { smallAcademy, type Academy } from "../helpers/academy";
import { form, today } from "../helpers/admission";
import { testDb } from "../helpers/db";

let db: Db;
let a: Academy;
// These tests read every table, so each one gets a database of its own.
beforeEach(async () => { db = await testDb(); a = await smallAcademy(db); await db.insert(schema.settings).values({}); });

const asha = { name: "Asha Verma", parentName: "Sunita Verma", parentPhone: "9876500101", phone: "9876500111", school: "City School", dateOfBirth: "2010-05-02", address: "12 Civil Lines" };
const rohan = { name: "Rohan Gupta", parentName: "Meena Gupta", parentPhone: "9876500102", phone: "9876500112", school: "Model School", dateOfBirth: "2010-08-19", address: "7 Arera Colony" };
type Family = typeof asha;

/** A student who came through an enquiry, with everything the office writes down about a family. */
async function admit(family: Family) {
  const { name, parentName, parentPhone } = family;
  const enquiry = await createEnquiry(db, a.counsellor, {
    branchId: a.branch.id, studentName: name, parentName, phone: parentPhone, classLevel: "Class 10", courseId: null,
    source: "referral", referredBy: `A friend of ${name}`, message: `${name} wants evening classes`,
  }, today);
  await logCall(db, a.counsellor, enquiry.id, { note: `${parentName} will visit on Monday`, status: "contacted", nextCallOn: null, demoOn: null, lostReason: "" }, today);
  const { studentId } = await admitStudent(db, a.counsellor, form(a, { enquiryId: enquiry.id, ...family }), today);
  const [parent] = await db.select().from(schema.users).where(eq(schema.users.loginId, parentPhone));
  await askQuestion(db, parent, { studentId, about: "classes", body: `Can ${name} change to the evening?` }, today);
  await queueMessages(db, [{ studentId, kind: "absent", eventKey: `absent:${studentId}`, body: (to) => `${to.parent} ji, ${to.student} was absent.` }], today);
  const exam = await createExam(db, a.teacher, { batchId: a.batch.id, subjectId: a.subject.id, name: "Unit test", heldOn: today, maxMarks: 25 }, today);
  await saveMarks(db, a.teacher, exam.id, { [studentId]: { score: 20, absent: false, remark: `${name} is doing well` } });
  return studentId;
}

/** Every row, table by table, that still says something about this family. */
async function traces(family: Family) {
  const found: Record<string, unknown[]> = {};
  for (const table of Object.values(schema)) {
    if (!is(table, PgTable)) continue;
    const rows = (await db.select().from(table)).filter((row) => Object.values(family).some((word) => JSON.stringify(row).includes(word)));
    if (rows.length) found[getTableName(table)] = rows;
  }
  return found;
}

describe("removing a student's personal details", () => {
  it("leaves nothing about the family in any table", async () => {
    const studentId = await admit(asha);
    expect(Object.keys(await traces(asha)).sort()).toEqual(["consents", "enquiries", "enquiry_notes", "marks", "messages", "questions", "students", "users"]);
    await markLeft(db, a.manager, { studentId, leftOn: today, reason: "Asha Verma moved to Pune" }, today);
    await eraseStudent(db, a.owner, studentId, today);
    expect(await traces(asha)).toEqual({});
  });
  it("touches nothing of another family", async () => {
    const studentId = await admit(asha);
    await admit(rohan);
    const before = await traces(rohan);
    await markLeft(db, a.manager, { studentId, leftOn: today, reason: "Moved" }, today);
    await eraseStudent(db, a.owner, studentId, today);
    expect(await traces(rohan)).toEqual(before);
  });
});
