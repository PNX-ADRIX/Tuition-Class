import { and, asc, between, desc, eq, inArray, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import {
  attendance, batches, branches, changes, charges, classes, consents, courses, enquiries, enrolments, exams, feePlans, guardians, marks, messages,
  payments, questions, refunds, students, subjects, users,
} from "@/db/schema";
import { attendanceFor, summarise } from "@/features/attendance/service";
import { studentsOn } from "@/features/batches/members";
import { getBatch } from "@/features/batches/service";
import { feesDue, planBalances, studentFees, takingsBetween } from "@/features/fees/service";
import { getStudent, listStudents, type StudentFilter } from "@/features/students/service";
import { addDays, addMonths, formatDate, formatTime } from "@/lib/dates";
import { makeSheet, type Sheet } from "@/lib/excel";
import { chargeName, MARK_NAMES, METHOD_NAMES, STATUS } from "@/lib/labels";
import { can, requirePermission, type Actor } from "@/lib/permissions";

/* Excel files for the office. Each checks who is asking, like the screens do. */

export async function studentSheets(db: Db, actor: Actor, view: StudentFilter["view"], today: string): Promise<Sheet[]> {
  requirePermission(actor, "students.contact");
  const list = await listStudents(db, actor, { view }, null);
  const money = can(actor, "fees.view") ? await planBalances(db, actor, {}, today) : null;
  const owed = (studentId: number) => money!.filter((plan) => plan.studentId === studentId).reduce((total, plan) => total + plan.balancePaise, 0);
  return [makeSheet(view === "left" ? "Students who left" : "Students", list, [
    { header: "Admission no", value: (s) => s.admissionNo },
    { header: "Name", width: 26, value: (s) => s.name },
    { header: "Class", width: 12, value: (s) => s.classLevel },
    { header: "Batches", width: 28, value: (s) => s.batchNames },
    { header: "Parent", width: 24, value: (s) => s.parentName },
    { header: "Parent mobile", value: (s) => s.parentPhone },
    { header: "Joined", kind: "date", value: (s) => s.joinedOn },
    { header: "Left", kind: "date", value: (s) => s.leftOn },
    ...(money ? [{ header: "Balance (₹)", kind: "money" as const, value: (s: { id: number }) => owed(s.id) }] : []),
  ])];
}

/** Money paid back to a family, the same in every file. */
const REFUND = [
  { header: "For", width: 26, value: (r: Refund) => r.title },
  { header: "Amount (₹)", kind: "money" as const, value: (r: Refund) => r.amountPaise },
  { header: "Paid on", kind: "date" as const, value: (r: Refund) => r.paidOn },
  { header: "Method", value: (r: Refund) => r.method && METHOD_NAMES[r.method] },
  { header: "Reference", width: 20, value: (r: Refund) => r.reference },
];
type Refund = Pick<typeof refunds.$inferSelect, "amountPaise" | "paidOn" | "method" | "reference"> & { title: string };

export async function collectionSheets(db: Db, actor: Actor, range: { from: string; to: string }): Promise<Sheet[]> {
  const { receipts, refunds: returned } = await takingsBetween(db, actor, range);
  return [makeSheet("Receipts", receipts, [
    { header: "Receipt", value: (p) => p.receiptNo },
    { header: "Date", kind: "date", value: (p) => p.receivedOn },
    { header: "Student", width: 26, value: (p) => p.studentName },
    { header: "Admission no", value: (p) => p.admissionNo },
    { header: "For", width: 26, value: (p) => p.title },
    { header: "Amount (₹)", kind: "money", value: (p) => p.amountPaise },
    { header: "Method", value: (p) => METHOD_NAMES[p.method] },
    { header: "Reference", width: 20, value: (p) => p.reference },
    { header: "Taken by", width: 20, value: (p) => p.takenBy },
    { header: "Cancelled", kind: "date", value: (p) => p.cancelledOn },
    { header: "Why cancelled", width: 28, value: (p) => p.cancelReason },
  ]), makeSheet("Refunds", returned, [
    { header: "Student", width: 26, value: (r) => r.studentName },
    ...REFUND,
    { header: "Paid by", width: 20, value: (r) => r.givenBy },
  ])];
}

export async function dueSheets(db: Db, actor: Actor, today: string): Promise<Sheet[]> {
  return [makeSheet("Fees due", await feesDue(db, actor, { view: "all" }, today), [
    { header: "Student", width: 26, value: (r) => r.studentName },
    { header: "Admission no", value: (r) => r.admissionNo },
    { header: "Batches", width: 28, value: (r) => r.batchNames },
    { header: "Parent", width: 24, value: (r) => r.parentName },
    { header: "Parent mobile", value: (r) => r.parentPhone },
    { header: "Balance (₹)", kind: "money", value: (r) => r.balancePaise },
    { header: "Overdue (₹)", kind: "money", value: (r) => r.overduePaise },
    { header: "Oldest due date", kind: "date", value: (r) => r.next?.dueOn ?? null },
    { header: "Days late", kind: "number", value: (r) => r.daysLate },
  ])];
}

/** One row for each student and one column for each class held in the month. */
export async function attendanceSheets(db: Db, actor: Actor, input: { batchId: number; month: string }): Promise<Sheet[]> {
  requirePermission(actor, "attendance.mark");
  const from = `${input.month}-01`;
  const to = addDays(addMonths(from, 1), -1);
  const batch = await getBatch(db, actor, input.batchId, from);
  const held = await db.select({ id: classes.id, date: classes.onDate, startTime: classes.startTime, subject: subjects.name }).from(classes)
    .innerJoin(subjects, eq(subjects.id, classes.subjectId))
    .where(and(eq(classes.batchId, input.batchId), eq(classes.status, "held"), between(classes.onDate, from, to))).orderBy(asc(classes.onDate), asc(classes.startTime));
  const [marked, first, last] = await Promise.all([
    held.length
      ? db.select({ classId: attendance.classId, studentId: students.id, mark: attendance.mark, name: students.name, admissionNo: students.admissionNo })
        .from(attendance).innerJoin(students, eq(students.id, attendance.studentId)).where(inArray(attendance.classId, held.map((c) => c.id)))
      : [],
    studentsOn(db, input.batchId, from),
    studentsOn(db, input.batchId, to),
  ]);
  const people = new Map([...first, ...last, ...marked.map((m) => ({ id: m.studentId, name: m.name, admissionNo: m.admissionNo }))].map((p) => [p.id, p]));
  const marksOf = (studentId: number) => marked.filter((m) => m.studentId === studentId);
  const title = (c: (typeof held)[number]) => {
    const day = `${formatDate(c.date).slice(0, -5)} ${c.subject}`;
    return held.filter((other) => other.date === c.date && other.subject === c.subject).length > 1 ? `${day} ${formatTime(c.startTime)}` : day;
  };
  return [makeSheet(batch.name.replace(/[[\]:*?/\\]/g, " ").slice(0, 31), [...people.values()].sort((x, y) => x.name.localeCompare(y.name)), [
    { header: "Name", width: 26, value: (p) => p.name },
    { header: "Admission no", value: (p) => p.admissionNo },
    ...held.map((c) => ({
      header: title(c), width: 14,
      value: (p: { id: number }) => { const m = marked.find((row) => row.classId === c.id && row.studentId === p.id); return m ? MARK_NAMES[m.mark] : null; },
    })),
    { header: "Attendance %", kind: "number", value: (p) => summarise(marksOf(p.id).map((m) => m.mark)).percent },
  ])];
}

/** Everything held on one student, for a family that asks for it. */
export async function studentRecordSheets(db: Db, actor: Actor, studentId: number, today: string): Promise<Sheet[]> {
  requirePermission(actor, "setup");
  const student = await getStudent(db, actor, studentId);
  const contact = student.contact!;
  const [fees, days, scores, sent, asked] = await Promise.all([
    studentFees(db, actor, studentId, today),
    attendanceFor(db, actor, studentId, { from: "2000-01-01", to: "2999-12-31" }),
    db.select({ test: exams.name, subject: subjects.name, heldOn: exams.heldOn, score: marks.score, max: exams.maxMarks, remark: marks.remark }).from(marks)
      .innerJoin(exams, eq(exams.id, marks.examId)).innerJoin(subjects, eq(subjects.id, exams.subjectId)).where(eq(marks.studentId, studentId)).orderBy(desc(exams.heldOn)),
    db.select().from(messages).where(eq(messages.studentId, studentId)).orderBy(desc(messages.id)),
    db.select().from(questions).where(eq(questions.studentId, studentId)).orderBy(desc(questions.id)),
  ]);
  const details: [string, string | null][] = [
    ["Name", student.name], ["Admission no", student.admissionNo], ["Branch", student.branchName], ["Class", student.classLevel], ["School", student.school],
    ["Date of birth", student.dateOfBirth && formatDate(student.dateOfBirth)], ["Mobile", contact.phone], ["Address", contact.address],
    ["Joined", formatDate(student.joinedOn)], ["Left", student.leftOn && formatDate(student.leftOn)], ["Why they left", student.leftReason],
    ["Papers seen", contact.documents.map((paper) => paper.kind).join(", ")],
  ];
  return [
    makeSheet("Details", details, [{ header: "Detail", width: 20, value: ([name]) => name }, { header: "Value", width: 50, value: ([, value]) => value }]),
    makeSheet("Parents", contact.guardians, [
      { header: "Name", width: 26, value: (g) => g.name }, { header: "Relation", value: (g) => g.relation }, { header: "Mobile", value: (g) => g.phone },
    ]),
    makeSheet("Consent", contact.consents, [
      { header: "For", width: 24, value: (c) => (c.kind === "data" ? "Keeping this record" : "WhatsApp messages") }, { header: "Given by", width: 24, value: (c) => c.givenBy },
      { header: "Given", kind: "date", value: (c) => c.givenOn }, { header: "Withdrawn", kind: "date", value: (c) => c.withdrawnOn },
    ]),
    makeSheet("Batches", student.batches, [
      { header: "Batch", width: 26, value: (b) => b.name }, { header: "Course", width: 26, value: (b) => b.courseName },
      { header: "Joined", kind: "date", value: (b) => b.joinedOn }, { header: "Left", kind: "date", value: (b) => b.leftOn },
    ]),
    makeSheet("Attendance", days.days, [
      { header: "Date", kind: "date", value: (d) => d.date }, { header: "Subject", width: 20, value: (d) => d.subjectName },
      { header: "Batch", width: 26, value: (d) => d.batchName }, { header: "Mark", value: (d) => MARK_NAMES[d.mark] },
    ]),
    makeSheet("Marks", scores, [
      { header: "Test", width: 26, value: (m) => m.test }, { header: "Subject", width: 20, value: (m) => m.subject }, { header: "Date", kind: "date", value: (m) => m.heldOn },
      { header: "Marks", kind: "number", value: (m) => m.score }, { header: "Out of", kind: "number", value: (m) => m.max }, { header: "Remark", width: 30, value: (m) => m.remark },
    ]),
    makeSheet("Fees", fees.flatMap((plan) => plan.ledger.lines.map((line) => ({ ...line, title: plan.title }))), [
      { header: "Course", width: 26, value: (l) => l.title }, { header: "For", width: 20, value: (l) => l.label }, { header: "Due", kind: "date", value: (l) => l.dueOn },
      { header: "Amount (₹)", kind: "money", value: (l) => l.amountPaise }, { header: "Left to pay (₹)", kind: "money", value: (l) => l.leftPaise },
    ]),
    makeSheet("Receipts", fees.flatMap((plan) => plan.payments), [
      { header: "Receipt", value: (p) => p.receiptNo }, { header: "Date", kind: "date", value: (p) => p.receivedOn }, { header: "Amount (₹)", kind: "money", value: (p) => p.amountPaise },
      { header: "Method", value: (p) => METHOD_NAMES[p.method] }, { header: "Cancelled", kind: "date", value: (p) => p.cancelledOn },
    ]),
    makeSheet("Refunds", fees.flatMap((plan) => plan.refunds.map((row) => ({ ...row, title: plan.title }))), [{ header: "To pay by", kind: "date", value: (r) => r.dueOn }, ...REFUND]),
    makeSheet("Messages", sent, [
      { header: "Written", kind: "date", value: (m) => m.createdOn }, { header: "To", width: 24, value: (m) => m.toName }, { header: "Status", value: (m) => m.status },
      { header: "Message", width: 80, value: (m) => m.body },
    ]),
    makeSheet("Questions", asked, [
      { header: "Asked", kind: "date", value: (q) => q.createdOn }, { header: "Question", width: 60, value: (q) => q.body }, { header: "Answer", width: 60, value: (q) => q.reply },
    ]),
  ];
}

/** The academy's own copy of everything, so nobody is locked in. */
export async function everythingSheets(db: Db, actor: Actor): Promise<Sheet[]> {
  requirePermission(actor, "setup");
  const student = { studentName: students.name, admissionNo: students.admissionNo };
  const [people, parents, places, plans, extra, receipts, returned, days, scores, asked, staff, history] = await Promise.all([
    db.select({ ...student, classLevel: students.classLevel, school: students.school, dateOfBirth: students.dateOfBirth, phone: students.phone, address: students.address, joinedOn: students.joinedOn, leftOn: students.leftOn, branchName: branches.name })
      .from(students).innerJoin(branches, eq(branches.id, students.branchId)).orderBy(asc(students.admissionNo)),
    db.select({ ...student, name: users.name, phone: users.phone, relation: guardians.relation, agreed: sql<string>`coalesce((select string_agg(${consents.kind}, ', ') from ${consents} where ${consents.studentId} = ${students.id} and ${consents.withdrawnOn} is null), '')` })
      .from(guardians).innerJoin(students, eq(students.id, guardians.studentId)).innerJoin(users, eq(users.id, guardians.userId)).orderBy(asc(students.admissionNo)),
    db.select({ ...student, batchName: batches.name, courseName: courses.name, joinedOn: enrolments.joinedOn, leftOn: enrolments.leftOn })
      .from(enrolments).innerJoin(students, eq(students.id, enrolments.studentId)).innerJoin(batches, eq(batches.id, enrolments.batchId)).innerJoin(courses, eq(courses.id, batches.courseId)).orderBy(asc(students.admissionNo)),
    db.select({ ...student, title: feePlans.title, feePaise: feePlans.feePaise, discountPaise: feePlans.discountPaise, discountReason: feePlans.discountReason, openingPaidPaise: feePlans.openingPaidPaise, startsOn: feePlans.startsOn, endsOn: feePlans.endsOn, closedOn: feePlans.closedOn, closedFeePaise: feePlans.closedFeePaise })
      .from(feePlans).innerJoin(students, eq(students.id, feePlans.studentId)).orderBy(asc(students.admissionNo)),
    db.select({ ...student, title: feePlans.title, kind: charges.kind, note: charges.note, dueOn: charges.dueOn, amountPaise: charges.amountPaise, cancelledOn: charges.cancelledOn, cancelReason: charges.cancelReason })
      .from(charges).innerJoin(feePlans, eq(feePlans.id, charges.planId)).innerJoin(students, eq(students.id, feePlans.studentId)).orderBy(asc(charges.id)),
    db.select({ ...student, receiptNo: payments.receiptNo, receivedOn: payments.receivedOn, amountPaise: payments.amountPaise, method: payments.method, reference: payments.reference, cancelledOn: payments.cancelledOn, cancelReason: payments.cancelReason })
      .from(payments).innerJoin(feePlans, eq(feePlans.id, payments.planId)).innerJoin(students, eq(students.id, feePlans.studentId)).orderBy(asc(payments.id)),
    db.select({ ...student, title: feePlans.title, dueOn: refunds.dueOn, amountPaise: refunds.amountPaise, paidOn: refunds.paidOn, method: refunds.method, reference: refunds.reference })
      .from(refunds).innerJoin(feePlans, eq(feePlans.id, refunds.planId)).innerJoin(students, eq(students.id, feePlans.studentId)).orderBy(asc(refunds.id)),
    db.select({ ...student, date: classes.onDate, startTime: classes.startTime, batchName: batches.name, subject: subjects.name, mark: attendance.mark })
      .from(attendance).innerJoin(students, eq(students.id, attendance.studentId)).innerJoin(classes, eq(classes.id, attendance.classId)).innerJoin(batches, eq(batches.id, classes.batchId)).innerJoin(subjects, eq(subjects.id, classes.subjectId)).orderBy(asc(classes.onDate), asc(students.admissionNo)),
    db.select({ ...student, test: exams.name, heldOn: exams.heldOn, batchName: batches.name, subject: subjects.name, score: marks.score, max: exams.maxMarks })
      .from(marks).innerJoin(students, eq(students.id, marks.studentId)).innerJoin(exams, eq(exams.id, marks.examId)).innerJoin(batches, eq(batches.id, exams.batchId)).innerJoin(subjects, eq(subjects.id, exams.subjectId)).orderBy(asc(exams.heldOn), asc(students.admissionNo)),
    db.select({ name: enquiries.studentName, parentName: enquiries.parentName, phone: enquiries.phone, classLevel: enquiries.classLevel, source: enquiries.source, status: enquiries.status, createdOn: enquiries.createdOn, lostReason: enquiries.lostReason }).from(enquiries).orderBy(asc(enquiries.id)),
    db.select({ name: users.name, role: users.role, phone: users.phone, branchName: branches.name, active: users.active }).from(users).leftJoin(branches, eq(branches.id, users.branchId)).where(sql`${users.role} not in ('parent', 'student')`).orderBy(asc(users.name)),
    db.select({ at: changes.at, who: users.name, action: changes.action, entity: changes.entity, entityId: changes.entityId }).from(changes).leftJoin(users, eq(users.id, changes.actorId)).orderBy(desc(changes.id)).limit(20_000),
  ]);
  const who = [
    { header: "Admission no", value: (r: { admissionNo: string }) => r.admissionNo },
    { header: "Student", width: 26, value: (r: { studentName: string }) => r.studentName },
  ];
  return [
    makeSheet("Students", people, [...who,
      { header: "Class", value: (r) => r.classLevel }, { header: "Branch", value: (r) => r.branchName }, { header: "School", width: 24, value: (r) => r.school },
      { header: "Date of birth", kind: "date", value: (r) => r.dateOfBirth }, { header: "Mobile", value: (r) => r.phone }, { header: "Address", width: 36, value: (r) => r.address },
      { header: "Joined", kind: "date", value: (r) => r.joinedOn }, { header: "Left", kind: "date", value: (r) => r.leftOn }]),
    makeSheet("Parents", parents, [...who, { header: "Parent", width: 26, value: (r) => r.name }, { header: "Mobile", value: (r) => r.phone }, { header: "Relation", value: (r) => r.relation }, { header: "Agreed to", width: 20, value: (r) => r.agreed }]),
    makeSheet("Batches", places, [...who, { header: "Batch", width: 26, value: (r) => r.batchName }, { header: "Course", width: 26, value: (r) => r.courseName }, { header: "Joined", kind: "date", value: (r) => r.joinedOn }, { header: "Left", kind: "date", value: (r) => r.leftOn }]),
    makeSheet("Fee plans", plans, [...who,
      { header: "Course", width: 26, value: (r) => r.title }, { header: "Fee (₹)", kind: "money", value: (r) => r.feePaise }, { header: "Discount (₹)", kind: "money", value: (r) => r.discountPaise },
      { header: "Reason", width: 24, value: (r) => r.discountReason }, { header: "Paid earlier (₹)", kind: "money", value: (r) => r.openingPaidPaise }, { header: "From", kind: "date", value: (r) => r.startsOn },
      { header: "To", kind: "date", value: (r) => r.endsOn }, { header: "Closed", kind: "date", value: (r) => r.closedOn }, { header: "Fee used (₹)", kind: "money", value: (r) => r.closedFeePaise }]),
    makeSheet("Charges", extra, [...who,
      { header: "Course", width: 26, value: (r) => r.title }, { header: "For", width: 24, value: chargeName }, { header: "Due", kind: "date", value: (r) => r.dueOn }, { header: "Amount (₹)", kind: "money", value: (r) => r.amountPaise },
      { header: "Cancelled", kind: "date", value: (r) => r.cancelledOn }, { header: "Why cancelled", width: 28, value: (r) => r.cancelReason }]),
    makeSheet("Receipts", receipts, [{ header: "Receipt", value: (r) => r.receiptNo }, ...who,
      { header: "Date", kind: "date", value: (r) => r.receivedOn }, { header: "Amount (₹)", kind: "money", value: (r) => r.amountPaise }, { header: "Method", value: (r) => METHOD_NAMES[r.method] },
      { header: "Reference", width: 20, value: (r) => r.reference }, { header: "Cancelled", kind: "date", value: (r) => r.cancelledOn }, { header: "Why cancelled", width: 28, value: (r) => r.cancelReason }]),
    makeSheet("Refunds", returned, [...who, { header: "To pay by", kind: "date", value: (r) => r.dueOn }, ...REFUND]),
    makeSheet("Attendance", days, [...who, { header: "Date", kind: "date", value: (r) => r.date }, { header: "Time", value: (r) => r.startTime }, { header: "Batch", width: 26, value: (r) => r.batchName }, { header: "Subject", value: (r) => r.subject }, { header: "Mark", value: (r) => MARK_NAMES[r.mark] }]),
    makeSheet("Marks", scores, [...who, { header: "Test", width: 24, value: (r) => r.test }, { header: "Date", kind: "date", value: (r) => r.heldOn }, { header: "Batch", width: 26, value: (r) => r.batchName }, { header: "Subject", value: (r) => r.subject }, { header: "Marks", kind: "number", value: (r) => r.score }, { header: "Out of", kind: "number", value: (r) => r.max }]),
    makeSheet("Enquiries", asked, [
      { header: "Student", width: 26, value: (r) => r.name }, { header: "Parent", width: 24, value: (r) => r.parentName }, { header: "Mobile", value: (r) => r.phone }, { header: "Class", value: (r) => r.classLevel },
      { header: "From", value: (r) => r.source }, { header: "Status", value: (r) => STATUS[r.status].label }, { header: "Date", kind: "date", value: (r) => r.createdOn }, { header: "Why not", width: 28, value: (r) => r.lostReason }]),
    makeSheet("Staff", staff, [{ header: "Name", width: 26, value: (r) => r.name }, { header: "Role", value: (r) => r.role }, { header: "Mobile", value: (r) => r.phone }, { header: "Branch", value: (r) => r.branchName }, { header: "Active", value: (r) => (r.active ? "Yes" : "No") }]),
    makeSheet("History", history, [
      { header: "When", width: 24, value: (r) => r.at.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }) }, { header: "Who", width: 24, value: (r) => r.who },
      { header: "What", width: 28, value: (r) => r.action }, { header: "On", value: (r) => `${r.entity} ${r.entityId}` }]),
  ];
}
