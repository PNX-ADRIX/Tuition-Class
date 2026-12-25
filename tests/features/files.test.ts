import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { settings } from "@/db/schema";
import { fileFor } from "@/features/exports/files";
import { addStudent, smallAcademy, type Academy } from "../helpers/academy";
import { testDb } from "../helpers/db";

let db: Db;
let a: Academy;
let s: Awaited<ReturnType<typeof addStudent>>;
const today = "2026-12-25";
beforeAll(async () => {
  db = await testDb();
  await db.insert(settings).values({});
  a = await smallAcademy(db);
  s = await addStudent(db, a, { name: "Asha" });
});

const ask = (name: string, query: Record<string, string> = {}, actor = a.owner) => fileFor(db, actor, name, new URLSearchParams(query), today);

describe("Excel downloads", () => {
  it("are named after what they hold", async () => {
    expect((await ask("students")).name).toBe("students-2026-12-25");
    expect((await ask("students", { view: "left" })).name).toBe("students-who-left-2026-12-25");
    expect((await ask("dues")).name).toBe("fees-due-2026-12-25");
    expect((await ask("collection", { from: "2026-12-01", to: "2026-12-25" })).name).toBe("fees-collected-2026-12-01-to-2026-12-25");
    expect((await ask("attendance", { batchId: String(a.batch.id), month: "2026-12" })).name).toBe("attendance-2026-12");
    expect((await ask("record", { studentId: String(s.student.id) })).name).toBe(`student-${s.student.admissionNo.toLowerCase()}`);
    expect((await ask("template")).name).toBe("student-list-to-fill-in");
    expect((await ask("everything")).name).toBe("everything-2026-12-25");
  });
  it("hold the sheets for that request", async () => {
    const { sheets } = await ask("students");
    expect(sheets[0].rows.map((row) => row[1])).toEqual(["Asha"]);
    expect((await ask("students", { view: "left" })).sheets[0].rows).toEqual([]);
  });
  it("don't exist for a wrong name, date, month or number", async () => {
    await expect(ask("salaries")).rejects.toThrow("Not found");
    await expect(ask("collection", { from: "2026-12-01" })).rejects.toThrow("Not found");
    await expect(ask("collection", { from: "2026-12-01", to: "2026-13-01" })).rejects.toThrow("Not found");
    await expect(ask("attendance", { batchId: "1", month: "2026-13" })).rejects.toThrow("Not found");
    await expect(ask("attendance", { batchId: "1 or 1", month: "2026-12" })).rejects.toThrow("Not found");
    await expect(ask("record", {})).rejects.toThrow("Not found");
  });
  it("ask who is there, like the screens do", async () => {
    await expect(ask("students", {}, a.teacher)).rejects.toThrow("You don't have access to this.");
    await expect(ask("everything", {}, a.manager)).rejects.toThrow("You don't have access to this.");
    await expect(ask("collection", { from: today, to: today }, a.counsellor)).rejects.toThrow("You don't have access to this.");
  });
});
