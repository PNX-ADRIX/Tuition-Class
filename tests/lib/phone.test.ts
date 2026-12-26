import { describe, expect, it } from "vitest";
import { isFullNumber, normalisePhone, phoneDigits } from "@/lib/phone";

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

describe("searching for a number", () => {
  it("leaves out the country code and the 0 in front, which stored numbers don't have", () => {
    for (const typed of ["+91 98123 45670", "91 98123-45670", "098123 45670", "(+91) 98123 45670", "98123 45670"]) expect(phoneDigits(typed), typed).toBe("9812345670");
    for (const typed of ["+91 98123", "098123", "98-123"]) expect(phoneDigits(typed), typed).toBe("98123");
  });
  it("keeps the other digits, because they can be the middle or the end of a number", () => {
    for (const typed of ["9198", "0012", "0567", "098", "45670"]) expect(phoneDigits(typed), typed).toBe(typed);
    expect(phoneDigits("Asha")).toBe("");
  });
});

describe("the office's own number", () => {
  it("is a mobile, a landline with its area code, or a toll-free number", () => {
    for (const typed of [
      "98765 43210", "+91 98765-43210", "09876543210", "9123456789", "0591-2345678", "(0591) 234 5678", "+91 591 2345678", "+91-0591-2345678", "011 2345 6789",
      "1800 123 456", "1800 123 4567", "1860 1234 5678",
    ]) expect(isFullNumber(typed), typed).toBe(true);
  });
  it("isn't a number without its area code, with a digit too few or too many, or with letters", () => {
    for (const typed of ["", "2345678", "0591 234567", "98765 4321", "98765 432101", "+91 98765 4321", "98765 43210, 98765 43211", "98765 43210 (office)", "call us", "+971 50 123 4567"]) {
      expect(isFullNumber(typed), typed).toBe(false);
    }
  });
});
