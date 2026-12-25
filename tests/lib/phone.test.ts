import { describe, expect, it } from "vitest";
import { normalisePhone } from "@/lib/phone";

describe("normalisePhone", () => {
  it("stores every way of typing a number as the same ten digits", () => {
    for (const typed of ["9876543210", "+91 98765-43210", "098765 43210", "91 9876543210", "(+91)9876543210"]) {
      expect(normalisePhone(typed)).toBe("9876543210");
    }
  });
  it("refuses numbers that can't be an Indian mobile", () => {
    for (const bad of ["", "12345", "1234567890", "98765432101", "hello"]) {
      expect(normalisePhone(bad)).toBeNull();
    }
  });
});
