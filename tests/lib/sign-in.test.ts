import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { users } from "@/db/schema";
import { hashPassword } from "@/lib/auth/password";
import { readSession, signIn } from "@/lib/auth/service";
import { eq } from "drizzle-orm";
import { LIGHT } from "../helpers/accounts";
import { at, morning, parentAccount as makeParent } from "../helpers/accounts";
import { testDb } from "../helpers/db";

let db: Db;
beforeAll(async () => { db = await testDb(); });
const parent = (phone: string) => makeParent(db, phone);

describe("signing in", () => {
  it("accepts the mobile number however it's typed", async () => {
    await parent("9876543210");
    const { token } = await signIn(db, { login: "+91 98765-43210", password: "first-pass-1" }, morning);
    expect((await readSession(db, token, morning))?.name).toBe("Parent");
  });
  it("accepts an admission number in small letters", async () => {
    await db.insert(users).values({ role: "student", name: "Asha", loginId: "IA-2026-0001", passwordHash: await hashPassword("first-pass-1", LIGHT) });
    const result = await signIn(db, { login: " ia-2026-0001 ", password: "first-pass-1" }, morning);
    expect(result.mustChangePassword).toBe(true);
  });
  it("gives the same answer for a wrong password and an unknown number", async () => {
    await parent("9876500001");
    const wrong = signIn(db, { login: "9876500001", password: "nope" }, morning);
    const unknown = signIn(db, { login: "9876500002", password: "nope" }, morning);
    await expect(wrong).rejects.toThrow("That number and password don't match.");
    await expect(unknown).rejects.toThrow("That number and password don't match.");
  });
  it("locks the account for 15 minutes after five wrong passwords", async () => {
    await parent("9876500003");
    for (let i = 0; i < 5; i++) {
      await expect(signIn(db, { login: "9876500003", password: "nope" }, morning)).rejects.toThrow();
    }
    const right = { login: "9876500003", password: "first-pass-1" };
    await expect(signIn(db, right, at("2026-12-25T04:14:00Z"))).rejects.toThrow("Too many wrong tries. Try again in 1 minute.");
    await expect(signIn(db, right, at("2026-12-25T04:15:01Z"))).resolves.toBeTruthy();
  });
  it("forgets earlier wrong tries after a right one", async () => {
    const user = await parent("9876500004");
    for (let i = 0; i < 4; i++) await signIn(db, { login: "9876500004", password: "nope" }, morning).catch(() => {});
    await signIn(db, { login: "9876500004", password: "first-pass-1" }, morning);
    const [row] = await db.select().from(users).where(eq(users.id, user.id));
    expect(row.failedTries).toBe(0);
  });
  it("turns away an account the office switched off", async () => {
    const user = await parent("9876500005");
    await db.update(users).set({ active: false }).where(eq(users.id, user.id));
    await expect(signIn(db, { login: "9876500005", password: "first-pass-1" }, morning)).rejects.toThrow("This account is switched off. Ask the office.");
  });
});
