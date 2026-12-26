import { describe, expect, it } from "vitest";
import type { PublicBatch, PublicSite } from "@/features/website/public";
import { questions } from "@/features/website/questions";
import { batchHours, batchNote, classRange, courseGroups, dayName, exampleOf, headline, hours, lead, list, officeRows, placeOf, where, batchTime } from "@/features/website/words";

const batch = (seats: number, name = "Class 10 Evening"): PublicBatch => ({ id: 1, name, branchId: 1, branchName: "Main Road branch", startsOn: "2026-04-01", endsOn: "2027-03-31", seats, open: 5, times: [], weekdays: [] });
const course = (classLevel: string, feePaise: number, batches = [batch(30)]) => ({ id: 1, name: "Science", classLevel, teaches: "", summary: "", months: 11, feePaise, batches });
const branch = (name: string, city = "", area = "") => ({ id: 1, name, area, city, phone: "" });
const site = (values: Partial<PublicSite> = {}): PublicSite => ({
  name: "Ingenious Academy", headline: "", about: [], phone: "", whatsapp: "", email: "", officeHours: "", paysByUpi: false, refundWithinDays: 10, minimumAge: null,
  feePolicy: [], isSample: false, branches: [], courses: [], teachers: [], results: [], ...values,
});

describe("words in a row", () => {
  it("are joined the way people write them", () => {
    expect([list([]), list(["A"]), list(["A", "B"]), list(["A", "B", "C"])]).toEqual(["", "A", "A and B", "A, B and C"]);
  });
});

describe("the classes the academy teaches", () => {
  it("are named once, in order", () => {
    expect(classRange(["Class 12", "Class 10", "Class 12", "Class 11"])).toBe("Class 10, 11 and 12");
  });
  it("become a range when more than three follow each other", () => {
    expect(classRange(["Class 9", "Class 8", "Class 10", "Class 11", "Class 12"])).toBe("Class 8 to 12");
    expect(classRange(["Class 5", "Class 8", "Class 9", "Class 10"])).toBe("Class 5, 8, 9 and 10");
  });
  it("keep other names after the numbered ones", () => {
    expect(classRange(["Droppers", "Class 12"])).toBe("Class 12 and Droppers");
    expect(classRange(["Droppers"])).toBe("Droppers");
    expect(classRange([])).toBe("");
  });
});

describe("the first line of the website", () => {
  it("is the owner's own when there is one", () => {
    expect(headline(site({ headline: "Maths coaching in Sitabuldi", courses: [course("Class 10", 1)] }))).toBe("Maths coaching in Sitabuldi");
  });
  it("otherwise says what is taught and to whom", () => {
    expect(headline(site({ courses: [course("Class 10", 1), course("Class 11", 1)] }))).toBe("Coaching for Class 10 and 11");
  });
  it("still says what the academy is before the first course is added", () => {
    expect(headline(site())).toBe("Classroom coaching for students");
  });
});

describe("the lines under it", () => {
  const phone = "and you follow attendance, marks and fees on your phone.";
  it("give the biggest batch and the lowest fee", () => {
    const courses = [course("Class 10", 36_000_00, [batch(12), batch(30)]), course("Class 11", 24_000_00, [batch(15)])];
    expect(lead(site({ courses }))).toBe(`No batch has more than 30 students. Courses start at ₹24,000, ${phone}`);
  });
  it("don't boast about a big batch", () => {
    const courses = [course("Class 10", 24_000_00, [batch(41)]), course("Class 11", 36_000_00, [batch(20)])];
    expect(lead(site({ courses }))).toBe(`Courses start at ₹24,000, ${phone}`);
  });
  it("leave out what isn't known yet", () => {
    expect(lead(site({ courses: [course("Class 10", 24_000_00, [])] }))).toBe(`The course fee is ₹24,000, ${phone}`);
    expect(lead(site())).toBe("Classes are held in the classroom. You follow attendance, marks and fees on your phone.");
  });
});

describe("where the academy is", () => {
  it("names the towns when the branches have one, otherwise the branches", () => {
    expect(where([branch("Sitabuldi", "Nagpur"), branch("Dharampeth", "Nagpur"), branch("Civil Lines", "Wardha")])).toBe("Nagpur and Wardha");
    expect(where([branch("Main Road branch"), branch("Station Road branch")])).toBe("Main Road branch and Station Road branch");
    expect(where([])).toBe("");
  });
});

describe("the hours of a batch", () => {
  it("say morning or evening once when both ends share it", () => {
    expect([hours("16:00", "17:00"), hours("07:00", "09:00"), hours("11:30", "13:00"), hours("16:30", "17:15"), hours("12:00", "13:00")])
      .toEqual(["4 to 5 pm", "7 to 9 am", "11:30 am to 1 pm", "4:30 to 5:15 pm", "12 to 1 pm"]);
  });
  it("come after the days, one stretch after the other", () => {
    expect(batchHours([{ days: "Mon to Fri", from: "16:00", to: "17:00" }, { days: "Sat", from: "10:00", to: "12:00" }])).toBe("Mon to Fri, 4 to 5 pm. Sat, 10 am to 12 pm");
    expect(batchHours([])).toBe("");
  });
});

describe("the office hours", () => {
  it("become rows of days and hours", () => {
    expect(officeRows("Monday to Saturday, 9 am to 8 pm")).toEqual([{ days: "Monday to Saturday", hours: "9 am to 8 pm", key: "mon-sat" }]);
    expect(officeRows("Mon to Fri, 9 am to 8 pm; Sunday, 10 am to 1 pm")).toEqual([
      { days: "Mon to Fri", hours: "9 am to 8 pm", key: "mon-fri" }, { days: "Sunday", hours: "10 am to 1 pm", key: "sun" },
    ]);
  });
  it("stay as they were written when they can't be split", () => {
    expect(officeRows("Open all day")).toBeNull();
    expect(officeRows("Every day, 9 am to 8 pm")).toEqual([{ days: "Every day", hours: "9 am to 8 pm", key: undefined }]);
    expect(officeRows("")).toBeNull();
  });
});

describe("the day of the next class", () => {
  const friday = "2026-12-25";
  it("is said the way people say it", () => {
    expect([dayName(friday, friday), dayName("2026-12-26", friday), dayName("2026-12-28", friday)]).toEqual(["Today", "Tomorrow", "Monday"]);
  });
  it("has a date once the weekday alone could mean this week", () => {
    expect([dayName("2026-12-31", friday), dayName("2027-01-01", friday)]).toEqual(["Thursday", "Fri, 1 Jan"]);
  });
});

describe("where a branch is", () => {
  it("is its area and city, as far as the office wrote them", () => {
    expect(placeOf(branch("Station Road branch", "Bhopal", "Opposite the railway station"))).toBe("Opposite the railway station, Bhopal");
    expect(placeOf(branch("Station Road branch", "", "Opposite the railway station"))).toBe("Opposite the railway station");
    expect(placeOf(branch("Station Road branch"))).toBe("");
  });
  it("doesn't repeat what the branch's name already says", () => {
    expect(placeOf(branch("Main Road branch", "Bhopal", "Main road"))).toBe("Bhopal");
  });
});

describe("the line about a batch", () => {
  const today = "2026-12-25";
  const evening = { ...batch(30), open: 13 };
  it("names the batch, its branch and the seats left", () => {
    expect(batchNote(evening, { today, branches: 2 })).toBe("Class 10 Evening, Main Road branch, 13 seats open");
    expect(batchNote({ ...evening, open: 1 }, { today, branches: 2 })).toBe("Class 10 Evening, Main Road branch, 1 seat open");
    expect(batchNote({ ...evening, open: 0 }, { today, branches: 2 })).toBe("Class 10 Evening, Main Road branch, full now");
  });
  it("leaves the branch out when there is only one", () => {
    expect(batchNote(evening, { today, branches: 1 })).toBe("Class 10 Evening, 13 seats open");
  });
  it("says when a new batch starts", () => {
    expect(batchNote({ ...evening, startsOn: "2027-01-04" }, { today, branches: 1 })).toBe("Class 10 Evening, starts on 4 Jan 2027, 13 seats open");
  });
});

describe("the batch in the pictures", () => {
  const times = [{ days: "Mon to Fri", from: "16:00", to: "18:00" }];
  it("is the first real one that has a timetable", () => {
    const courses = [course("Class 10", 24_000_00, [batch(30, "Class 10 New")]), { ...course("Class 11", 36_000_00, [{ ...batch(30, "Class 11 Morning"), times }]), teaches: "Physics, Chemistry,  Maths" }];
    expect(exampleOf(site({ courses }), "2026-12-25")).toEqual({ batch: "Class 11 Morning", hours: "Mon to Fri, 4 to 6 pm", subjects: ["Physics", "Chemistry", "Maths"], feePaise: 36_000_00, today: "2026-12-25" });
  });
  it("still shows something before the first timetable is made", () => {
    expect(exampleOf(site(), "2026-12-25")).toMatchObject({ batch: "Evening batch", hours: "Mon to Fri, 4 to 6 pm", subjects: [], today: "2026-12-25" });
  });
});

describe("the questions parents ask", () => {
  const answer = (values: Partial<PublicSite>, about: RegExp) => questions(site(values)).find((item) => about.test(item.question))?.answer;
  it("offer UPI from the phone only when the academy has a UPI ID", () => {
    expect(answer({ paysByUpi: true }, /pay the fees/)).toMatch(/from your phone/);
    expect(answer({ paysByUpi: false }, /pay the fees/)).not.toMatch(/from your phone/);
  });
  it("give the academy's own number of days for a refund", () => {
    expect(answer({ refundWithinDays: 7 }, /leaves/)).toMatch(/within 7 days/);
  });
  it("say how old a child must be only when the academy has set an age", () => {
    expect(answer({ minimumAge: 16 }, /How old/)).toBe("At least 16 on the day they join.");
    expect(answer({ minimumAge: null }, /How old/)).toBeUndefined();
  });
});

describe("the courses in the menu", () => {
  const names = (groups: ReturnType<typeof courseGroups>) => groups.map((group) => [group.label, group.courses.map((one) => one.classLevel)]);
  it("stand under their class", () => {
    expect(names(courseGroups([course("Class 12", 1), course("Class 10", 1), course("Class 12", 1)]))).toEqual([["Class 10", ["Class 10"]], ["Class 12", ["Class 12", "Class 12"]]]);
  });
  it("share three columns when there are more classes than that", () => {
    const courses = ["Class 8", "Class 9", "Class 10", "Class 11", "Class 12"].map((level) => course(level, 1));
    expect(names(courseGroups(courses))).toEqual([["Class 8 and 9", ["Class 8", "Class 9"]], ["Class 10 and 11", ["Class 10", "Class 11"]], ["Class 12", ["Class 12"]]]);
  });
  it("are none before the first course is added", () => {
    expect(courseGroups([])).toEqual([]);
  });
});

describe("the time beside a batch's row of days", () => {
  it("is only the time when it is the same on every day", () => {
    expect(batchTime([{ days: "Mon, Wed and Fri", from: "16:00", to: "18:00" }])).toBe("4 to 6 pm");
  });
  it("names the days when they have different times", () => {
    expect(batchTime([{ days: "Mon", from: "16:00", to: "18:00" }, { days: "Sat", from: "10:00", to: "13:00" }])).toBe("Mon, 4 to 6 pm. Sat, 10 am to 1 pm");
  });
  it("says so when nothing is in the timetable yet", () => {
    expect(batchTime([])).toBe("Days not fixed yet");
  });
});
