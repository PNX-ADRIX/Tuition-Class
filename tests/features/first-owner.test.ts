import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { settings, users } from "@/db/schema";
import { createOwner } from "@/features/setup/first-owner";
import { readSession, signIn } from "@/lib/auth/service";
import { testDb } from "../helpers/db";
import { addPerson } from "../helpers/people";

describe("the owner's account, made from the command line", () => {
  it("starts with a one-time password", async () => {
    const db = await testDb();
    const made = await createOwner(db, { name: "  Real   Owner ", phone: "98765 43210" });
    expect(made).toMatchObject({ name: "Real Owner", loginId: "9876543210", isNew: true });
    expect(await signIn(db, { login: "9876543210", password: made.password })).toMatchObject({ role: "owner", mustChangePassword: true });
  });

  it("gives an owner who forgot it a new one, and signs out the old devices", async () => {
    const db = await testDb();
    const first = await createOwner(db, { name: "Real Owner", phone: "9876543210" });
    const { token } = await signIn(db, { login: "9876543210", password: first.password });
    const again = await createOwner(db, { name: "", phone: "9876543210" });
    expect(again).toMatchObject({ name: "Real Owner", isNew: false });
    expect(await readSession(db, token)).toBeNull();
    await expect(signIn(db, { login: "9876543210", password: first.password })).rejects.toThrow("don't match");
    expect(await signIn(db, { login: "9876543210", password: again.password })).toMatchObject({ mustChangePassword: true });
    expect(await db.select().from(users)).toHaveLength(1);
  });

  it("refuses a wrong number, a missing name, someone else's number and the sample academy", async () => {
    const db = await testDb();
    await expect(createOwner(db, { name: "Real Owner", phone: "12345" })).rejects.toThrow("10-digit");
    await expect(createOwner(db, { name: " ", phone: "9876543210" })).rejects.toThrow("name");
    const teacher = await addPerson(db, "teacher");
    const [row] = await db.select().from(users).where(eq(users.id, teacher.id));
    await expect(createOwner(db, { name: "Real Owner", phone: row.loginId })).rejects.toThrow("already");
    await db.insert(settings).values({ id: 1 }).onConflictDoNothing();
    await db.update(settings).set({ isSample: true });
    await expect(createOwner(db, { name: "Real Owner", phone: "9876543210" })).rejects.toThrow("sample");
  });
});
