import { count, eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { batches, students, users } from "@/db/schema";
import { studentFees } from "@/features/fees/service";
import { checkStudentSheet, IMPORT_COLUMNS, importStudents, importTemplate } from "@/features/import/students";
import { signIn } from "@/lib/auth/service";
import { readExcel, toExcel } from "@/lib/excel";
import { addStudent, smallAcademy, type Academy } from "../helpers/academy";
import { testDb } from "../helpers/db";

let db: Db;
let a: Academy;
let phone = 7_300_000_000;
const today = "2026-12-25";
beforeAll(async () => { db = await testDb(); });
beforeEach(async () => { a = await smallAcademy(db); });

const HEADERS = ["Student name", "Class", "Batch", "Parent name", "Parent mobile"];
type Cell = string | number | Date | boolean | null;
const row = (name: Cell, extra: Cell[] = []): Cell[] => [name, "Class 10", a.batch.name, "Sunita Verma", ++phone, ...extra];
const sheet = (rows: Cell[][], more: string[] = []) => [[...HEADERS, ...more], ...rows];
const check = (rows: Cell[][]) => checkStudentSheet(db, a.manager, rows, today);
const problems = async (rows: Cell[][]) => (await check(rows)).rows.map((r) => r.problems);

describe("reading a sheet of students", () => {
  it("accepts columns in any order, skips blank rows and keeps Excel's row numbers", async () => {
    const result = await check([
      ["Batch*", " parent MOBILE ", "Student name", "Parent name", "Class", "Notes"],
      [a.batch.name.toUpperCase(), "+91 98765 00001", "Asha Verma", "Sunita", "Class 10", "ignored"],
      [null, null, null, null, null, null],
      ["  ", "", null, null, null, null],
      [a.batch.name, 9876500002, "Rohan Das", "Meena", 10, null],
    ]);
    expect(result.rows.map((r) => [r.line, r.name, r.parentPhone, r.problems])).toEqual([[2, "Asha Verma", "9876500001", []], [5, "Rohan Das", "9876500002", []]]);
    expect(result.ready).toBe(true);
  });
  it("says which columns are missing", async () => {
    await expect(check([["Student name", "Class"], ["Asha", "10"]])).rejects.toThrow("These columns are missing: Batch, Parent name, Parent mobile.");
    await expect(check([])).rejects.toThrow("This sheet is empty.");
    await expect(check(sheet([]))).rejects.toThrow("There are no students in this sheet.");
  });
  it("reads dates typed as text or stored as Excel dates, and marks the ones it can't be sure of", async () => {
    const result = await check(sheet([
      row("One", ["05/11/2010"]), row("Two", [new Date("2010-11-05T00:00:00Z")]), row("Three", ["2010-11-05"]), row("Four", ["11/25/2010"]), row("Five", ["Nov 2010"]),
      row("Six", ["26/12/2026"]),
    ], ["Date of birth"]));
    expect(result.rows.map((r) => r.admission?.dateOfBirth)).toEqual(["2010-11-05", "2010-11-05", "2010-11-05", undefined, undefined, undefined]);
    expect(result.rows[3].problems).toEqual(["Date of birth should look like 25/12/2010."]);
    expect(result.rows[5].problems).toEqual(["The date of birth can't be in the future."]);
    expect(result.ready).toBe(false);
  });
  it("marks a student who is in the sheet twice, or already here", async () => {
    const twice = row("Asha");
    expect(await problems(sheet([twice, [...twice]]))).toEqual([[], ["Same student as row 2."]]);
    const here = await addStudent(db, a, { name: "Rohan" });
    expect(await problems(sheet([["ROHAN", "10", a.batch.name, "Parent", here.parentPhone]]))).toEqual([[`Already admitted (${here.student.admissionNo}).`]]);
  });
  it("marks a number that belongs to a parent with another name, here or in another row", async () => {
    const here = await addStudent(db, a, { name: "Rohan", parentName: "Rekha Bhosale" });
    const line = (name: string, parentName: string, number: Cell) => [name, "10", a.batch.name, parentName, number];
    const shared = ++phone;
    expect(await problems(sheet([
      line("Om", "Sunita Verma", here.parentPhone), line("Isha", "rekha  BHOSALE", here.parentPhone),
      line("Asha", "Sunita Verma", shared), line("Aarav", "SUNITA verma", shared), line("Dev", "Meena Kale", shared), line("Kia", "", shared),
    ]))).toEqual([
      ["This number belongs to Rekha Bhosale, not Sunita Verma. Correct the number or the name."], [],
      [], [], ["Row 4 has this number for Sunita Verma, not Meena Kale. Correct the number or the name."], ["Parent name is empty."],
    ]);
  });
  it("marks a wrong batch, a wrong number and missing words", async () => {
    expect(await problems(sheet([
      ["Asha", "10", "Nowhere", "Sunita", 9876500003], ["", "10", a.batch.name, "Sunita", 9876500004], ["Rohan", "10", a.batch.name, "Meena", 12345],
    ]))).toEqual([["There is no batch called Nowhere."], ["Student name is empty."], ["Parent mobile should have 10 digits."]]);
  });
  it("marks the rows that don't fit in the batch", async () => {
    await addStudent(db, a);
    await db.update(batches).set({ seats: 2 }).where(eq(batches.id, a.batch.id));
    expect(await problems(sheet([row("One"), row("Two")]))).toEqual([[], [`${a.batch.name} has no seat left for this student.`]]);
  });
  it("checks money and instalments against the course fee", async () => {
    const more = ["Discount", "Already paid", "Instalments"];
    expect(await problems(sheet([
      row("One", [4000, "18,000", 4]), row("Two", [0, 24001, 1]), row("Three", ["free", null, null]), row("Four", [null, null, 60]),
    ], more))).toEqual([[], ["Already paid is more than the fee."], ["Discount should be an amount."], ["Instalments should be from 1 to 24."]]);
  });
});

describe("saving the sheet", () => {
  const save = (rows: Cell[][], agreed = true) => importStudents(db, a.manager, rows, { agreed }, today);
  const inBranch = async () => (await db.select({ n: count() }).from(students).where(eq(students.branchId, a.branch.id)))[0].n;

  it("saves nothing when one row is wrong", async () => {
    await expect(save(sheet([row("One"), row("Two"), ["Three", "10", "Nowhere", "X", 9876500009]]))).rejects.toThrow("Fix the marked rows first. Nothing was saved.");
    expect(await inBranch()).toBe(0);
  });
  it("needs the parents' agreement", async () => {
    await expect(save(sheet([row("One")]), false)).rejects.toThrow("Confirm that the parents agreed first.");
  });
  it("admits everyone, gives brothers and sisters one parent login, and counts money paid earlier", async () => {
    const shared = 7_299_999_999 - a.branch.id;
    const logins = await save(sheet([
      ["Asha", "Class 10", a.batch.name, "Sunita", shared, 12000, 4, "01/04/2026"], ["Aarav", "Class 8", a.batch.name, "Sunita", shared, null, 2, null],
    ], ["Already paid", "Instalments", "First due date"]));
    expect(await inBranch()).toBe(2);
    expect(logins.map((l) => [l.name, l.parentLogin, l.parentPassword === null])).toEqual([["Asha", String(shared), false], ["Aarav", String(shared), true]]);
    expect(await signIn(db, { login: String(shared), password: logins[0].parentPassword! })).toMatchObject({ role: "parent" });

    const [asha] = await db.select().from(students).where(eq(students.admissionNo, logins[0].admissionNo));
    const [plan] = await studentFees(db, a.manager, asha.id, today);
    expect(plan.openingPaidPaise).toBe(12_000_00);
    expect(plan.payments).toEqual([]);
    expect(plan.ledger.lines.map((l) => l.status)).toEqual(["paid", "paid", "overdue", "overdue"]);
  });
  it("is for managers", async () => {
    await expect(checkStudentSheet(db, a.counsellor, sheet([row("One")]), today)).rejects.toThrow("You don't have access to this.");
    expect(await db.select().from(users).where(eq(users.name, "Nobody"))).toEqual([]);
  });
});

describe("the template", () => {
  it("is a real Excel file that comes back with every column", async () => {
    const file = await toExcel(await importTemplate(db, a.manager, today));
    const rows = await readExcel(file);
    expect(rows[0]).toEqual(IMPORT_COLUMNS.map((c) => (c.required ? `${c.header} *` : c.header)));
    await expect(checkStudentSheet(db, a.manager, rows, today)).rejects.toThrow("There are no students in this sheet.");
  });
  it("won't open something that isn't an Excel file", async () => {
    await expect(readExcel(Buffer.from("name,class\nAsha,10"))).rejects.toThrow("This isn't an Excel file (.xlsx).");
  });
});
