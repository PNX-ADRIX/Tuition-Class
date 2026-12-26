import { describe, expect, it } from "vitest";
import { nameTiles } from "@/features/website/name-tiles";
import type { PublicCourse } from "@/features/website/public";

const course = (id: number, classLevel: string, subjects: string[]): PublicCourse => ({
  id, name: `Course ${id}`, classLevel, teaches: "", summary: "", months: 11, feePaise: 24_000_00,
  batches: [{
    id, name: "Evening", branchId: 1, branchName: "Main Road branch", startsOn: "2026-06-15", endsOn: "2027-05-14", seats: 20, open: 5, times: [], weekdays: [],
    classes: subjects.map((subject, i) => ({ weekday: i + 1, from: "16:00", to: "17:00", subject })),
  }],
});
const symbols = (name: string, courses: PublicCourse[] = []) => nameTiles({ name, courses }).map((tile) => tile.symbol);

describe("the tiles on the first screen", () => {
  it("spell Ingenious with real elements, whatever follows it in the name", () => {
    for (const name of ["Ingenious Academy", "INGENIOUS", " Ingenious Academy, Pune"]) expect(symbols(name).join("")).toBe("InGeNiOUS");
  });
  it("give each element its own number", () => {
    expect(nameTiles({ name: "Ingenious Academy", courses: [] }).map((tile) => [tile.name, tile.number]))
      .toEqual([["Indium", 49], ["Germanium", 32], ["Nickel", 28], ["Oxygen", 8], ["Uranium", 92], ["Sulphur", 16]]);
  });
  it("show the subjects of an academy with another name, and who learns them", () => {
    const courses = [course(1, "Class 11", ["Maths", "Physics"]), course(2, "Class 10", ["Maths"])];
    expect(nameTiles({ name: "Ingeniously Yours", courses })).toMatchObject([
      { symbol: "Ma", number: 1, name: "Maths", fact: "Taught in Class 10 and 11." }, { symbol: "Ph", number: 2, name: "Physics", fact: "Taught in Class 11." },
    ]);
  });
  it("are at most six, which is what the first screen holds", () => {
    expect(symbols("Other", [course(1, "Class 9", ["Art", "Biology", "Chemistry", "Drawing", "English", "French", "Geography"])])).toHaveLength(6);
  });
});
