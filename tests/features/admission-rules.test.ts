import { and, eq } from "drizzle-orm";
import { beforeAll, describe, it } from "vitest";
import type { Db } from "@/db/client";
import { batches, consents, enquiries, feePlans, instalments, settings, students } from "@/db/schema";
import { admitStudent, fittingBatch, type Admission } from "@/features/students/admission";
import { addBatch, smallAcademy } from "../helpers/academy";
import { form, today } from "../helpers/admission";
import { testDb } from "../helpers/db";
import { addBranch } from "../helpers/people";

let db: Db;
beforeAll(async () => { db = await testDb(); await db.insert(settings).values({}); });

// Each test makes its own academy, so they can run side by side while passwords are hashed.
describe("what an admission checks", () => {
  it.concurrent("never fills a batch past its seats, even when two people admit at once", async ({ expect }) => {
    const a = await smallAcademy(db);
    await db.update(batches).set({ seats: 1 }).where(eq(batches.id, a.batch.id));
    const results = await Promise.allSettled([admitStudent(db, a.counsellor, form(a), today), admitStudent(db, a.counsellor, form(a, { name: "Rohan" }), today)]);
    expect(results.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(String((results.find((r) => r.status === "rejected") as PromiseRejectedResult).reason)).toContain("is full (1 of 1 seats)");
    expect(await db.select().from(students).where(eq(students.branchId, a.branch.id))).toHaveLength(1);
  });

  it.concurrent("lets only a manager or the owner give a discount, with a reason", async ({ expect }) => {
    const a = await smallAcademy(db);
    const discount = form(a, { discountPaise: 4_000_00, discountReason: "Brother studies here", instalments: 2 });
    await expect(admitStudent(db, a.counsellor, discount, today)).rejects.toThrow("Ask a manager to give a discount.");
    await expect(admitStudent(db, a.manager, { ...discount, discountReason: "" }, today)).rejects.toThrow("Write the reason for the discount.");
    await expect(admitStudent(db, a.manager, { ...discount, discountPaise: 24_000_01 }, today)).rejects.toThrow("The discount is more than the fee.");
    const { studentId } = await admitStudent(db, a.manager, discount, today);
    const rows = await db.select({ amount: instalments.amountPaise }).from(instalments).innerJoin(feePlans, eq(feePlans.id, instalments.planId)).where(eq(feePlans.studentId, studentId));
    expect(rows.map((r) => r.amount)).toEqual([10_000_00, 10_000_00]);
  });

  it.concurrent("needs the parent's consent, a real phone, and a batch in the person's own branch that's still running", async ({ expect }) => {
    const a = await smallAcademy(db);
    const elsewhere = await addBatch(db, (await addBranch(db)).id);
    const ended = await addBatch(db, a.branch.id, { startsOn: "2025-04-01", endsOn: "2026-03-31" });
    const tryWith = (values: Partial<Admission>) => admitStudent(db, a.counsellor, form(a, values), today);
    await expect(tryWith({ dataConsent: false })).rejects.toThrow("The parent has to agree before you can keep this record.");
    await expect(tryWith({ parentPhone: "123" })).rejects.toThrow("Write a 10-digit mobile number.");
    await expect(tryWith({ dateOfBirth: "2026-12-26" })).rejects.toMatchObject({ message: "The date of birth can't be in the future.", field: "dateOfBirth" });
    await expect(tryWith({ batchId: elsewhere.id })).rejects.toThrow("Not found");
    await expect(tryWith({ batchId: ended.id })).rejects.toThrow("This batch has ended.");
    await expect(admitStudent(db, a.accountant, form(a), today)).rejects.toThrow("You don't have access to this.");
  });

  it.concurrent("records WhatsApp consent only when it's given", async ({ expect }) => {
    const a = await smallAcademy(db);
    const { studentId } = await admitStudent(db, a.counsellor, form(a, { whatsappConsent: false }), today);
    expect(await db.select().from(consents).where(and(eq(consents.studentId, studentId), eq(consents.kind, "whatsapp")))).toHaveLength(0);
  });
});

describe("the batch picked in advance for an enquiry", () => {
  const asked = { courseId: 7, branchId: 2 };
  const batch = { id: 1, courseId: 7, branchId: 2, seats: 20, taken: 19 };
  it("is the only one of its course and branch with a free seat", ({ expect }) => {
    expect(fittingBatch(asked, [batch, { ...batch, id: 2, branchId: 3 }, { ...batch, id: 3, courseId: 8 }, { ...batch, id: 4, taken: 20 }])).toBe(1);
  });
  it("is left to the office when two would fit, or when no course was asked about", ({ expect }) => {
    expect(fittingBatch(asked, [batch, { ...batch, id: 2 }])).toBeUndefined();
    expect(fittingBatch({ ...asked, courseId: null }, [batch])).toBeUndefined();
  });
});

describe("the age rule", () => {
  it("applies only when the owner has set one", async ({ expect }) => {
    const other = await testDb();
    await other.insert(settings).values({ minimumAge: 16 });
    const a = await smallAcademy(other);
    await expect(admitStudent(other, a.counsellor, form(a, { dateOfBirth: "2010-12-26" }), today)).rejects.toThrow("Students must be at least 16 to join.");
    await expect(admitStudent(other, a.counsellor, form(a, { dateOfBirth: null }), today)).rejects.toThrow("Write the date of birth.");
    await expect(admitStudent(other, a.counsellor, form(a, { dateOfBirth: "2010-12-25" }), today)).resolves.toBeTruthy();
    expect(await other.select().from(enquiries)).toHaveLength(0);
  });
});
