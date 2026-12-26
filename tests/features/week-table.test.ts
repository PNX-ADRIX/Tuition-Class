import { describe, expect, it } from "vitest";
import type { PublicBatch, PublicCourse } from "@/features/website/public";
import { symbolsFor, weekOf } from "@/features/website/week-table";

const batch = (id: number, name: string, classes: PublicBatch["classes"]): PublicBatch => ({
  id, name, classes, branchId: 1, branchName: "Main Road branch", startsOn: "2026-06-15", endsOn: "2027-05-14", seats: 20, open: 5, times: [], weekdays: [],
});
const course = (id: number, ...batches: PublicBatch[]): PublicCourse => ({ id, name: `Course ${id}`, classLevel: "Class 10", teaches: "", summary: "", months: 11, feePaise: 24_000_00, batches });

describe("a subject's two letters", () => {
  it("are its first two, written as an element is", () => {
    expect([...symbolsFor(["Maths", "Physics", "Chemistry", "Biology"]).values()]).toEqual(["Ma", "Ph", "Ch", "Bi"]);
  });
  it("skip to the next free letter when another subject has them", () => {
    expect([...symbolsFor(["Marathi", "Maths", "Science", "Social Science"]).values()]).toEqual(["Ma", "Mt", "Sc", "So"]);
  });
  it("cope with one letter, signs and other scripts", () => {
    expect([...symbolsFor(["C", "3D drawing", "गणित", "&"]).values()]).toEqual(["C", "Dd", "गण", "&"]);
  });
  it("stay different when every pair is used up", () => {
    const symbols = [...symbolsFor(["Art", "Ar", "Arr", "A"]).values()];
    expect(new Set(symbols).size).toBe(symbols.length);
  });
});

describe("the academy's week as a table", () => {
  const evening = batch(1, "Evening", [{ weekday: 2, from: "16:00", to: "17:00", subject: "Physics" }, { weekday: 1, from: "16:00", to: "17:00", subject: "Maths" }]);
  const morning = batch(2, "Morning", [{ weekday: 1, from: "07:30", to: "09:00", subject: "Biology" }]);

  it("has a row for each hour in which a class starts, from the morning on", () => {
    expect(weekOf([course(1, evening), course(2, morning)]).hours).toEqual([7, 16]);
  });
  it("names each class with its course, batch, branch and exact time, day by day", () => {
    const { slots } = weekOf([course(1, evening), course(2, morning)]);
    expect(slots.map((slot) => [slot.weekday, slot.hour, slot.subject, slot.courseId])).toEqual([[1, 7, "Biology", 2], [1, 16, "Maths", 1], [2, 16, "Physics", 1]]);
    expect(slots[0]).toEqual({ courseId: 2, weekday: 1, hour: 7, from: "07:30", to: "09:00", subject: "Biology", batchName: "Morning", branchName: "Main Road branch" });
  });
  it("lists each subject once, by name, so a subject keeps its colour", () => {
    expect(weekOf([course(1, evening), course(2, morning)]).subjects).toEqual([{ name: "Biology", symbol: "Bi" }, { name: "Maths", symbol: "Ma" }, { name: "Physics", symbol: "Ph" }]);
  });
  it("is empty before there is a timetable", () => {
    expect(weekOf([course(1, batch(1, "New", []))])).toEqual({ hours: [], subjects: [], slots: [] });
  });
});
