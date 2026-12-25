import { sql } from "drizzle-orm";
import {
  boolean, check, date, index, integer, jsonb, numeric, pgTable, primaryKey, text, timestamp, unique, uniqueIndex,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";

/*
  Money is whole paise. Dates are "YYYY-MM-DD" and times "HH:MM", both as India sees them.
  Column names are the snake_case form of the keys (see `casing` in client.ts and drizzle.config.ts).
*/

export const ROLES = ["owner", "manager", "counsellor", "accountant", "teacher", "parent", "student"] as const;
export type Role = (typeof ROLES)[number];

export const ENQUIRY_STATUSES = ["new", "contacted", "demo", "joined", "lost"] as const;
export type EnquiryStatus = (typeof ENQUIRY_STATUSES)[number];
export const ENQUIRY_SOURCES = ["website", "walk-in", "phone", "referral", "social", "other"] as const;
export type EnquirySource = (typeof ENQUIRY_SOURCES)[number];

export const ATTENDANCE = ["present", "late", "absent", "leave"] as const;
export type AttendanceMark = (typeof ATTENDANCE)[number];

export const PAYMENT_METHODS = ["cash", "upi", "cheque", "card", "bank"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export const CHARGE_KINDS = ["late", "books", "exam", "other"] as const;
export type ChargeKind = (typeof CHARGE_KINDS)[number];

export const CONSENT_KINDS = ["data", "whatsapp"] as const;
export type ConsentKind = (typeof CONSENT_KINDS)[number];
export const DOCUMENT_KINDS = ["photo", "id", "marksheet", "address"] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];

export const AUDIENCES = ["everyone", "staff", "families"] as const;
export type Audience = (typeof AUDIENCES)[number];
export const MESSAGE_KINDS = ["absent", "fee", "receipt"] as const;
export type MessageKind = (typeof MESSAGE_KINDS)[number];

const id = () => integer().primaryKey().generatedAlwaysAsIdentity();
const day = () => date({ mode: "string" });
const moment = () => timestamp({ withTimezone: true });
const createdAt = () => moment().notNull().defaultNow();
const clock = (column: AnyPgColumn) => sql`${column} ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'`;

/* ---------- The academy ---------- */

export const settings = pgTable("settings", {
  id: integer().primaryKey().default(1),
  name: text().notNull().default("Ingenious Academy"),
  /** Starts admission and receipt numbers: IA-2026-0001, IA/2026-27/0001. */
  code: text().notNull().default("IA"),
  headline: text().notNull().default(""),
  about: text().notNull().default(""),
  phone: text().notNull().default(""),
  whatsapp: text().notNull().default(""),
  email: text().notNull().default(""),
  officeHours: text().notNull().default(""),
  upiId: text().notNull().default(""),
  gstin: text().notNull().default(""),
  /** Days from the due date on which a fee reminder is written. */
  reminderDays: jsonb().$type<number[]>().notNull().default([-3, 0, 3, 7]),
  refundWithinDays: integer().notNull().default(10),
  /** Some states set a lowest age for coaching centres. Empty means no check. */
  minimumAge: integer(),
  feePolicy: text().notNull().default(""),
  remindersWrittenOn: day(),
  /** True while the sample academy is loaded: WhatsApp and UPI links are off. */
  isSample: boolean().notNull().default(false),
}, (t) => [check("settings_one_row", sql`${t.id} = 1`)]);

export const branches = pgTable("branches", {
  id: id(),
  name: text().notNull().unique(),
  area: text().notNull().default(""),
  city: text().notNull().default(""),
  phone: text().notNull().default(""),
  active: boolean().notNull().default(true),
});

export const rooms = pgTable("rooms", {
  id: id(),
  branchId: integer().notNull().references(() => branches.id),
  name: text().notNull(),
  seats: integer().notNull(),
}, (t) => [unique().on(t.branchId, t.name), check("rooms_seats", sql`${t.seats} > 0`)]);

/* ---------- People who sign in ---------- */

export const users = pgTable("users", {
  id: id(),
  role: text({ enum: ROLES }).notNull(),
  name: text().notNull(),
  /** Mobile number for staff and parents, admission number for students. */
  loginId: text().notNull().unique(),
  phone: text(),
  passwordHash: text().notNull(),
  mustChangePassword: boolean().notNull().default(true),
  /** Empty for the owner (all branches), parents and students. */
  branchId: integer().references(() => branches.id),
  active: boolean().notNull().default(true),
  failedTries: integer().notNull().default(0),
  lockedUntil: moment(),
  createdAt: createdAt(),
}, (t) => [index().on(t.role)]);

export const sessions = pgTable("sessions", {
  tokenHash: text().primaryKey(),
  userId: integer().notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: moment().notNull(),
  createdAt: createdAt(),
}, (t) => [index().on(t.userId)]);

export const teacherProfiles = pgTable("teacher_profiles", {
  userId: integer().primaryKey().references(() => users.id, { onDelete: "cascade" }),
  qualification: text().notNull().default(""),
  teaches: text().notNull().default(""),
  about: text().notNull().default(""),
  onWebsite: boolean().notNull().default(false),
});

/* ---------- Courses, batches, timetable ---------- */

export const subjects = pgTable("subjects", {
  id: id(),
  name: text().notNull().unique(),
});

export const courses = pgTable("courses", {
  id: id(),
  name: text().notNull().unique(),
  classLevel: text().notNull(),
  teaches: text().notNull().default(""),
  summary: text().notNull().default(""),
  months: integer().notNull(),
  feePaise: integer().notNull(),
  onWebsite: boolean().notNull().default(false),
  active: boolean().notNull().default(true),
}, (t) => [check("courses_fee", sql`${t.feePaise} >= 0`), check("courses_months", sql`${t.months} > 0`)]);

export const batches = pgTable("batches", {
  id: id(),
  branchId: integer().notNull().references(() => branches.id),
  courseId: integer().notNull().references(() => courses.id),
  name: text().notNull(),
  seats: integer().notNull(),
  startsOn: day().notNull(),
  endsOn: day().notNull(),
}, (t) => [
  unique().on(t.branchId, t.name),
  check("batches_seats", sql`${t.seats} > 0`),
  check("batches_dates", sql`${t.endsOn} > ${t.startsOn}`),
]);

/** One weekly class. A changed timetable closes the old row, so past days stay as they were. */
export const slots = pgTable("slots", {
  id: id(),
  batchId: integer().notNull().references(() => batches.id),
  weekday: integer().notNull(),
  startTime: text().notNull(),
  endTime: text().notNull(),
  subjectId: integer().notNull().references(() => subjects.id),
  teacherId: integer().notNull().references(() => users.id),
  roomId: integer().references(() => rooms.id),
  fromDate: day().notNull(),
  toDate: day(),
}, (t) => [
  index().on(t.batchId), index().on(t.teacherId),
  check("slots_weekday", sql`${t.weekday} between 1 and 7`),
  check("slots_times", sql`${clock(t.startTime)} and ${clock(t.endTime)} and ${t.startTime} < ${t.endTime}`),
]);

/** A class on one date. A plain weekly class has no row until something happens to it. */
export const classes = pgTable("classes", {
  id: id(),
  batchId: integer().notNull().references(() => batches.id),
  slotId: integer().references(() => slots.id),
  onDate: day().notNull(),
  startTime: text().notNull(),
  endTime: text().notNull(),
  subjectId: integer().notNull().references(() => subjects.id),
  teacherId: integer().notNull().references(() => users.id),
  roomId: integer().references(() => rooms.id),
  status: text({ enum: ["planned", "held", "cancelled"] }).notNull().default("planned"),
  topic: text().notNull().default(""),
  cancelReason: text().notNull().default(""),
}, (t) => [
  uniqueIndex("classes_slot_date").on(t.slotId, t.onDate),
  index().on(t.onDate), index().on(t.batchId, t.onDate),
  check("classes_times", sql`${clock(t.startTime)} and ${clock(t.endTime)} and ${t.startTime} < ${t.endTime}`),
]);

/* ---------- Students ---------- */

export const students = pgTable("students", {
  id: id(),
  admissionNo: text().notNull().unique(),
  userId: integer().references(() => users.id),
  branchId: integer().notNull().references(() => branches.id),
  name: text().notNull(),
  classLevel: text().notNull(),
  school: text().notNull().default(""),
  dateOfBirth: day(),
  phone: text(),
  address: text().notNull().default(""),
  joinedOn: day().notNull(),
  leftOn: day(),
  leftReason: text().notNull().default(""),
  /** Set when the personal details were removed at the family's request. */
  erasedOn: day(),
  createdAt: createdAt(),
}, (t) => [index().on(t.branchId), index().on(t.name)]);

export const guardians = pgTable("guardians", {
  studentId: integer().notNull().references(() => students.id),
  userId: integer().notNull().references(() => users.id),
  relation: text().notNull(),
  /** The parent who gets the WhatsApp messages. */
  isMain: boolean().notNull().default(true),
}, (t) => [primaryKey({ columns: [t.studentId, t.userId] }), index().on(t.userId)]);

export const consents = pgTable("consents", {
  id: id(),
  studentId: integer().notNull().references(() => students.id),
  kind: text({ enum: CONSENT_KINDS }).notNull(),
  givenBy: text().notNull(),
  givenOn: day().notNull(),
  withdrawnOn: day(),
  recordedBy: integer().references(() => users.id),
}, (t) => [index().on(t.studentId)]);

export const documents = pgTable("documents", {
  studentId: integer().notNull().references(() => students.id),
  kind: text({ enum: DOCUMENT_KINDS }).notNull(),
  receivedOn: day().notNull(),
}, (t) => [primaryKey({ columns: [t.studentId, t.kind] })]);

export const enrolments = pgTable("enrolments", {
  id: id(),
  studentId: integer().notNull().references(() => students.id),
  batchId: integer().notNull().references(() => batches.id),
  joinedOn: day().notNull(),
  /** First day the student is no longer in the batch. */
  leftOn: day(),
}, (t) => [
  uniqueIndex("enrolments_one_open").on(t.studentId, t.batchId).where(sql`${t.leftOn} is null`),
  index().on(t.batchId),
]);

/* ---------- Enquiries ---------- */

export const enquiries = pgTable("enquiries", {
  id: id(),
  branchId: integer().notNull().references(() => branches.id),
  studentName: text().notNull(),
  parentName: text().notNull().default(""),
  phone: text().notNull(),
  classLevel: text().notNull(),
  courseId: integer().references(() => courses.id),
  source: text({ enum: ENQUIRY_SOURCES }).notNull(),
  referredBy: text().notNull().default(""),
  message: text().notNull().default(""),
  status: text({ enum: ENQUIRY_STATUSES }).notNull().default("new"),
  assignedTo: integer().references(() => users.id),
  nextCallOn: day(),
  demoOn: day(),
  lostReason: text().notNull().default(""),
  studentId: integer().references(() => students.id),
  createdOn: day().notNull(),
  createdAt: createdAt(),
}, (t) => [index().on(t.phone), index().on(t.status), index().on(t.nextCallOn)]);

export const enquiryNotes = pgTable("enquiry_notes", {
  id: id(),
  enquiryId: integer().notNull().references(() => enquiries.id, { onDelete: "cascade" }),
  authorId: integer().references(() => users.id),
  body: text().notNull(),
  createdAt: createdAt(),
}, (t) => [index().on(t.enquiryId)]);

/* ---------- Attendance ---------- */

export const attendance = pgTable("attendance", {
  classId: integer().notNull().references(() => classes.id),
  studentId: integer().notNull().references(() => students.id),
  mark: text({ enum: ATTENDANCE }).notNull(),
  markedBy: integer().references(() => users.id),
  markedAt: createdAt(),
}, (t) => [primaryKey({ columns: [t.classId, t.studentId] }), index().on(t.studentId)]);

/* ---------- Fees ---------- */

/** One course fee for one student. Its instalments always add up to fee − discount, or to the closed fee. */
export const feePlans = pgTable("fee_plans", {
  id: id(),
  studentId: integer().notNull().references(() => students.id),
  courseId: integer().notNull().references(() => courses.id),
  title: text().notNull(),
  feePaise: integer().notNull(),
  discountPaise: integer().notNull().default(0),
  discountReason: text().notNull().default(""),
  /** Paid before the academy used this system. It counts as paid but has no receipt here. */
  openingPaidPaise: integer().notNull().default(0),
  startsOn: day().notNull(),
  endsOn: day().notNull(),
  /** When a student leaves early: the date, and the part of the fee used by then. */
  closedOn: day(),
  closedFeePaise: integer(),
  createdAt: createdAt(),
}, (t) => [
  index().on(t.studentId),
  check("fee_plans_amounts", sql`${t.feePaise} >= 0 and ${t.discountPaise} between 0 and ${t.feePaise} and ${t.openingPaidPaise} >= 0`),
]);

export const instalments = pgTable("instalments", {
  id: id(),
  planId: integer().notNull().references(() => feePlans.id),
  dueOn: day().notNull(),
  amountPaise: integer().notNull(),
}, (t) => [index().on(t.planId), check("instalments_amount", sql`${t.amountPaise} > 0`)]);

export const charges = pgTable("charges", {
  id: id(),
  planId: integer().notNull().references(() => feePlans.id),
  kind: text({ enum: CHARGE_KINDS }).notNull(),
  note: text().notNull().default(""),
  dueOn: day().notNull(),
  amountPaise: integer().notNull(),
  addedBy: integer().references(() => users.id),
  cancelledOn: day(),
  cancelReason: text().notNull().default(""),
}, (t) => [index().on(t.planId), check("charges_amount", sql`${t.amountPaise} > 0`)]);

/** Never deleted. A wrong one is cancelled with a reason and keeps its receipt number. */
export const payments = pgTable("payments", {
  id: id(),
  planId: integer().notNull().references(() => feePlans.id),
  amountPaise: integer().notNull(),
  method: text({ enum: PAYMENT_METHODS }).notNull(),
  reference: text().notNull().default(""),
  receivedOn: day().notNull(),
  receivedBy: integer().references(() => users.id),
  financialYear: text().notNull(),
  serial: integer().notNull(),
  receiptNo: text().notNull().unique(),
  /** The academy's GST number on the day, so an old receipt never changes. */
  gstin: text().notNull().default(""),
  cancelledOn: day(),
  cancelledBy: integer().references(() => users.id),
  cancelReason: text().notNull().default(""),
  createdAt: createdAt(),
}, (t) => [
  unique().on(t.financialYear, t.serial),
  uniqueIndex("payments_one_upi_reference").on(t.reference).where(sql`${t.method} = 'upi' and ${t.cancelledOn} is null`),
  index().on(t.planId), index().on(t.receivedOn),
  check("payments_amount", sql`${t.amountPaise} > 0`),
]);

export const refunds = pgTable("refunds", {
  id: id(),
  planId: integer().notNull().references(() => feePlans.id),
  amountPaise: integer().notNull(),
  dueOn: day().notNull(),
  paidOn: day(),
  method: text({ enum: PAYMENT_METHODS }),
  reference: text().notNull().default(""),
  paidBy: integer().references(() => users.id),
}, (t) => [index().on(t.planId), check("refunds_amount", sql`${t.amountPaise} > 0`)]);

/** A parent says they paid by UPI. The accountant checks the bank and confirms, which makes the receipt. */
export const claims = pgTable("claims", {
  id: id(),
  planId: integer().notNull().references(() => feePlans.id),
  amountPaise: integer().notNull(),
  reference: text().notNull(),
  claimedBy: integer().notNull().references(() => users.id),
  claimedOn: day().notNull(),
  status: text({ enum: ["waiting", "confirmed", "rejected"] }).notNull().default("waiting"),
  decidedBy: integer().references(() => users.id),
  rejectReason: text().notNull().default(""),
  paymentId: integer().references(() => payments.id),
}, (t) => [
  uniqueIndex("claims_reference").on(t.reference).where(sql`${t.status} <> 'rejected'`),
  index().on(t.planId), check("claims_amount", sql`${t.amountPaise} > 0`),
]);

/** Numbers that must never skip or repeat: "receipt:2026-27", "admission:2026". */
export const counters = pgTable("counters", {
  name: text().primaryKey(),
  value: integer().notNull(),
});

/* ---------- Tests ---------- */

export const exams = pgTable("exams", {
  id: id(),
  batchId: integer().notNull().references(() => batches.id),
  subjectId: integer().notNull().references(() => subjects.id),
  name: text().notNull(),
  heldOn: day().notNull(),
  maxMarks: integer().notNull(),
  publishedOn: day(),
  createdBy: integer().references(() => users.id),
}, (t) => [index().on(t.batchId), check("exams_max", sql`${t.maxMarks} > 0`)]);

export const marks = pgTable("marks", {
  examId: integer().notNull().references(() => exams.id, { onDelete: "cascade" }),
  studentId: integer().notNull().references(() => students.id),
  /** Empty means the student was absent. */
  score: numeric({ precision: 6, scale: 2, mode: "number" }),
  remark: text().notNull().default(""),
}, (t) => [primaryKey({ columns: [t.examId, t.studentId] }), index().on(t.studentId)]);

/* ---------- Notices, messages, questions ---------- */

export const notices = pgTable("notices", {
  id: id(),
  title: text().notNull(),
  body: text().notNull(),
  audience: text({ enum: AUDIENCES }).notNull(),
  /** Empty means every branch or batch. */
  branchId: integer().references(() => branches.id),
  batchId: integer().references(() => batches.id),
  createdBy: integer().references(() => users.id),
  createdOn: day().notNull(),
  createdAt: createdAt(),
}, (t) => [index().on(t.createdOn)]);

export const messages = pgTable("messages", {
  id: id(),
  studentId: integer().notNull().references(() => students.id),
  kind: text({ enum: MESSAGE_KINDS }).notNull(),
  toName: text().notNull(),
  toPhone: text().notNull(),
  body: text().notNull(),
  /** The same event never writes two messages. */
  eventKey: text().notNull().unique(),
  /** "withdrawn" by the system when the event was undone, "skipped" by the office. */
  status: text({ enum: ["waiting", "sent", "withdrawn", "skipped"] }).notNull().default("waiting"),
  createdOn: day().notNull(),
  sentAt: moment(),
  sentBy: integer().references(() => users.id),
}, (t) => [index().on(t.status), index().on(t.studentId)]);

export const questions = pgTable("questions", {
  id: id(),
  studentId: integer().notNull().references(() => students.id),
  askedBy: integer().notNull().references(() => users.id),
  about: text({ enum: ["fees", "classes", "marks", "complaint", "other"] }).notNull(),
  body: text().notNull(),
  createdOn: day().notNull(),
  reply: text().notNull().default(""),
  repliedBy: integer().references(() => users.id),
  repliedOn: day(),
}, (t) => [index().on(t.studentId), index().on(t.repliedOn)]);

/* ---------- Website ---------- */

/** Shown only when the student agreed after the result came out. */
export const siteResults = pgTable("site_results", {
  id: id(),
  studentName: text().notNull(),
  exam: text().notNull(),
  score: text().notNull(),
  resultOn: day().notNull(),
  consentOn: day(),
  onWebsite: boolean().notNull().default(false),
}, (t) => [
  check("site_results_consent", sql`not ${t.onWebsite} or (${t.consentOn} is not null and ${t.consentOn} >= ${t.resultOn})`),
]);

/* ---------- History of changes ---------- */

export const changes = pgTable("changes", {
  id: id(),
  actorId: integer().references(() => users.id),
  action: text().notNull(),
  entity: text().notNull(),
  entityId: integer().notNull(),
  detail: jsonb().$type<Record<string, unknown>>().notNull().default({}),
  at: createdAt(),
}, (t) => [index().on(t.entity, t.entityId), index().on(t.at)]);
