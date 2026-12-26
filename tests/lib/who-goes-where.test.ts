import { describe, expect, it, vi } from "vitest";
import { ROLES, type Role } from "@/db/schema";
import { createAccount } from "@/lib/auth/accounts";
import { changePassword, readSession, signIn, type SignedIn } from "@/lib/auth/service";
import { letIn } from "@/server/session";
import { morning } from "../helpers/accounts";
import { testDb } from "../helpers/db";

// Only stops a browser from loading the file. There is nothing in it to test.
vi.mock("server-only", () => ({}));

const person = (role: Role, mustChangePassword = false): SignedIn => ({ id: 1, role, name: "Test", branchId: 1, mustChangePassword });

describe("opening a page", () => {
  it("needs a sign-in", () => {
    expect(letIn(null, "any")).toBe("/login");
    expect(letIn(null, "office", "fees.view")).toBe("/login");
  });
  it("comes after choosing your own password, for everyone and every page", () => {
    for (const role of ROLES) {
      expect(letIn(person(role, true), "any"), role).toBe("/change-password");
      expect(letIn(person(role, true), "office", "setup"), role).toBe("/change-password");
    }
  });
  it("of the office sends families to their own pages", () => {
    expect(letIn(person("parent"), "office")).toBe("/home");
    expect(letIn(person("student"), "office", "fees.view")).toBe("/home");
  });
  it("without the permission looks like a wrong address", () => {
    expect(letIn(person("teacher"), "office", "fees.view")).toBe("not found");
  });
  it("works for everyone else", () => {
    const [parent, accountant] = [person("parent"), person("accountant")];
    expect(letIn(parent, "any")).toBe(parent);
    expect(letIn(accountant, "office")).toBe(accountant);
    expect(letIn(accountant, "office", "fees.view")).toBe(accountant);
  });
});

describe("a one-time password", () => {
  it("isn't asked about again once it's changed", async () => {
    const db = await testDb();
    const made = await createAccount(db, { role: "teacher", name: "Ravi", phone: "9876500021", branchId: null });
    const { token } = await signIn(db, { login: "9876500021", password: made.password }, morning);
    const me = (await readSession(db, token, morning))!;
    expect(letIn(me, "office")).toBe("/change-password");
    await changePassword(db, me, { current: made.password, next: "my-own-pass-1", token });
    expect(letIn(await readSession(db, token, morning), "office")).toMatchObject({ name: "Ravi", mustChangePassword: false });
  });
});
