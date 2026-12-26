import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { settings } from "@/db/schema";
import { attendanceFor } from "@/features/attendance/service";
import { createEnquiry } from "@/features/enquiries/service";
import { resultsFor, upcomingExams } from "@/features/exams/service";
import { claimPayment, rejectClaim, waitingClaims } from "@/features/fees/claims";
import { getReceipt, recordPayment, studentFees } from "@/features/fees/service";
import { countWaiting } from "@/features/messages/service";
import { askQuestion, listQuestions } from "@/features/questions/service";
import {
  addGuardian, enrolStudent, getStudent, leavingPreview, markLeft, moveToBatch, removeGuardian, saveDocuments, setConsent, setMainGuardian,
  updateGuardian, updateStudent,
} from "@/features/students/service";
import { addBatch, addStudent, smallAcademy, type Academy } from "../helpers/academy";
import { testDb } from "../helpers/db";

let db: Db;
let here: Academy;
let there: Academy;
let s: Awaited<ReturnType<typeof addStudent>>;
const today = "2026-12-25";
beforeAll(async () => { db = await testDb(); await db.insert(settings).values({}); });
// A student in one branch, and people in every role in another.
beforeEach(async () => { here = await smallAcademy(db); there = await smallAcademy(db); s = await addStudent(db, here); });

const pay = () => recordPayment(db, here.accountant, { planId: s.plan.id, amountPaise: 6_000_00, method: "cash", reference: "", receivedOn: today }, today);

describe("a student of another branch", () => {
  it("can't be opened", async () => {
    await expect(getStudent(db, there.manager, s.student.id)).rejects.toThrow("Not found");
  });
  it("can't be corrected", async () => {
    const details = { name: "x", classLevel: "x", school: "", dateOfBirth: null, phone: "", address: "" };
    await expect(updateStudent(db, there.counsellor, s.student.id, details, today)).rejects.toThrow("Not found");
    await expect(saveDocuments(db, there.counsellor, { studentId: s.student.id, kinds: ["photo"] }, today)).rejects.toThrow("Not found");
    await expect(setConsent(db, there.counsellor, { studentId: s.student.id, kind: "whatsapp", given: false, by: "" }, today)).rejects.toThrow("Not found");
  });
  it("can't get other parents, or other numbers for them", async () => {
    const link = { studentId: s.student.id, userId: s.parent.id };
    await expect(addGuardian(db, there.counsellor, { studentId: s.student.id, name: "x", phone: "9000077777", relation: "Father" })).rejects.toThrow("Not found");
    await expect(updateGuardian(db, there.counsellor, { ...link, name: "x", phone: "9000088888", relation: "Mother" })).rejects.toThrow("Not found");
    await expect(setMainGuardian(db, there.counsellor, link)).rejects.toThrow("Not found");
    await expect(removeGuardian(db, there.counsellor, link)).rejects.toThrow("Not found");
  });
  it("can't be taken into a batch there", async () => {
    const theirs = await addBatch(db, there.branch.id, { courseId: here.course.id });
    const join = { studentId: s.student.id, batchId: there.batch.id, joinedOn: today, discountPaise: 0, discountReason: "", instalments: 1, firstDueOn: today };
    await expect(moveToBatch(db, there.counsellor, { studentId: s.student.id, fromBatchId: here.batch.id, toBatchId: theirs.id, onDate: today })).rejects.toThrow("Not found");
    await expect(enrolStudent(db, there.counsellor, join, today)).rejects.toThrow("Not found");
  });
  it("can't be marked as left", async () => {
    await expect(leavingPreview(db, there.manager, s.student.id, today)).rejects.toThrow("Not found");
    await expect(markLeft(db, there.manager, { studentId: s.student.id, leftOn: today, reason: "Moved" }, today)).rejects.toThrow("Not found");
  });
  it("shows no fees and no receipts", async () => {
    const receipt = await pay();
    await expect(studentFees(db, there.accountant, s.student.id, today)).rejects.toThrow("Not found");
    await expect(getReceipt(db, there.accountant, receipt.id)).rejects.toThrow("Not found");
  });
  it("shows no attendance, no marks and no coming tests", async () => {
    await expect(attendanceFor(db, there.manager, s.student.id, { from: today, to: today })).rejects.toThrow("Not found");
    await expect(resultsFor(db, there.manager, s.student.id)).rejects.toThrow("Not found");
    await expect(upcomingExams(db, there.manager, s.student.id, today)).rejects.toThrow("Not found");
  });
});

describe("the office work of another branch", () => {
  it("keeps its families' questions to itself", async () => {
    await askQuestion(db, s.parent, { studentId: s.student.id, about: "fees", body: "Can I pay on the 5th?" }, today);
    expect(await listQuestions(db, here.counsellor, "open")).toHaveLength(1);
    expect(await listQuestions(db, there.counsellor, "open")).toEqual([]);
  });
  it("isn't in the number of messages to send", async () => {
    await pay();
    expect(await countWaiting(db, here.accountant)).toBe(1);
    expect(await countWaiting(db, there.accountant)).toBe(0);
  });
  it("gets no enquiries from people who don't work there", async () => {
    const enquiry = {
      branchId: here.branch.id, studentName: "Rohan Gupta", parentName: "Meena Gupta", phone: "9876543210", classLevel: "Class 10",
      courseId: null, source: "walk-in" as const, referredBy: "", message: "",
    };
    await expect(createEnquiry(db, there.counsellor, enquiry, today)).rejects.toThrow("Not found");
    await expect(createEnquiry(db, here.counsellor, enquiry, today)).resolves.toBeTruthy();
  });
  it("has UPI payments that only its own people can turn down", async () => {
    const { id } = await claimPayment(db, s.parent, { planId: s.plan.id, amountPaise: 6_000_00, reference: "400000000001" }, today);
    await expect(rejectClaim(db, there.accountant, id, "Not in our bank statement")).rejects.toThrow("Not found");
    expect((await waitingClaims(db, here.accountant)).map((claim) => claim.id)).toEqual([id]);
  });
});
