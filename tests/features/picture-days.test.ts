import { describe, expect, it } from "vitest";
import { summarise } from "@/features/attendance/service";
import { exampleAttendance, exampleFees, exampleTests, nextLessons, readHours } from "@/features/website/picture-days";
import { addDays, weekdayOf } from "@/lib/dates";

const TODAY = "2026-12-26"; // a Saturday
const WEEK = "Mon to Fri, 4 to 5 pm";
const SUBJECTS = ["Maths", "Physics", "Chemistry"];
/** Every day of two years, so a new year, a short month and every weekday get their turn. */
const DAYS = Array.from({ length: 730 }, (_, i) => addDays("2026-12-26", i));

describe("the hours of a batch, read back from its text", () => {
  const slot = (weekdays: number[], from: string | null, to: string | null) => ({ weekdays, from, to });

  it("give the days and the times", () => {
    expect(readHours(WEEK)).toEqual([slot([1, 2, 3, 4, 5], "16:00", "17:00")]);
    expect(readHours("Mon, Wed and Fri, 7 to 9 am")).toEqual([slot([1, 3, 5], "07:00", "09:00")]);
    expect(readHours("Sat and Sun, 10 am to 12 pm")).toEqual([slot([6, 7], "10:00", "12:00")]);
    expect(readHours("Mon to Wed, Fri and Sun, 11:30 am to 1 pm")).toEqual([slot([1, 2, 3, 5, 7], "11:30", "13:00")]);
  });
  it("can hold more than one stretch", () => {
    expect(readHours("Mon to Fri, 4:30 to 5:15 pm. Sat, 12 to 1 pm")).toEqual([slot([1, 2, 3, 4, 5], "16:30", "17:15"), slot([6], "12:00", "13:00")]);
  });
  it("are read loosely when somebody types them", () => {
    expect(readHours("Monday - Saturday 5pm-7 p.m.")).toEqual([slot([1, 2, 3, 4, 5, 6], "17:00", "19:00")]);
    expect(readHours("Sat to Mon, 11 to 1 pm")).toEqual([slot([1, 6, 7], "11:00", "13:00")]);
    expect(readHours("Every day, 6 to 7 am")).toEqual([slot([1, 2, 3, 4, 5, 6, 7], "06:00", "07:00")]);
  });
  it("mean Monday to Friday when no day is named", () => {
    for (const text of ["", "By arrangement", "For three months"]) expect(readHours(text)).toEqual([slot([1, 2, 3, 4, 5], null, null)]);
    expect(readHours("4 to 5 pm")).toEqual([slot([1, 2, 3, 4, 5], "16:00", "17:00")]);
  });
});

describe("the classes on the phone", () => {
  it("are today's, or the next day's that has any", () => {
    expect(nextLessons("2026-12-24", WEEK, SUBJECTS).date).toBe("2026-12-24");
    expect(nextLessons(TODAY, WEEK, SUBJECTS).date).toBe("2026-12-28");
    expect(nextLessons(TODAY, "Sat and Sun, 10 am to 12 pm", SUBJECTS).date).toBe(TODAY);
  });
  it("share the batch's time, an hour or more each", () => {
    const times = (hours: string, subjects: string[]) => nextLessons(TODAY, hours, subjects).lessons.map(({ from, to, subject }) => `${from} ${to} ${subject}`);
    expect(times(WEEK, SUBJECTS)).toEqual(["16:00 17:00 Maths"]);
    expect(times("Mon to Fri, 5 to 7 pm", SUBJECTS)).toEqual(["17:00 18:00 Maths", "18:00 19:00 Physics"]);
    expect(times("Mon to Fri, 5 to 7 pm", ["Maths"])).toEqual(["17:00 19:00 Maths"]);
    expect(times("Sat, 9 am to 3 pm", ["A", "B", "C", "D", "E", "F"])).toEqual(["09:00 10:30 A", "10:30 12:00 B", "12:00 13:30 C", "13:30 15:00 D"]);
  });
  it("take the times of the day they are on", () => {
    expect(nextLessons(TODAY, "Mon to Fri, 4 to 5 pm. Sat, 10 to 11 am", SUBJECTS).lessons).toEqual([{ subject: "Maths", from: "10:00", to: "11:00" }]);
  });
  it("still name the subjects when the time can't be read", () => {
    expect(nextLessons(TODAY, "", ["Maths", "Physics"]).lessons).toEqual([{ subject: "Maths", from: null, to: null }, { subject: "Physics", from: null, to: null }]);
  });
});

describe("the attendance in the picture", () => {
  const shown = exampleAttendance(TODAY, WEEK, SUBJECTS);

  it("lists the last five class days, newest first", () => {
    expect(shown.days.map((day) => day.date)).toEqual(["2026-12-25", "2026-12-24", "2026-12-23", "2026-12-22", "2026-12-21"]);
  });
  it("is mostly present, with one late and one absent", () => {
    expect(shown.days.map((day) => day.mark).sort()).toEqual(["absent", "late", "present", "present", "present"]);
  });
  it("counts every class day of the month so far", () => {
    expect(shown).toMatchObject({ month: "2026-12", came: 17, late: 1, absent: 1, leave: 1 });
  });
  it("shows last month until five days of this one are over", () => {
    expect(exampleAttendance("2027-01-07", WEEK, SUBJECTS)).toMatchObject({ month: "2026-12", came: 21 });
    expect(exampleAttendance("2027-01-08", WEEK, SUBJECTS)).toMatchObject({ month: "2027-01", came: 4 });
  });
  it("works the percentage out like the system does, on any day and for any batch", () => {
    for (const hours of [WEEK, "Sat and Sun, 10 am to 12 pm", "Wed, 5 to 6 pm"]) {
      const weekdays = readHours(hours)[0].weekdays;
      for (const today of DAYS) {
        const { came, late, absent, leave, percent, days } = exampleAttendance(today, hours, SUBJECTS);
        const marks = [["present", came - late], ["late", late], ["absent", absent], ["leave", leave]] as const;
        expect(summarise(marks.flatMap(([mark, times]) => Array(times).fill(mark))).percent).toBe(percent);
        expect(percent).toBeGreaterThanOrEqual(75);
        expect(days).toHaveLength(5);
        expect(days.every((day) => day.date < today && weekdays.includes(weekdayOf(day.date)))).toBe(true);
      }
    }
  });
  it("goes through the subjects in turn, with something each of them teaches", () => {
    expect(shown.days.map((day) => day.subject)).toEqual(["Chemistry", "Physics", "Maths", "Chemistry", "Physics"]);
    const topics = shown.days.map((day) => day.topic);
    expect(new Set(topics).size).toBe(5);
    expect(exampleAttendance(TODAY, WEEK, ["Vedic studies"]).days.every((day) => day.topic)).toBe(true);
  });
});

describe("the tests in the picture", () => {
  it("are four, newest first, each on a class day before today", () => {
    for (const today of DAYS) {
      const dates = exampleTests(today, WEEK, SUBJECTS).past.map((test) => test.date);
      expect(dates).toHaveLength(4);
      expect(dates).toEqual([...dates].sort().reverse());
      expect(new Set(dates).size).toBe(4);
      expect(dates.every((date) => date < today && weekdayOf(date) < 6)).toBe(true);
    }
  });
  it("say what the first line of the home page says", () => {
    expect(exampleTests(TODAY, WEEK, SUBJECTS).past[0]).toMatchObject({ name: "Unit test 4", subject: "Maths", score: 41, outOf: 50 });
  });
  it("are followed by the next one, after today", () => {
    const { coming } = exampleTests(TODAY, WEEK, SUBJECTS);
    expect(coming).toMatchObject({ name: "Unit test 5", subject: "Physics" });
    expect(coming.date > TODAY).toBe(true);
  });
  it("work with a single subject", () => {
    expect(exampleTests(TODAY, WEEK, ["Maths"]).past.map((test) => test.subject)).toEqual(["Maths", "Maths", "Maths", "Maths"]);
  });
});

describe("the fees in the picture", () => {
  const dates = (today: string) => exampleFees(today, 24_000_00).lines.map((line) => line.dueOn);

  it("are due on the 5th of four months around today", () => {
    expect(dates(TODAY)).toEqual(["2026-11-05", "2026-12-05", "2027-01-05", "2027-02-05"]);
    expect(dates("2027-01-04")).toEqual(["2026-11-05", "2026-12-05", "2027-01-05", "2027-02-05"]);
    expect(dates("2027-01-05")).toEqual(["2026-12-05", "2027-01-05", "2027-02-05", "2027-03-05"]);
  });
  it("have two paid, one due next and one later", () => {
    expect(exampleFees(TODAY, 24_000_00).lines.map((line) => line.standing)).toEqual(["paid", "paid", "next", "later"]);
  });
  it("add up to the course fee to the last paisa", () => {
    for (const fee of [24_000_00, 1_25_000_00, 25_999_00, 9_999_50, 1_00]) {
      const { lines, paidPaise, balancePaise } = exampleFees(TODAY, fee);
      expect(lines.reduce((total, line) => total + line.amountPaise, 0)).toBe(fee);
      expect(paidPaise).toBe(lines[0].amountPaise + lines[1].amountPaise);
      expect(paidPaise + balancePaise).toBe(fee);
    }
    expect(exampleFees(TODAY, 1_25_000_00).lines.map((line) => line.amountPaise)).toEqual(Array(4).fill(31_250_00));
  });
  it("end with the receipt of the last payment, never from a day to come", () => {
    expect(exampleFees(TODAY, 24_000_00).receipt).toEqual({ number: "0148", date: "2026-12-04", amountPaise: 6_000_00 });
    for (const today of DAYS) expect(exampleFees(today, 24_000_00).receipt.date < today).toBe(true);
  });
});
