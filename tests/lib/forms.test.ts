import { describe, expect, it } from "vitest";
import { NotFoundError, UserError } from "@/lib/errors";
import { choice, choices, day, id, maybeDay, maybeId, maybeRupees, needed, readForm, rupees, tick, toState, whole, words } from "@/lib/forms";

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

describe("a problem becomes something the form can show", () => {
  it("under its field, or above the form when it has none", () => {
    expect(toState(new UserError("Too much.", "amount"))).toEqual({ errors: { amount: "Too much." } });
    expect(toState(new UserError("This student has left."))).toEqual({ error: "This student has left." });
  });
  it("leaves anything else alone, so it isn't hidden", () => {
    expect(toState(new NotFoundError())).toBeNull();
    expect(toState(new Error("disk full"))).toBeNull();
  });
});
