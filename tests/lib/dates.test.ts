import { describe, expect, it } from "vitest";
import {
  addDays, addMonths, daysBetween, financialYear, formatDate, formatDayShort, formatTime, isDate, isTime, overlaps, todayInIndia, weekdayOf,
} from "@/lib/dates";

describe("dates in India", () => {
  it("uses the Indian day, not the server's", () => {
    // 20:00 UTC on the 24th is already 01:30 on the 25th in India.
    expect(todayInIndia(new Date("2026-12-24T20:00:00Z"))).toBe("2026-12-25");
  });
  it("adds days and months across year ends", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(addMonths("2026-11-30", 3)).toBe("2027-02-28");
    expect(daysBetween("2026-12-25", "2027-01-01")).toBe(7);
  });
  it("counts Monday as 1 and Sunday as 7", () => {
    expect(weekdayOf("2026-12-25")).toBe(5);
    expect(weekdayOf("2026-12-27")).toBe(7);
  });
  it("starts the financial year in April", () => {
    expect(financialYear("2026-03-31")).toBe("2025-26");
    expect(financialYear("2026-04-01")).toBe("2026-27");
    expect(financialYear("2099-12-01")).toBe("2099-00");
  });
  it("writes dates and times the way people say them", () => {
    expect(formatDate("2026-12-05")).toBe("5 Dec 2026");
    expect(formatTime("16:30")).toBe("4:30 pm");
    expect(formatTime("00:05")).toBe("12:05 am");
  });
  it("writes the year after a short date only when it isn't this year", () => {
    expect(formatDayShort("2026-12-25")).toBe("Fri, 25 Dec");
    expect(formatDayShort("2026-12-28", "2026-12-25")).toBe("Mon, 28 Dec");
    expect(formatDayShort("2027-01-04", "2026-12-25")).toBe("Mon, 4 Jan 2027");
  });
  it("knows a real date and time from a broken one", () => {
    expect(isDate("2026-02-30")).toBe(false);
    expect(isDate("2028-02-29")).toBe(true);
    expect(isTime("24:00")).toBe(false);
    expect(isTime("07:45")).toBe(true);
  });
  it("lets one class end as the next begins", () => {
    expect(overlaps("16:00", "17:00", "17:00", "18:00")).toBe(false);
    expect(overlaps("16:00", "17:15", "17:00", "18:00")).toBe(true);
  });
});
