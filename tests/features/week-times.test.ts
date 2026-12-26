import { describe, expect, it } from "vitest";
import { weekTimes } from "@/features/website/week-times";

const lesson = (weekday: number, startTime: string, endTime: string) => ({ weekday, startTime, endTime });

describe("the time of a batch, as a parent reads it", () => {
  it("names the day and the time of a single class", () => {
    expect(weekTimes([lesson(1, "07:00", "08:00")])).toEqual([{ days: "Mon", from: "07:00", to: "08:00" }]);
  });
  it("is empty while the batch has no classes", () => {
    expect(weekTimes([])).toEqual([]);
  });
  it("joins classes that follow each other, in whatever order they were saved", () => {
    expect(weekTimes([lesson(1, "08:00", "09:00"), lesson(1, "07:00", "08:00")])).toEqual([{ days: "Mon", from: "07:00", to: "09:00" }]);
  });
  it("keeps two times on one day when there is a break between them", () => {
    expect(weekTimes([lesson(1, "07:00", "08:00"), lesson(1, "08:15", "09:15")]))
      .toEqual([{ days: "Mon", from: "07:00", to: "08:00" }, { days: "Mon", from: "08:15", to: "09:15" }]);
  });
  it("joins classes that overlap", () => {
    expect(weekTimes([lesson(1, "07:00", "08:30"), lesson(1, "08:00", "09:00")])).toEqual([{ days: "Mon", from: "07:00", to: "09:00" }]);
  });
  it("ends with the last class to finish, even when a shorter one starts later", () => {
    expect(weekTimes([lesson(1, "07:00", "10:00"), lesson(1, "08:00", "09:00")])).toEqual([{ days: "Mon", from: "07:00", to: "10:00" }]);
  });
  it("counts the same class only once", () => {
    expect(weekTimes([lesson(1, "07:00", "08:00"), lesson(1, "07:00", "08:00")])).toEqual([{ days: "Mon", from: "07:00", to: "08:00" }]);
  });
  it("puts days with the same time on one line", () => {
    expect(weekTimes([lesson(7, "10:00", "12:00"), lesson(6, "10:00", "12:00")])).toEqual([{ days: "Sat and Sun", from: "10:00", to: "12:00" }]);
  });
  it("starts with the first day of the week, and on that day with the earliest time", () => {
    const list = [lesson(3, "06:00", "07:00"), lesson(1, "18:00", "19:00"), lesson(5, "07:00", "08:00"), lesson(1, "07:00", "08:00")];
    expect(weekTimes(list)).toEqual([
      { days: "Mon and Fri", from: "07:00", to: "08:00" }, { days: "Mon", from: "18:00", to: "19:00" }, { days: "Wed", from: "06:00", to: "07:00" },
    ]);
  });
  it("leaves the list it was given as it was", () => {
    const list = [lesson(1, "18:00", "19:00"), lesson(1, "07:00", "08:00")];
    weekTimes(list);
    expect(list).toEqual([lesson(1, "18:00", "19:00"), lesson(1, "07:00", "08:00")]);
  });
});

describe("the names of the days", () => {
  const days = (...weekdays: number[]) => weekTimes(weekdays.map((weekday) => lesson(weekday, "07:00", "08:00"))).map((line) => line.days);

  it("are listed with commas and one \"and\"", () => {
    expect(days(1, 3, 5)).toEqual(["Mon, Wed and Fri"]);
    expect(days(1, 3, 5, 7)).toEqual(["Mon, Wed, Fri and Sun"]);
  });
  it("become a range from three days in a row, not from two", () => {
    expect(days(1, 2, 3, 4, 5)).toEqual(["Mon to Fri"]);
    expect(days(2, 3, 4)).toEqual(["Tue to Thu"]);
    expect(days(1, 2)).toEqual(["Mon and Tue"]);
  });
  it("can mix ranges and single days", () => {
    expect(days(1, 2, 3, 5)).toEqual(["Mon to Wed and Fri"]);
    expect(days(1, 2, 4, 5, 6)).toEqual(["Mon, Tue and Thu to Sat"]);
    expect(days(1, 2, 3, 5, 7)).toEqual(["Mon to Wed, Fri and Sun"]);
  });
  it("start the week on Monday, so Sunday doesn't run on into it", () => {
    expect(days(7, 6, 1)).toEqual(["Mon, Sat and Sun"]);
  });
});
