import { describe, expect, it } from "vitest";
import { hashPassword, newOneTimePassword, verifyPassword } from "@/lib/auth/password";
import { LIGHT } from "../helpers/accounts";

describe("passwords", () => {
  it("stores a different hash each time and still recognises the password", async () => {
    const [a, b] = await Promise.all([hashPassword("same words"), hashPassword("same words")]);
    expect(a).not.toBe(b);
    expect(a).not.toContain("same words");
    expect(await verifyPassword("same words", a)).toBe(true);
    expect(await verifyPassword("other words", a)).toBe(false);
  });
  it("says no to a broken stored hash instead of failing", async () => {
    expect(await verifyPassword("anything", "not-a-hash")).toBe(false);
  });
  it("makes one-time passwords without letters people mix up", () => {
    const made = Array.from({ length: 200 }, newOneTimePassword);
    expect(new Set(made).size).toBe(200);
    for (const password of made) expect(password).toMatch(/^[a-hjkmnp-z2-9]{8}$/);
  });
  it("keeps the strength with the hash, so it can be raised without locking anyone out", async () => {
    const light = await hashPassword("same words", LIGHT);
    expect(light.startsWith("scrypt$1024$8$1$")).toBe(true);
    expect(await verifyPassword("same words", light)).toBe(true);
    expect((await hashPassword("same words")).startsWith("scrypt$32768$8$3$")).toBe(true);
  });
});
