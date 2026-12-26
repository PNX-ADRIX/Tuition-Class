import { describe, expect, it } from "vitest";
import { nameSymbol, subjectIn, tilesInRow } from "@/features/website/teacher-tiles";

describe("a teacher's tile", () => {
  it("writes the initials the way an element is written", () => {
    expect(nameSymbol("Vivek Apte")).toBe("Va");
    expect(nameSymbol("  rahul kumar TIWARI ")).toBe("Rt");
  });

  it("leaves a title out", () => {
    expect(nameSymbol("Dr. Asha Pillai")).toBe("Ap");
    expect(nameSymbol("Prof Nilesh Gaikwad")).toBe("Ng");
    expect(nameSymbol("Smt. Farida Ansari")).toBe("Fa");
  });

  it("takes two letters of a single name, and keeps a name that is only a title", () => {
    expect(nameSymbol("Shalini")).toBe("Sh");
    expect(nameSymbol("Dr")).toBe("Dr");
    expect(nameSymbol("")).toBe("");
  });

  it("has the colour of the first subject the teacher takes", () => {
    const subjects = ["Biology", "Chemistry", "Maths", "Physics"].map((name) => ({ name, symbol: name.slice(0, 2) }));
    expect(subjectIn("Physics", subjects)).toBe(3);
    expect(subjectIn("physics and maths, Class 11", subjects)).toBe(3);
    expect(subjectIn("Dance", subjects)).toBe(-1);
    expect(subjectIn("", subjects)).toBe(-1);
  });

  it("fills its rows: no row ends with one lonely tile", () => {
    expect([4, 5, 6, 7, 8, 9, 10, 11, 12].map(tilesInRow)).toEqual([4, 5, 6, 4, 4, 5, 5, 6, 6]);
  });
});
