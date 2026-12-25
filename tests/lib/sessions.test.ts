import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { eq } from "drizzle-orm";
import { sessions, users } from "@/db/schema";
import { changePassword, endSession, readSession, signIn } from "@/lib/auth/service";
import { at, morning, parentAccount as makeParent } from "../helpers/accounts";
import { testDb } from "../helpers/db";

let db: Db;
beforeAll(async () => { db = await testDb(); });
const parent = (phone: string) => makeParent(db, phone);

describe("sessions", () => {
  it("never stores the token itself", async () => {
    await parent("9876500006");
    const { token } = await signIn(db, { login: "9876500006", password: "first-pass-1" }, morning);
    const rows = await db.select().from(sessions);
    expect(rows.some((row) => row.tokenHash === token)).toBe(false);
  });
  it("ends after 30 days, on sign-out, and when the account is switched off", async () => {
    const user = await parent("9876500007");
    const enter = async () => (await signIn(db, { login: "9876500007", password: "first-pass-1" }, morning)).token;

    const old = await enter();
    expect(await readSession(db, old, at("2027-01-24T03:59:00Z"))).not.toBeNull();
    expect(await readSession(db, old, at("2027-01-24T04:00:01Z"))).toBeNull();

    const signedOut = await enter();
    await endSession(db, signedOut);
    expect(await readSession(db, signedOut, morning)).toBeNull();

    const switchedOff = await enter();
    await db.update(users).set({ active: false }).where(eq(users.id, user.id));
    expect(await readSession(db, switchedOff, morning)).toBeNull();
  });
});

describe("changing a password", () => {
  it("needs the old one, refuses the same one, and signs out other devices", async () => {
    await parent("9876500008");
    const enter = async () => (await signIn(db, { login: "9876500008", password: "first-pass-1" }, morning)).token;
    const [here, elsewhere] = [await enter(), await enter()];
    const me = (await readSession(db, here, morning))!;

    await expect(changePassword(db, me, { current: "wrong", next: "a-new-pass-2", token: here })).rejects.toThrow("Your current password isn't right.");
    await expect(changePassword(db, me, { current: "first-pass-1", next: "first-pass-1", token: here })).rejects.toThrow("Choose a password you haven't used here.");
    await expect(changePassword(db, me, { current: "first-pass-1", next: "short", token: here })).rejects.toThrow("Use at least 8 characters.");

    await changePassword(db, me, { current: "first-pass-1", next: "a-new-pass-2", token: here });
    expect(await readSession(db, here, morning)).not.toBeNull();
    expect(await readSession(db, elsewhere, morning)).toBeNull();
    await expect(signIn(db, { login: "9876500008", password: "a-new-pass-2" }, morning)).resolves.toBeTruthy();
  });
});
