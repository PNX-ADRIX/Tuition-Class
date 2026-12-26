import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { users } from "@/db/schema";
import { hashPassword } from "@/lib/auth/password";
import { readSession, signIn } from "@/lib/auth/service";
import { eq } from "drizzle-orm";
import { at, morning, parentAccount as makeParent } from "../helpers/accounts";
import { testDb } from "../helpers/db";

let db: Db;
beforeAll(async () => { db = await testDb(); });
const parent = (phone: string) => makeParent(db, phone);
const NO_MATCH = "That number and password don't match. After 5 wrong tries, a number is blocked for 15 minutes.";
const wrong = async (login: string, times: number, now = morning) => {
  for (let i = 0; i < times; i++) await expect(signIn(db, { login, password: "nope" }, now)).rejects.toThrow(NO_MATCH);
};

describe("signing in", () => {
  it("accepts the mobile number however it's typed", async () => {
    await parent("9876543210");
    const { token } = await signIn(db, { login: "+91 98765-43210", password: "first-pass-1" }, morning);
    expect((await readSession(db, token, morning))?.name).toBe("Parent");
  });
  it("accepts an admission number in small letters", async () => {
    await db.insert(users).values({ role: "student", name: "Asha", loginId: "IA-2026-0001", passwordHash: await hashPassword("first-pass-1") });
    const result = await signIn(db, { login: " ia-2026-0001 ", password: "first-pass-1" }, morning);
    expect(result.mustChangePassword).toBe(true);
  });
  it("gives the same answer for a wrong password, an unknown number and a blocked one, after the same work", async () => {
    await parent("9876500001");
    await parent("9876500008");
    await wrong("9876500008", 5);
    for (const login of ["9876500001", "9876500002", "9876500008"]) {
      // Hashing the password is the slow part. Done once for each answer, they all take the same time.
      let hashed = 0;
      const password = { normalize: () => { hashed++; return "nope"; } } as unknown as string;
      await expect(signIn(db, { login, password }, morning), login).rejects.toThrow(NO_MATCH);
      expect(hashed, login).toBe(1);
    }
  });
  it("blocks the number for 15 minutes after five wrong passwords, then gives five new tries", async () => {
    await parent("9876500003");
    const right = (now: Date) => signIn(db, { login: "9876500003", password: "first-pass-1" }, now);
    await wrong("9876500003", 5);
    await expect(right(at("2026-12-25T04:14:59Z"))).rejects.toThrow(NO_MATCH);

    const later = at("2026-12-25T04:15:00Z");
    await wrong("9876500003", 4, later);
    await expect(right(later)).resolves.toBeTruthy();
    await wrong("9876500003", 5, later);
    await expect(right(later)).rejects.toThrow(NO_MATCH);
  });
  it("counts wrong passwords that arrive at the same moment one by one", async () => {
    await parent("9876500012");
    await Promise.all(Array.from({ length: 20 }, () => wrong("9876500012", 1)));
    const right = (now: Date) => signIn(db, { login: "9876500012", password: "first-pass-1" }, now);
    await expect(right(at("2026-12-25T04:14:59Z"))).rejects.toThrow(NO_MATCH);
    await expect(right(at("2026-12-25T04:15:00Z"))).resolves.toBeTruthy();
  });
  it("forgets earlier wrong tries after a right one", async () => {
    const user = await parent("9876500004");
    for (let i = 0; i < 4; i++) await signIn(db, { login: "9876500004", password: "nope" }, morning).catch(() => {});
    await signIn(db, { login: "9876500004", password: "first-pass-1" }, morning);
    const [row] = await db.select().from(users).where(eq(users.id, user.id));
    expect(row.failedTries).toBe(0);
  });
  it("tells only someone with the right password that the office switched their account off", async () => {
    const user = await parent("9876500005");
    await db.update(users).set({ active: false }).where(eq(users.id, user.id));
    const right = () => signIn(db, { login: "9876500005", password: "first-pass-1" }, morning);
    for (let i = 0; i < 6; i++) await expect(right()).rejects.toThrow("This account is switched off. Ask the office.");
    await wrong("9876500005", 5);
    await expect(right()).rejects.toThrow(NO_MATCH);
  });
});
