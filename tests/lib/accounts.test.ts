import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { createAccount, resetPassword } from "@/lib/auth/accounts";
import { readSession, signIn } from "@/lib/auth/service";
import { morning, parentAccount as makeParent } from "../helpers/accounts";
import { testDb } from "../helpers/db";

let db: Db;
beforeAll(async () => { db = await testDb(); });
const parent = (phone: string) => makeParent(db, phone);

describe("accounts made by the office", () => {
  it("returns the one-time password once and asks for a new one", async () => {
    const made = await createAccount(db, { role: "teacher", name: "Ravi", phone: "98765 00009", branchId: null });
    const result = await signIn(db, { login: "9876500009", password: made.password }, morning);
    expect(result.mustChangePassword).toBe(true);
  });
  it("refuses a second account on the same number and names the first", async () => {
    await createAccount(db, { role: "teacher", name: "Meera", phone: "9876500010", branchId: null });
    await expect(createAccount(db, { role: "accountant", name: "Someone", phone: "9876500010", branchId: null }))
      .rejects.toThrow("Meera already uses this number.");
  });
  it("signs the person out everywhere when the office resets their password", async () => {
    const user = await parent("9876500011");
    const { token } = await signIn(db, { login: "9876500011", password: "first-pass-1" }, morning);
    const password = await resetPassword(db, user.id);
    expect(await readSession(db, token, morning)).toBeNull();
    expect((await signIn(db, { login: "9876500011", password }, morning)).mustChangePassword).toBe(true);
  });
  it("lets someone who was blocked in again with the new password", async () => {
    const user = await parent("9876500013");
    for (let i = 0; i < 5; i++) await signIn(db, { login: "9876500013", password: "nope" }, morning).catch(() => {});
    await expect(signIn(db, { login: "9876500013", password: "first-pass-1" }, morning)).rejects.toThrow();
    const password = await resetPassword(db, user.id);
    await expect(signIn(db, { login: "9876500013", password }, morning)).resolves.toBeTruthy();
  });
});
