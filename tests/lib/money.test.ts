import { describe, expect, it } from "vitest";
import { formatRupees, parseRupees, splitEvenly, rupeesInWords } from "@/lib/money";

describe("formatRupees", () => {
  it("groups digits the Indian way and hides empty paise", () => {
    expect(formatRupees(12_50_000_00)).toBe("₹12,50,000");
    expect(formatRupees(1_500_50)).toBe("₹1,500.50");
    expect(formatRupees(0)).toBe("₹0");
    expect(formatRupees(-250_00)).toBe("−₹250");
  });
});

describe("parseRupees", () => {
  it("reads what an office types", () => {
    expect(parseRupees("12,500")).toBe(12_500_00);
    expect(parseRupees("₹ 1,500.5")).toBe(1_500_50);
    expect(parseRupees("Rs. 900")).toBe(900_00);
  });
  it("refuses anything that isn't a plain amount", () => {
    for (const bad of ["", "abc", "-5", "12.345", "1e5", "1.2.3"]) {
      expect(parseRupees(bad)).toBeNull();
    }
  });
});

describe("splitEvenly", () => {
  it("always adds back to the total, in whole rupees", () => {
    expect(splitEvenly(10_000_00, 3)).toEqual([3_334_00, 3_333_00, 3_333_00]);
    expect(splitEvenly(24_000_00, 4)).toEqual([6_000_00, 6_000_00, 6_000_00, 6_000_00]);
    const parts = splitEvenly(9_999_50, 4);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(9_999_50);
  });
});

describe("rupeesInWords", () => {
  it("counts in lakh and crore, as receipts do", () => {
    expect(rupeesInWords(5_500_00)).toBe("Rupees five thousand five hundred only");
    expect(rupeesInWords(1_24_015_00)).toBe("Rupees one lakh twenty-four thousand fifteen only");
    expect(rupeesInWords(3_00_00_007_00)).toBe("Rupees three crore seven only");
  });
  it("says paise before the number, so 100.50 can't be read as 150 paise", () => {
    expect(rupeesInWords(100_50)).toBe("Rupees one hundred and paise fifty only");
    expect(rupeesInWords(1_00)).toBe("Rupees one only");
  });
});
