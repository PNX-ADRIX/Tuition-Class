import { describe, expect, it } from "vitest";
import { KnownPersonError, NotFoundError, UserError } from "@/lib/errors";
import { choice, choices, day, each, firstProblem, id, maybeDay, maybeId, maybeRupees, maybeScore, needed, readForm, rupees, tick, toState, upload, whole, words } from "@/lib/forms";

const form = (entries: [string, string][]) => {
  const data = new FormData();
  for (const [name, value] of entries) data.append(name, value);
  return data;
};
const read = (field: Parameters<typeof readForm>[0][string], ...values: string[]) => readForm({ it: field }, form(values.map((value) => ["it", value])));

describe("reading a form", () => {
  it("gives typed values and ignores fields nobody asked for", () => {
    const result = readForm(
      { name: needed("Write a name."), fee: rupees("Write the fee."), batchId: id("Pick a batch."), joinedOn: day("Pick a date."), agreed: tick, papers: choices(["photo", "id"]) },
      form([["name", "  Asha  Verma "], ["fee", "₹12,500.50"], ["batchId", "7"], ["joinedOn", "2026-12-25"], ["agreed", "on"], ["papers", "photo"], ["papers", "id"], ["role", "owner"]]),
    );
    expect(result).toEqual({ values: { name: "Asha  Verma", fee: 1_250_050, batchId: 7, joinedOn: "2026-12-25", agreed: true, papers: ["photo", "id"] } });
  });
  it("collects every problem at once, each under its own field", () => {
    const result = readForm({ name: needed("Write a name."), fee: rupees("Write the fee."), joinedOn: day("Pick a date."), note: words() }, form([["fee", "twelve"], ["joinedOn", "2026-02-30"]]));
    expect(result).toEqual({ errors: { name: "Write a name.", fee: "Write the fee.", joinedOn: "Pick a date." } });
  });
  it("leaves empty optional fields empty, and never turns them into zero or today", () => {
    expect(readForm({ a: words(), b: maybeId, c: maybeDay, d: maybeRupees, e: tick, f: choices(["x"]) }, form([["b", ""], ["c", ""]])))
      .toEqual({ values: { a: "", b: null, c: null, d: 0, e: false, f: [] } });
  });
  it("refuses values that only look right", () => {
    expect(read(id("Pick one."), "1.5")).toEqual({ errors: { it: "Pick one." } });
    expect(read(id("Pick one."), "0")).toEqual({ errors: { it: "Pick one." } });
    expect(read(id("Pick one."), "99999999999")).toEqual({ errors: { it: "Pick one." } });
    expect(read(maybeId, "abc")).toEqual({ errors: { it: "Pick one from the list." } });
    expect(read(maybeDay, "25/12/2026")).toEqual({ errors: { it: "Pick a date." } });
    expect(read(maybeRupees, "1e3")).toEqual({ errors: { it: "Write an amount, like 1500." } });
    expect(read(rupees("Write the fee."), "")).toEqual({ errors: { it: "Write the fee." } });
    expect(read(choice(["cash", "upi"], "Pick how it was paid."), "gold")).toEqual({ errors: { it: "Pick how it was paid." } });
    expect(read(choices(["photo"]), "photo", "secret")).toEqual({ errors: { it: "Pick one from the list." } });
    expect(read(whole("Write the seats.", 1, 500), "501")).toEqual({ errors: { it: "Write a number from 1 to 500." } });
    expect(read(whole("Write the seats.", 1, 500), "ten")).toEqual({ errors: { it: "Write the seats." } });
  });
  it("refuses text that is too long, and files where text belongs", () => {
    expect(read(needed("Write a name.", 5), "abcdef")).toEqual({ errors: { it: "Keep this to 5 characters." } });
    const data = new FormData();
    data.append("it", new File(["x"], "x.txt"));
    expect(readForm({ it: needed("Write a name.") }, data)).toEqual({ errors: { it: "Write a name." } });
  });
});

describe("one value for each student", () => {
  const field = { mark: each(choice(["present", "absent"], "Pick one.")) };
  it("is read by the student's number", () => {
    expect(readForm(field, form([["mark-12", "present"], ["mark-7", "absent"], ["mark-x", "present"], ["mark-0", "present"], ["other-3", "absent"], ["mark", "absent"]])))
      .toEqual({ values: { mark: { 12: "present", 7: "absent" } } });
    expect(readForm(field, form([]))).toEqual({ values: { mark: {} } });
  });
  it("shows a problem at the right student", () => {
    expect(readForm(field, form([["mark-12", "late"], ["mark-7", "absent"]]))).toEqual({ errors: { "mark-12": "Pick one." } });
  });
  it("reads test marks with up to two decimals, and an empty box as no mark", () => {
    const score = (text: string) => readForm({ score: each(maybeScore) }, form([["score-4", text]]));
    expect(score("43.5")).toEqual({ values: { score: { 4: 43.5 } } });
    expect(score(" 0 ")).toEqual({ values: { score: { 4: 0 } } });
    expect(score("")).toEqual({ values: { score: { 4: null } } });
    for (const wrong of ["4,5", "-1", "12.345", "AB", "1e2"]) expect(score(wrong), wrong).toEqual({ errors: { "score-4": "Write a number, like 42 or 42.5." } });
  });
});

describe("a problem becomes something the form can show", () => {
  it("under its field, or above the form when it has none", () => {
    expect(toState(new UserError("Too much.", "amount"))).toEqual({ errors: { amount: "Too much." } });
    expect(toState(new UserError("This student has left."))).toEqual({ error: "This student has left." });
  });
  it("with the person it asks about, when a number already belongs to someone", () => {
    expect(toState(new KnownPersonError({ id: 7, name: "Rekha Bhosale" }, "phone"))).toEqual({
      errors: { phone: "This number belongs to Rekha Bhosale. Tick the box if this is the same person, or correct the number." }, person: { id: 7, name: "Rekha Bhosale" },
    });
  });
  it("at a button without fields, whichever kind it is", () => {
    expect(firstProblem({ turn: 1, errors: { amountPaise: "The balance is ₹7,200. You can't take more than that." } })).toBe("The balance is ₹7,200. You can't take more than that.");
    expect(firstProblem({ turn: 1, error: "This payment was already checked." })).toBe("This payment was already checked.");
    expect(firstProblem({ turn: 1, done: "Saved." })).toBeUndefined();
  });
  it("leaves anything else alone, so it isn't hidden", () => {
    expect(toState(new NotFoundError())).toBeNull();
    expect(toState(new Error("disk full"))).toBeNull();
  });
});

describe("a file in a form", () => {
  const send = (file: File) => {
    const data = new FormData();
    data.append("it", file);
    return readForm({ it: upload("Pick the Excel file first.") }, data);
  };
  it("is handed on as it came", async () => {
    const file = send(new File(["rows"], "students.xlsx")).values?.it as File;
    expect(await file.text()).toBe("rows");
  });
  it("is asked for when nothing was picked, which browsers send as an empty file", () => {
    expect(send(new File([], ""))).toEqual({ errors: { it: "Pick the Excel file first." } });
    expect(readForm({ it: upload("Pick the Excel file first.") }, form([["it", "students.xlsx"]]))).toEqual({ errors: { it: "Pick the Excel file first." } });
  });
});
