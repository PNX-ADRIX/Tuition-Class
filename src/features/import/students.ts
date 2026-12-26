import { and, count, eq, inArray, isNull } from "drizzle-orm";
import type { Db } from "@/db/client";
import { enrolments, guardians, students, users } from "@/db/schema";
import { openBatches } from "@/features/batches/service";
import { recordChange } from "@/features/changes";
import { getSettings } from "@/features/settings/service";
import { BORN_LATER, prepareAdmission, sameName, saveAdmission, tidyName, type Admission } from "@/features/students/admission";
import { isDate } from "@/lib/dates";
import { UserError } from "@/lib/errors";
import { makeSheet, type Cell, type Sheet } from "@/lib/excel";
import { parseRupees } from "@/lib/money";
import { requirePermission, type Actor } from "@/lib/permissions";
import { normalisePhone } from "@/lib/phone";

const MAX_ROWS = 500;
const MAX_INSTALMENTS = 24;

export const IMPORT_COLUMNS = [
  { key: "name", header: "Student name", required: true, help: "First name and surname." },
  { key: "classLevel", header: "Class", required: true, help: "Class 10, or just 10." },
  { key: "batch", header: "Batch", required: true, help: "The batch's name, spelled as it is here." },
  { key: "parentName", header: "Parent name", required: true, help: "The parent who gets the messages." },
  { key: "parentPhone", header: "Parent mobile", required: true, help: "10 digits. Brothers and sisters can share it." },
  { key: "relation", header: "Relation", required: false, help: "Mother, Father or Guardian. Empty means Parent." },
  { key: "phone", header: "Student mobile", required: false, help: "10 digits." },
  { key: "school", header: "School", required: false, help: "" },
  { key: "dateOfBirth", header: "Date of birth", required: false, help: "Like 25/12/2010." },
  { key: "address", header: "Address", required: false, help: "" },
  { key: "joinedOn", header: "Joined on", required: false, help: "Like 01/04/2026. Empty means the day the batch started." },
  { key: "discount", header: "Discount", required: false, help: "In rupees." },
  { key: "paid", header: "Already paid", required: false, help: "In rupees, everything paid before today. No receipt is made for it." },
  { key: "instalments", header: "Instalments", required: false, help: "How many parts the fee is split in, from 1 to 24. Empty means 1." },
  { key: "firstDueOn", header: "First due date", required: false, help: "Date of the first instalment. The rest follow each month. Empty means the joining date." },
  { key: "whatsapp", header: "WhatsApp", required: false, help: "Yes if the parent agreed to WhatsApp messages." },
] as const;
type Key = (typeof IMPORT_COLUMNS)[number]["key"];

export type ImportRow = {
  /** The row number Excel shows. */
  line: number; name: string; batchName: string; parentName: string; parentPhone: string;
  problems: string[]; admission: Admission | null;
};

const text = (cell: Cell | undefined) => (cell === null || cell === undefined ? "" : cell instanceof Date ? cell.toISOString().slice(0, 10) : tidyName(String(cell)));
const plain = (header: string) => header.toLowerCase().replace(/[^a-z]/g, "");

/** Finds what's wrong in every row, without saving anything. */
export async function checkStudentSheet(db: Db, actor: Actor, sheet: Cell[][], today: string): Promise<{ rows: ImportRow[]; ready: boolean }> {
  requirePermission(actor, "admissions");
  requirePermission(actor, "fees.adjust");
  const [head, ...body] = sheet;
  if (!head) throw new UserError("This sheet is empty.", "file");
  const position = new Map<Key, number>();
  for (const column of IMPORT_COLUMNS) {
    const index = head.findIndex((cell) => plain(text(cell)) === plain(column.header));
    if (index >= 0) position.set(column.key, index);
  }
  const missing = IMPORT_COLUMNS.filter((column) => column.required && !position.has(column.key));
  if (missing.length) throw new UserError(`These columns are missing: ${missing.map((column) => column.header).join(", ")}.`, "file");

  const filled = body.map((cells, i) => ({ line: i + 2, cells })).filter(({ cells }) => cells.some((cell) => text(cell)));
  if (!filled.length) throw new UserError("There are no students in this sheet.", "file");
  if (filled.length > MAX_ROWS) throw new UserError(`Import up to ${MAX_ROWS} students at a time.`, "file");

  const batches = await openBatches(db, actor, today);
  const taken = await seatsTaken(db, batches.map((batch) => batch.id));
  const rows = filled.map(({ line, cells }) => readRow(line, (key) => cells[position.get(key) ?? -1], batches, today));

  const phones = rows.map((row) => row.parentPhone);
  const known = await currentStudents(db, phones);
  const accounts = await accountNames(db, phones);
  const seen = new Map<string, number>();
  for (const row of rows) {
    const who = `${row.parentPhone}|${row.name.toLowerCase()}`;
    const admissionNo = known.get(who);
    const earlier = seen.get(who);
    if (admissionNo) row.problems.push(`Already admitted (${admissionNo}).`);
    else if (row.name && row.parentPhone && earlier) row.problems.push(`Same student as row ${earlier}.`);
    else {
      seen.set(who, row.line);
      const other = otherParent(row, rows, accounts);
      if (other) row.problems.push(other);
    }
    if (row.admission && !row.problems.length) {
      const batch = batches.find((item) => item.id === row.admission!.batchId)!;
      const used = taken.get(batch.id) ?? 0;
      if (used >= batch.seats) row.problems.push(`${batch.name} has no seat left for this student.`);
      else taken.set(batch.id, used + 1);
    }
    if (row.problems.length) row.admission = null;
  }
  return { rows, ready: rows.every((row) => !row.problems.length) };
}

/** One mobile number is one account, so it can't be used for two parents with different names. */
function otherParent(row: ImportRow, rows: ImportRow[], accounts: Map<string, string>) {
  if (!row.parentPhone || !row.parentName) return null;
  const account = accounts.get(row.parentPhone);
  const first = rows.find((item) => item.parentPhone === row.parentPhone && item.parentName)!;
  const name = account ?? first.parentName;
  if (sameName(name, row.parentName)) return null;
  return `${account ? "This number belongs to" : `Row ${first.line} has this number for`} ${name}, not ${row.parentName}. Correct the number or the name.`;
}

type OpenBatch = Awaited<ReturnType<typeof openBatches>>[number];

function readRow(line: number, cell: (key: Key) => Cell | undefined, batches: OpenBatch[], today: string): ImportRow {
  const problems: string[] = [];
  const header = (key: Key) => IMPORT_COLUMNS.find((column) => column.key === key)!.header;
  const value = (key: Key) => text(cell(key));
  for (const { key, required } of IMPORT_COLUMNS) if (required && !value(key)) problems.push(`${header(key)} is empty.`);

  const phone = (key: Key) => {
    const digits = normalisePhone(value(key));
    if (value(key) && !digits) problems.push(`${header(key)} should have 10 digits.`);
    return digits ?? "";
  };
  const date = (key: Key) => {
    const found = readDate(cell(key));
    if (found === undefined) problems.push(`${header(key)} should look like 25/12/2010.`);
    return found ?? null;
  };
  const money = (key: Key) => {
    const raw = cell(key);
    if (!text(raw)) return 0;
    const paise = typeof raw === "number" ? (raw >= 0 ? Math.round(raw * 100) : null) : parseRupees(text(raw));
    if (paise === null) problems.push(`${header(key)} should be an amount.`);
    return paise ?? 0;
  };

  const batchName = value("batch");
  const matches = batches.filter((batch) => batch.name.toLowerCase() === batchName.toLowerCase());
  if (batchName && !matches.length) problems.push(`There is no batch called ${batchName}.`);
  if (matches.length > 1) problems.push(`Two branches have a batch called ${batchName}. Rename one of them first.`);
  const batch = matches.length === 1 ? matches[0] : null;

  const parentPhone = phone("parentPhone");
  const joinedOn = date("joinedOn") ?? batch?.startsOn ?? "";
  if (batch && joinedOn > batch.endsOn) problems.push("Joined on is after the batch ends.");
  const discountPaise = money("discount");
  const openingPaidPaise = money("paid");
  if (batch && discountPaise > batch.feePaise) problems.push("Discount is more than the fee.");
  else if (batch && openingPaidPaise > batch.feePaise - discountPaise) problems.push("Already paid is more than the fee.");
  const instalments = value("instalments") ? Number(value("instalments")) : 1;
  if (!Number.isInteger(instalments) || instalments < 1 || instalments > MAX_INSTALMENTS) problems.push(`Instalments should be from 1 to ${MAX_INSTALMENTS}.`);
  const classLevel = value("classLevel");
  const dateOfBirth = date("dateOfBirth");
  if (dateOfBirth && dateOfBirth > today) problems.push(BORN_LATER);

  const admission: Admission = {
    enquiryId: null, name: value("name"), classLevel: /^\d{1,2}$/.test(classLevel) ? `Class ${classLevel}` : classLevel, school: value("school"),
    dateOfBirth, phone: phone("phone"), address: value("address"),
    parentName: value("parentName"), parentPhone, relation: value("relation") || "Parent",
    dataConsent: true, whatsappConsent: /^(y|yes|haan|true|1)$/i.test(value("whatsapp")), documents: [],
    batchId: batch?.id ?? 0, joinedOn, discountPaise, discountReason: discountPaise ? "From the old records" : "",
    instalments, firstDueOn: date("firstDueOn") ?? joinedOn, openingPaidPaise,
  };
  return { line, name: admission.name, batchName, parentName: admission.parentName, parentPhone, problems, admission };
}

/** A date from Excel, or typed as day, month, year. Undefined means it can't be read for sure. */
function readDate(cell: Cell | undefined): string | null | undefined {
  if (cell instanceof Date) return cell.toISOString().slice(0, 10);
  const typed = text(cell);
  if (!typed) return null;
  if (isDate(typed)) return typed;
  const [, day, month, year] = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(typed) ?? [];
  const date = `${year}-${month?.padStart(2, "0")}-${day?.padStart(2, "0")}`;
  return isDate(date) ? date : undefined;
}

async function seatsTaken(db: Db, batchIds: number[]) {
  if (!batchIds.length) return new Map<number, number>();
  const rows = await db.select({ batchId: enrolments.batchId, n: count() }).from(enrolments)
    .where(and(inArray(enrolments.batchId, batchIds), isNull(enrolments.leftOn))).groupBy(enrolments.batchId);
  return new Map(rows.map((row) => [row.batchId, row.n]));
}

async function currentStudents(db: Db, phones: string[]) {
  const rows = await db.select({ name: students.name, admissionNo: students.admissionNo, phone: users.phone }).from(students)
    .innerJoin(guardians, eq(guardians.studentId, students.id)).innerJoin(users, eq(users.id, guardians.userId))
    .where(and(inArray(users.phone, phones), isNull(students.leftOn)));
  return new Map(rows.map((row) => [`${row.phone}|${row.name.toLowerCase()}`, row.admissionNo]));
}

async function accountNames(db: Db, phones: string[]) {
  const rows = await db.select({ phone: users.loginId, name: users.name }).from(users).where(inArray(users.loginId, phones));
  return new Map(rows.map((row) => [row.phone, row.name]));
}

/** Saves the whole sheet, or nothing. The one-time passwords come back once and are stored nowhere. */
export async function importStudents(db: Db, actor: Actor, sheet: Cell[][], confirm: { agreed: boolean }, today: string) {
  const { rows, ready } = await checkStudentSheet(db, actor, sheet, today);
  if (!ready) throw new UserError("Fix the marked rows first. Nothing was saved.");
  if (!confirm.agreed) throw new UserError("Confirm that the parents agreed first.", "agreed");
  const academy = await getSettings(db);
  const prepared = await Promise.all(rows.map((row) => prepareAdmission(actor, row.admission!, academy, today).catch((error) => { throw atRow(row, error); })));
  return db.transaction(async (tx) => {
    const logins = [];
    for (const [i, row] of rows.entries()) {
      const saved = await saveAdmission(tx, actor, prepared[i], today).catch((error) => { throw atRow(row, error); });
      logins.push({
        name: row.name, admissionNo: saved.admissionNo, studentPassword: saved.student.password,
        parentName: saved.parent.name, parentLogin: saved.parent.loginId, parentPassword: saved.parent.password,
      });
    }
    await recordChange(tx, actor, "imported students", "import", rows.length);
    return logins;
  });
}

const atRow = (row: ImportRow, error: unknown) => (error instanceof UserError ? new UserError(`Row ${row.line}: ${error.message} Nothing was saved.`) : error);

/** An empty sheet to fill in, with help beside it. */
export async function importTemplate(db: Db, actor: Actor, today: string): Promise<Sheet[]> {
  requirePermission(actor, "admissions");
  const batches = await openBatches(db, actor, today);
  return [
    makeSheet<never>("Students", [], IMPORT_COLUMNS.map((column) => ({ header: column.required ? `${column.header} *` : column.header, width: 18, value: () => null }))),
    makeSheet("How to fill it in", [...IMPORT_COLUMNS], [
      { header: "Column", width: 18, value: (column) => column.header },
      { header: "Needed", width: 10, value: (column) => (column.required ? "Yes" : "No") },
      { header: "What to write", width: 70, value: (column) => column.help },
    ]),
    makeSheet("Your batches", batches, [
      { header: "Batch", width: 28, value: (batch) => batch.name },
      { header: "Course", width: 28, value: (batch) => batch.courseName },
      { header: "Seats left", kind: "number", value: (batch) => batch.seats - batch.taken },
    ]),
  ];
}
