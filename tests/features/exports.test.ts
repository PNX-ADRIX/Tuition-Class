import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { saveAttendance } from "@/features/attendance/service";
import { createEnquiry, eraseEnquiry, logCall } from "@/features/enquiries/service";
import { attendanceSheets, collectionSheets, dueSheets, everythingSheets, studentRecordSheets, studentSheets } from "@/features/exports/service";
import { addCharge, cancelCharge, payRefund, recordPayment, studentFees } from "@/features/fees/service";
import { markLeft } from "@/features/students/service";
import { readExcel, toExcel, type Sheet } from "@/lib/excel";
import { addStudent, smallAcademy, type Academy } from "../helpers/academy";
import { testDb } from "../helpers/db";

let db: Db;
let a: Academy;
let s: Awaited<ReturnType<typeof addStudent>>;
const today = "2026-12-25";
beforeAll(async () => { db = await testDb(); });
beforeEach(async () => { a = await smallAcademy(db); s = await addStudent(db, a, { name: "Asha", parentName: "Sunita" }); });

/** Goes through a real file, the way the office will open it. */
const open = async (sheets: Sheet[]) => {
  const [head, ...rows] = await readExcel(await toExcel(sheets));
  return rows.map((row) => Object.fromEntries(head.map((name, i) => [name, row[i]])));
};
const pay = (rupees: number) => recordPayment(db, a.accountant, { planId: s.plan.id, amountPaise: rupees * 100 + 50, method: "cash", reference: "", receivedOn: today }, today);

describe("Excel files", () => {
  it("list students with the parent's number and the balance", async () => {
    await pay(6000);
    const [row] = await open(await studentSheets(db, a.manager, "current", today));
    expect(row).toMatchObject({ Name: "Asha", Batches: a.batch.name, Parent: "Sunita", "Parent mobile": s.parentPhone, "Balance (₹)": 17999.5 });
  });
  it("list receipts with real dates and amounts that add up in Excel", async () => {
    const { receiptNo } = await pay(6000);
    const [row] = await open(await collectionSheets(db, a.accountant, { from: today, to: today }));
    expect(row).toMatchObject({ Receipt: receiptNo, Student: "Asha", "Amount (₹)": 6000.5, Method: "Cash", Cancelled: null });
    expect(row.Date).toEqual(new Date("2026-12-25T00:00:00Z"));
  });
  it("list what was paid back, so the sums match the screens", async () => {
    await pay(24000 - 1);
    await markLeft(db, a.manager, { studentId: s.student.id, leftOn: today, reason: "Moved city" }, today);
    const [plan] = await studentFees(db, a.manager, s.student.id, today);
    const back = plan.refunds[0].amountPaise / 100;
    const refunds = async (sheets: Sheet[]) => open(sheets.filter((sheet) => sheet.name === "Refunds"));
    const owed = { For: a.course.name, "Amount (₹)": back, "Paid on": null };
    expect(await refunds(await studentRecordSheets(db, a.owner, s.student.id, today))).toEqual([expect.objectContaining(owed)]);
    expect(await refunds(await everythingSheets(db, a.owner))).toContainEqual(expect.objectContaining({ ...owed, "Admission no": s.student.admissionNo }));

    await payRefund(db, a.manager, plan.refunds[0].id, { method: "upi", reference: "612345678907" }, today);
    const paid = { "Amount (₹)": back, "Paid on": new Date("2026-12-25T00:00:00Z"), Method: "UPI", Reference: "612345678907" };
    expect(await refunds(await collectionSheets(db, a.accountant, { from: today, to: today }))).toEqual([expect.objectContaining({ ...paid, Student: "Asha", "Paid by": a.manager.name })]);
    expect(await refunds(await collectionSheets(db, a.accountant, { from: "2026-12-26", to: "2026-12-26" }))).toEqual([]);
    expect(await refunds(await studentRecordSheets(db, a.owner, s.student.id, today))).toEqual([expect.objectContaining(paid)]);
    expect(await refunds(await everythingSheets(db, a.owner))).toContainEqual(expect.objectContaining({ ...paid, Student: "Asha" }));
  });
  it("list extra charges in the academy's own copy, cancelled ones with the reason", async () => {
    const charge = (note: string) => addCharge(db, a.accountant, { planId: s.plan.id, kind: "books", note, amountPaise: 750_50, dueOn: today }, today);
    await charge("Physics");
    await cancelCharge(db, a.manager, (await charge("Maths")).id, "Not needed", today);
    const list = await open((await everythingSheets(db, a.owner)).filter((sheet) => sheet.name === "Charges"));
    expect(list.filter((row) => row["Admission no"] === s.student.admissionNo)).toEqual([
      expect.objectContaining({ For: "Books: Physics", "Amount (₹)": 750.5, Cancelled: null }),
      expect.objectContaining({ For: "Books: Maths", Cancelled: new Date("2026-12-25T00:00:00Z"), "Why cancelled": "Not needed" }),
    ]);
  });
  it("list what is overdue", async () => {
    const [row] = await open(await dueSheets(db, a.accountant, today));
    expect(row).toMatchObject({ Student: "Asha", "Overdue (₹)": 24000, "Days late": 268 });
  });
  it("show a month of attendance, one column for each class", async () => {
    await saveAttendance(db, a.teacher, { date: today, key: `s${a.slot.id}`, topic: "", marks: { [s.student.id]: "late" } }, today);
    const [row] = await open(await attendanceSheets(db, a.manager, { batchId: a.batch.id, month: "2026-12" }));
    expect(row).toMatchObject({ Name: "Asha", [`25 Dec ${a.subject.name}`]: "Late", "Attendance %": 100 });
  });
  it("show attendance only to people who mark it", async () => {
    const sheets = (actor: Academy["owner"]) => attendanceSheets(db, actor, { batchId: a.batch.id, month: "2026-12" });
    await expect(sheets(a.counsellor)).rejects.toThrow("You don't have access to this.");
    await expect(sheets(a.accountant)).rejects.toThrow("You don't have access to this.");
    await expect(sheets(a.teacher)).resolves.toHaveLength(1);
  });
  it("respect who may see what", async () => {
    await expect(collectionSheets(db, a.teacher, { from: today, to: today })).rejects.toThrow("You don't have access to this.");
    await expect(studentSheets(db, a.teacher, "current", today)).rejects.toThrow("You don't have access to this.");
    await expect(attendanceSheets(db, a.manager, { batchId: (await smallAcademy(db)).batch.id, month: "2026-12" })).rejects.toThrow("Not found");
    await expect(studentRecordSheets(db, a.manager, s.student.id, today)).rejects.toThrow("You don't have access to this.");
    await expect(everythingSheets(db, a.manager)).rejects.toThrow("You don't have access to this.");
  });
  it("hold everything about one student, for a family that asks", async () => {
    await pay(1000);
    const sheets = await studentRecordSheets(db, a.owner, s.student.id, today);
    expect(sheets.map((sheet) => sheet.name)).toEqual(["Details", "Parents", "Consent", "Batches", "Attendance", "Marks", "Fees", "Receipts", "Refunds", "Messages", "Questions"]);
    expect(await open(sheets)).toContainEqual({ Detail: "Name", Value: "Asha" });
  });
  it("say where an enquiry stands in the office's own words", async () => {
    const { id } = await createEnquiry(db, a.counsellor, { branchId: a.branch.id, studentName: "Ravi", parentName: "Meena", phone: "9876500021", classLevel: "Class 9", courseId: null, source: "phone", referredBy: "", message: "" }, today);
    await logCall(db, a.counsellor, id, { note: "", status: "lost", lostReason: "Too far", nextCallOn: null, demoOn: null }, today);
    const list = async () => open((await everythingSheets(db, a.owner)).filter((sheet) => sheet.name === "Enquiries"));
    expect(await list()).toContainEqual(expect.objectContaining({ Student: "Ravi", Status: "Not joining", "Why not": "Too far" }));

    await eraseEnquiry(db, a.owner, id);
    expect(await list()).toEqual([expect.objectContaining({ Student: "Removed", Class: "Class 9", Status: "Not joining" })]);
    expect(JSON.stringify(await list())).not.toMatch(/Ravi|Meena|9876500021|Too far/);
  });
  it("hold the whole academy, without a single password", async () => {
    const sheets = await everythingSheets(db, a.owner);
    expect(sheets.map((sheet) => sheet.name)).toEqual(expect.arrayContaining(["Students", "Parents", "Fee plans", "Receipts", "Attendance", "Marks", "Enquiries", "Staff"]));
    expect(JSON.stringify(sheets)).not.toMatch(/password|scrypt|not-a-real-hash/i);
  });
});
