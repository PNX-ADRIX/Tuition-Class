import { describe, expect, it } from "vitest";
import { studentTabs } from "@/features/students/access";
import { can, inBranch, requireBranch, requirePermission, type Actor } from "@/lib/permissions";

const person = (role: Actor["role"], branchId: number | null = 1): Actor => ({ id: 1, role, name: "Test", branchId });

describe("what each role may do", () => {
  it("keeps fees away from teachers and counsellors", () => {
    expect(can(person("teacher"), "fees.view")).toBe(false);
    expect(can(person("counsellor"), "fees.view")).toBe(false);
    expect(can(person("accountant"), "fees.collect")).toBe(true);
  });
  it("lets only the owner and managers undo money", () => {
    expect(can(person("owner"), "fees.adjust")).toBe(true);
    expect(can(person("manager"), "fees.adjust")).toBe(true);
    expect(can(person("accountant"), "fees.adjust")).toBe(false);
  });
  it("leaves staff accounts and settings to the owner", () => {
    for (const role of ["manager", "counsellor", "accountant", "teacher", "parent", "student"] as const) {
      expect(can(person(role), "setup")).toBe(false);
    }
    expect(can(person("owner"), "setup")).toBe(true);
  });
  it("shows a student's attendance and marks to those who write them, and the fees to those who handle them", () => {
    const tabs = (role: Actor["role"]) => studentTabs(person(role));
    for (const role of ["owner", "manager"] as const) expect(tabs(role)).toEqual(["details", "attendance", "marks", "fees"]);
    expect(tabs("teacher")).toEqual(["details", "attendance", "marks"]);
    expect(tabs("accountant")).toEqual(["details", "fees"]);
    expect(tabs("counsellor")).toEqual(["details"]);
    expect(tabs("parent")).toEqual([]);
  });
  it("gives families nothing in the office", () => {
    for (const role of ["parent", "student"] as const) {
      expect(can(person(role), "students.view")).toBe(false);
      expect(can(person(role), "attendance.mark")).toBe(false);
    }
  });
});

describe("branches", () => {
  it("shows the owner every branch and staff only their own", () => {
    expect(inBranch(person("owner", null), 7)).toBe(true);
    expect(inBranch(person("manager", 1), 1)).toBe(true);
    expect(inBranch(person("manager", 1), 2)).toBe(false);
  });
  it("treats staff with no branch as having no access, not all access", () => {
    expect(inBranch(person("counsellor", null), 1)).toBe(false);
  });
  it("hides other branches instead of naming them", () => {
    expect(() => requireBranch(person("manager", 1), 2)).toThrow("Not found");
  });
  it("refuses an action the role doesn't have", () => {
    expect(() => requirePermission(person("teacher"), "fees.collect")).toThrow("You don't have access to this.");
  });
});
