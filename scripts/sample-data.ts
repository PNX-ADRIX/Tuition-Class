import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import {
  attendance, batches, branches, classes, consents, counters, courses, documents, enquiries, enquiryNotes, enrolments, exams, feePlans, guardians,
  instalments, marks, payments, questions, rooms, settings, slots, students, subjects, teacherProfiles, users,
  type AttendanceMark, type EnquirySource, type EnquiryStatus, type PaymentMethod, type Role,
} from "@/db/schema";
import { saveAttendance } from "@/features/attendance/service";
import { claimPayment } from "@/features/fees/claims";
import { recordPayment, writeTodaysReminders } from "@/features/fees/service";
import { createNotice } from "@/features/notices/service";
import { askQuestion } from "@/features/questions/service";
import { markLeft } from "@/features/students/service";
import { classesBetween, type DayClass } from "@/features/timetable/service";
import { hashPassword } from "@/lib/auth/password";
import { addDays, addMonths, financialYear } from "@/lib/dates";
import { UserError } from "@/lib/errors";
import { splitEvenly } from "@/lib/money";
import type { Actor } from "@/lib/permissions";

/** Every made-up account uses this password. The names, numbers and amounts here are invented. */
export const SAMPLE_PASSWORD = "sample1234";

/** Always the same "random" numbers, so every sample academy looks alike. */
function dice(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

const FIRST = ["Aarav", "Diya", "Meera", "Rohan", "Isha", "Arjun", "Saanvi", "Vihaan", "Anaya", "Yash", "Tara", "Dev", "Nisha", "Aditya", "Pooja", "Kunal", "Riya", "Harsh", "Sneha", "Omkar", "Gauri", "Neel", "Kavya", "Ritesh", "Simran", "Tejas"];
const LAST = ["Deshmukh", "Sharma", "Khan", "Patil", "Verma", "Joshi", "Rao", "Singh", "Kulkarni", "Gupta", "Nair", "Thakur", "Mehta", "Yadav", "Chavan", "Iyer", "Sheikh", "Jain"];
const PARENT = ["Suresh", "Anita", "Mahesh", "Sunita", "Rajesh", "Kiran", "Lata", "Vinod", "Rekha", "Prakash"];
/** First names that go with the surname, so that no name looks thrown together. */
const namesFor = (surname: string) => (/^(Khan|Sheikh|Qureshi)$/.test(surname)
  ? { child: ["Kabir", "Farhan", "Zoya", "Alina", "Ayaan", "Sana", "Rehan", "Inaya"], parent: ["Imran", "Shabana", "Farida", "Salim"] }
  : { child: FIRST, parent: PARENT });
const FATHERS = new Set(["Suresh", "Mahesh", "Rajesh", "Imran", "Salim", "Vinod", "Prakash"]);

const COURSES = [
  { name: "Class 10 Maths and Science", classLevel: "Class 10", feePaise: 24_000_00, teaches: "Maths, Physics, Chemistry", summary: "Board exam preparation with a written test every month." },
  { name: "Class 11 Science", classLevel: "Class 11", feePaise: 36_000_00, teaches: "Physics, Chemistry, Maths", summary: "The full Class 11 syllabus, with doubt sessions before each test." },
  { name: "Class 12 Science", classLevel: "Class 12", feePaise: 42_000_00, teaches: "Physics, Chemistry, Maths", summary: "The full Class 12 syllabus, then board paper practice." },
  { name: "JEE Main", classLevel: "Class 12", feePaise: 60_000_00, teaches: "Physics, Chemistry, Maths", summary: "Problem practice and timed papers for JEE Main." },
  { name: "NEET", classLevel: "Class 12", feePaise: 60_000_00, teaches: "Physics, Chemistry, Biology", summary: "Theory, diagrams and timed papers for NEET." },
];
const TEACHERS = ["Vivek Apte", "Shalini Menon", "Rahul Tiwari", "Farida Ansari", "Nilesh Gaikwad", "Asha Pillai"];
const SUBJECTS = ["Physics", "Chemistry", "Maths", "Biology", "Science"];

/** [branch, course, name, seats, students, room, [weekday, start, subject, teacher][]] */
const BATCHES: [number, number, string, number, number, number, [number, string, number, number][]][] = [
  [0, 0, "Class 10 Evening", 30, 13, 1, [[1, "16:00", 2, 2], [2, "16:00", 0, 0], [3, "16:00", 1, 1], [4, "16:00", 2, 2], [5, "16:00", 0, 0]]],
  [0, 1, "Class 11 Morning", 12, 11, 0, [[1, "07:00", 0, 0], [1, "08:00", 1, 1], [3, "07:00", 1, 1], [3, "08:00", 2, 2], [5, "07:00", 2, 2], [5, "08:00", 0, 0]]],
  [0, 2, "Class 12 Evening", 15, 14, 0, [[1, "17:00", 0, 0], [1, "18:00", 1, 1], [3, "17:00", 2, 2], [3, "18:00", 0, 0], [5, "17:00", 1, 1], [5, "18:00", 2, 2]]],
  [0, 3, "JEE Evening", 20, 9, 0, [[2, "17:00", 0, 0], [2, "18:00", 2, 2], [4, "17:00", 1, 1], [4, "18:00", 0, 0], [6, "17:00", 2, 2], [6, "18:00", 1, 1]]],
  [0, 4, "NEET Morning", 20, 8, 1, [[1, "07:00", 1, 1], [1, "08:00", 0, 0], [3, "07:00", 3, 3], [3, "08:00", 1, 1], [5, "07:00", 0, 0], [5, "08:00", 3, 3]]],
  [1, 0, "Class 10 Weekend", 15, 6, 2, [[6, "10:00", 2, 4], [6, "11:00", 4, 5], [7, "10:00", 4, 5], [7, "11:00", 2, 4]]],
];

const TOPICS: Record<string, string[]> = {
  Physics: ["Laws of motion", "Current electricity", "Work and energy", "Light and lenses"],
  Chemistry: ["Chemical bonding", "Acids and bases", "Metals and non-metals", "Carbon compounds"],
  Maths: ["Quadratic equations", "Trigonometry", "Probability", "Coordinate geometry"],
  Biology: ["Cell structure", "Human physiology", "Genetics", "Plant kingdom"],
  Science: ["Life processes", "Magnetic effects of current", "Chemical reactions", "Heredity"],
};
const topicOf = (subject: string, i: number) => { const list = TOPICS[subject] ?? []; return list[i % list.length] ?? ""; };

/** [days ago, name, class, course, source, status, next call in days, note] */
const ENQUIRIES: [number, string, string, number | null, EnquirySource, EnquiryStatus, number | null, string][] = [
  [0, "Aryan Bhosale", "Class 10", 0, "website", "new", 0, ""],
  [0, "Mahi Tripathi", "Class 11", 1, "website", "new", 0, ""],
  [1, "Rehan Pathan", "Class 12", 3, "walk-in", "contacted", 0, "Wants the evening timing. Father will decide after Sunday."],
  [2, "Shruti Naik", "Class 10", 0, "phone", "contacted", -1, "Asked about the monthly test. Call again after 6 pm."],
  [3, "Parth Saxena", "Class 12", 4, "referral", "demo", 1, "Coming for a demo class with an older sister."],
  [4, "Anushka Das", "Class 11", 1, "social", "contacted", 2, "Compared fees with another class nearby."],
  [6, "Ishaan Kapoor", "Class 10", 0, "website", "demo", -2, "Liked the demo. Waiting for the second instalment date."],
  [8, "Tanvi Shinde", "Class 12", 2, "walk-in", "contacted", 3, "Needs a morning batch."],
  [10, "Rudra Mishra", "Class 11", 1, "referral", "lost", null, "Joined a class closer to home."],
  [12, "Sara Qureshi", "Class 10", 0, "website", "contacted", 5, "Will join after the half-yearly exam."],
  [16, "Aman Bhatt", "Class 12", 3, "phone", "lost", null, "Fee too high for them this year."],
  [20, "Vedika Pawar", "Class 10", 0, "social", "contacted", 6, "Mother asked for the fee in smaller parts."],
  [33, "Nakul Jadhav", "Class 12", 4, "website", "lost", null, "Number doesn't answer after five tries."],
  [38, "Ira Sengupta", "Class 11", 1, "referral", "contacted", 9, "Moving here in January."],
];

/** Fills an empty database with a made-up academy, so every screen can be tried before real records go in. */
export async function fillSample(db: Db, today: string) {
  const [someone] = await db.select({ id: users.id }).from(users).limit(1);
  if (someone) throw new UserError("This database already has people in it. The sample only goes into an empty one.");
  const passwordHash = await hashPassword(SAMPLE_PASSWORD);
  await db.transaction((tx) => fill(tx, today, passwordHash));
}

async function fill(db: Db, today: string, passwordHash: string) {
  // The names have dice of their own, so the same people are here whatever the day is.
  const [roll, naming] = [dice(2026), dice(7)];
  const pick = <T>(list: readonly T[], from = roll) => list[Math.floor(from() * list.length)];
  const startsOn = `${addMonths(today, -5).slice(0, 7)}-01`;
  const endsOn = addDays(addMonths(startsOn, 11), -1);

  await db.insert(settings).values({ id: 1 }).onConflictDoNothing();
  await db.update(settings).set({
    isSample: true, email: "office@ingenious-academy.example", officeHours: "Monday to Saturday, 9 am to 8 pm", upiId: "ingenious@example",
    feePolicy: "The course fee is paid in monthly instalments, due by the 5th. If a student leaves, the part of the fee that wasn't used is returned within 10 days.",
  });

  /* ---------- Places, people, courses ---------- */

  const places = await db.insert(branches).values([{ name: "Main Road branch", area: "Near the bus stand" }, { name: "Station Road branch", area: "Opposite the railway station" }]).returning();
  const hall = await db.insert(rooms).values([
    { branchId: places[0].id, name: "Room 1", seats: 30 }, { branchId: places[0].id, name: "Room 2", seats: 30 }, { branchId: places[1].id, name: "Hall", seats: 20 },
  ]).returning();

  let staffNumber = 0;
  const addStaff = async (role: Role, name: string, place: number | null): Promise<Actor> => {
    const phone = `90000000${String(++staffNumber).padStart(2, "0")}`;
    const [row] = await db.insert(users)
      .values({ role, name, loginId: phone, phone, passwordHash, mustChangePassword: false, branchId: place === null ? null : places[place].id }).returning();
    return { id: row.id, role, name, branchId: row.branchId };
  };
  const owner = await addStaff("owner", "Milind Sathe", null);
  const manager = await addStaff("manager", "Neha Bapat", 0);
  const counsellor = await addStaff("counsellor", "Swati Dixit", 0);
  const accountant = await addStaff("accountant", "Ganesh Lokhande", 0);
  await addStaff("manager", "Irfan Sayyed", 1);
  const teachers: Actor[] = [];
  for (const [i, name] of TEACHERS.entries()) teachers.push(await addStaff("teacher", name, i < 4 ? 0 : 1));
  await db.insert(teacherProfiles).values(teachers.map((person, i) => ({
    userId: person.id, teaches: ["Physics", "Chemistry", "Maths", "Biology", "Maths", "Science"][i], onWebsite: i < 4,
    qualification: ["MSc Physics, BEd", "MSc Chemistry", "MSc Maths, BEd", "MSc Zoology", "BSc Maths, BEd", "BSc, BEd"][i],
  })));

  const lessons = await db.insert(subjects).values(SUBJECTS.map((name) => ({ name }))).returning();
  const offers = await db.insert(courses).values(COURSES.map((course) => ({ ...course, months: 11, onWebsite: true }))).returning();

  const groups = await db.insert(batches).values(BATCHES.map(([place, course, name, seats]) => (
    { branchId: places[place].id, courseId: offers[course].id, name, seats, startsOn, endsOn }
  ))).returning();
  await db.insert(slots).values(BATCHES.flatMap(([, , , , , room, week], i) => week.map(([weekday, startTime, subject, teacher]) => ({
    batchId: groups[i].id, weekday, startTime, endTime: `${String(Number(startTime.slice(0, 2)) + 1).padStart(2, "0")}:00`,
    subjectId: lessons[subject].id, teacherId: teachers[teacher].id, roomId: hall[room].id, fromDate: startsOn,
  }))));

  /* ---------- Students and their fees ---------- */

  type Pupil = { id: number; name: string; group: number; planId: number; parent: Actor; joinedOn: string; care: number };
  const pupils: Pupil[] = [];
  const history: { planId: number; amountPaise: number; receivedOn: string; method: PaymentMethod; reference: string }[] = [];
  const reference = (method: PaymentMethod) => (method === "upi" ? String(400_000_000_000 + Math.floor(roll() * 99_999_999_999)) : method === "cheque" ? String(100_000 + Math.floor(roll() * 899_999)) : "");
  const usedNames = new Set<string>();
  let serial = 0;
  type Family = { actor: Actor; surname: string };
  let lastFamily = null as Family | null;

  for (const [g, group] of groups.entries()) {
    const course = offers[BATCHES[g][1]];
    for (let n = 0; n < BATCHES[g][4]; n++) {
      serial++;
      // The last ones of a batch joined lately; their dates are set so that a reminder is due today.
      const recent = n >= BATCHES[g][4] - 2 && g < 4;
      const joinedOn = recent ? addDays(today, -(3 + g * 2 + (n % 2))) : addDays(startsOn, Math.floor(roll() * 6));
      const sibling: Family | null = g === 1 && n < 2 ? lastFamily : null;
      const surname = sibling?.surname ?? pick(LAST, naming);
      let name: string;
      do name = `${pick(namesFor(surname).child, naming)} ${surname}`; while (usedNames.has(name));
      usedNames.add(name);

      let parent: Actor | undefined = sibling?.actor;
      if (!parent) {
        const phone = `91000${String(serial).padStart(5, "0")}`;
        const [row] = await db.insert(users).values({ role: "parent", name: `${pick(namesFor(surname).parent, naming)} ${surname}`, loginId: phone, phone, passwordHash, mustChangePassword: false }).returning();
        parent = { id: row.id, role: "parent", name: row.name, branchId: null };
      }
      lastFamily = { actor: parent, surname };

      const admissionNo = `IA-${joinedOn.slice(0, 4)}-${String(serial).padStart(4, "0")}`;
      const [login] = await db.insert(users).values({ role: "student", name, loginId: admissionNo, passwordHash, mustChangePassword: false }).returning();
      const [student] = await db.insert(students).values({
        admissionNo, userId: login.id, branchId: group.branchId, name, classLevel: course.classLevel, joinedOn,
        school: pick(["City High School", "Saraswati Vidyalaya", "St. Mary's School", "New English School"]),
        dateOfBirth: `${Number(today.slice(0, 4)) - (course.classLevel === "Class 10" ? 15 : course.classLevel === "Class 11" ? 16 : 17)}-0${1 + (serial % 9)}-1${serial % 9}`,
      }).returning();
      await db.insert(guardians).values({ studentId: student.id, userId: parent.id, relation: FATHERS.has(parent.name.split(" ")[0]) ? "Father" : "Mother" });
      await db.insert(consents).values([
        { studentId: student.id, kind: "data", givenBy: parent.name, givenOn: joinedOn, recordedBy: counsellor.id },
        // One family said no to WhatsApp, so its messages are never written.
        ...(serial % 17 ? [{ studentId: student.id, kind: "whatsapp" as const, givenBy: parent.name, givenOn: joinedOn, recordedBy: counsellor.id }] : []),
      ]);
      await db.insert(documents).values((["photo", "id", "marksheet"] as const).slice(0, 1 + (serial % 3)).map((kind) => ({ studentId: student.id, kind, receivedOn: joinedOn })));
      await db.insert(enrolments).values({ studentId: student.id, batchId: group.id, joinedOn });

      const discountPaise = sibling ? Math.round(course.feePaise / 10) : 0;
      const care = roll();
      // A few families pay the whole course when it starts.
      const parts = recent ? 6 : care < 0.08 ? 1 : 10;
      const firstDue = recent ? addDays(today, [3, 0, -3, -7][(g + n) % 4]) : `${startsOn.slice(0, 7)}-05`;
      const [plan] = await db.insert(feePlans).values({
        studentId: student.id, courseId: course.id, title: course.name, feePaise: course.feePaise, discountPaise,
        discountReason: sibling ? "Brother or sister also studies here" : "", startsOn: recent ? joinedOn : startsOn, endsOn,
      }).returning();
      const dues = splitEvenly(course.feePaise - discountPaise, parts).map((amountPaise, i) => ({ planId: plan.id, dueOn: addMonths(firstDue, i), amountPaise }));
      await db.insert(instalments).values(dues);
      const pupil = { id: student.id, name, group: g, planId: plan.id, parent, joinedOn, care };
      pupils.push(pupil);

      if (recent) continue;
      const past = dues.filter((due) => due.dueOn < today);
      for (const [i, due] of past.entries()) {
        const last = i === past.length - 1;
        // Most families are on time. A few still owe this month, or half of it.
        if (last && pupil.care > 0.88) continue;
        const method = pick(["upi", "upi", "upi", "cash", "cash", "bank", "cheque"] as const);
        // Now and then a family pays with the next month's instalment.
        const late = !last && roll() < 0.13 ? 25 : 0;
        const receivedOn = [addDays(due.dueOn, late + Math.floor(roll() * 8) - 2), today].sort()[0];
        history.push({ planId: plan.id, amountPaise: last && pupil.care > 0.8 ? Math.round(due.amountPaise / 2) : due.amountPaise, receivedOn, method, reference: reference(method) });
      }
    }
  }
  await db.insert(counters).values({ name: `admission:${today.slice(0, 4)}`, value: serial });

  /* ---------- Payments, oldest first, so the receipt numbers follow the dates ---------- */

  const years = new Map<string, number>();
  history.sort((a, b) => a.receivedOn.localeCompare(b.receivedOn));
  await db.insert(payments).values(history.map((row) => {
    const year = financialYear(row.receivedOn);
    const next = (years.get(year) ?? 0) + 1;
    years.set(year, next);
    return { ...row, receivedBy: accountant.id, financialYear: year, serial: next, receiptNo: `IA/${year}/${String(next).padStart(4, "0")}` };
  }));
  for (const [year, value] of years) await db.insert(counters).values({ name: `receipt:${year}`, value });

  // Today's payments go through the real rules, so their receipts wait as messages.
  const later = pupils.filter((pupil) => pupil.group < 5 && pupil.joinedOn > addDays(startsOn, 10));
  await recordPayment(db, accountant, { planId: later[0].planId, amountPaise: 4_000_00, method: "upi", reference: reference("upi"), receivedOn: today }, today);
  await recordPayment(db, accountant, { planId: later[2].planId, amountPaise: 6_000_00, method: "cash", reference: "", receivedOn: today }, today);
  for (const pupil of [later[1], later[4]]) {
    await claimPayment(db, pupil.parent, { planId: pupil.planId, amountPaise: 4_000_00, reference: reference("upi") }, today);
  }
  await writeTodaysReminders(db, today);

  /* ---------- Classes and attendance ---------- */

  const month = await classesBetween(db, { from: addDays(today, -42), to: addDays(today, -1) });
  const markFor = (pupil: Pupil): AttendanceMark => {
    const luck = roll();
    const misses = pupil.care > 0.9 ? 0.25 : 0.06;
    return luck < misses ? "absent" : luck < misses + 0.05 ? "late" : luck < misses + 0.07 ? "leave" : "present";
  };
  const present = (day: DayClass) => pupils.filter((pupil) => groups[pupil.group].id === day.batchId && pupil.joinedOn <= day.date);
  const older = month.filter((day) => day.date < addDays(today, -2));
  const isOff = (i: number) => i === 20 || i === 21;
  const rows = await db.insert(classes).values(older.map((day, i) => ({
    batchId: day.batchId, slotId: day.slotId, onDate: day.date, startTime: day.startTime, endTime: day.endTime, subjectId: day.subjectId,
    teacherId: day.teacherId, roomId: day.roomId, status: isOff(i) ? "cancelled" as const : "held" as const,
    topic: isOff(i) ? "" : topicOf(day.subjectName, i), cancelReason: isOff(i) ? "Public holiday" : "",
  }))).returning({ id: classes.id });
  await db.insert(attendance).values(older.flatMap((day, i) => (isOff(i) ? [] : present(day).map((pupil) => (
    { classId: rows[i].id, studentId: pupil.id, mark: markFor(pupil), markedBy: day.teacherId }
  )))));
  // The newest classes go through the real rules, which writes the messages about absences. The first one is left unmarked.
  const newest = month.filter((day) => day.date >= addDays(today, -2));
  for (const [i, day] of newest.slice(1).entries()) {
    const there = present(day);
    const absent = there[i % Math.max(there.length, 1)];
    await saveAttendance(db, owner, { ...day, topic: topicOf(day.subjectName, i), marks: Object.fromEntries(there.map((pupil) => [pupil.id, pupil === absent ? "absent" : "present"])) }, today);
  }

  /* ---------- Tests ---------- */

  for (const [g, group] of groups.entries()) {
    const taught = [...new Set(BATCHES[g][6].map(([, , subject]) => subject))];
    const plan: [string, number, number, "shown" | "typed" | "empty"][] = [
      ["Unit test 1", -62, taught[0], "shown"], ["Unit test 2", -34, taught[1], "shown"], ["Unit test 3", -9, taught[0], g % 2 ? "typed" : "shown"],
      ...(g < 2 ? [["Practice paper", -2, taught[1], "empty"] as [string, number, number, "empty"]] : []), ["Unit test 4", 6 + g, taught[1], "empty"],
    ];
    for (const [name, days, subject, state] of plan) {
      const heldOn = addDays(today, days);
      const [exam] = await db.insert(exams).values({
        batchId: group.id, subjectId: lessons[subject].id, name, heldOn, maxMarks: 50, publishedOn: state === "shown" ? addDays(heldOn, 3) : null, createdBy: manager.id,
      }).returning();
      const sat = state === "empty" ? [] : pupils.filter((pupil) => pupil.group === g && pupil.joinedOn <= heldOn);
      if (sat.length) {
        await db.insert(marks).values(sat.map((pupil) => ({
          examId: exam.id, studentId: pupil.id, score: roll() < 0.05 ? null : Math.min(50, Math.round((44 - pupil.care * 22 + roll() * 10) * 2) / 2),
        })));
      }
    }
  }

  /* ---------- Enquiries ---------- */

  for (const [i, [ago, studentName, classLevel, course, source, status, nextCall, note]] of ENQUIRIES.entries()) {
    const createdOn = addDays(today, -ago);
    const [row] = await db.insert(enquiries).values({
      branchId: places[i % 5 === 4 ? 1 : 0].id, studentName, parentName: `${pick(namesFor(studentName.split(" ")[1]).parent, naming)} ${studentName.split(" ")[1]}`, phone: `92000${String(i + 1).padStart(5, "0")}`, classLevel,
      courseId: course === null ? null : offers[course].id, source, status, assignedTo: status === "new" ? null : counsellor.id,
      referredBy: source === "referral" ? pupils[i].name : "", message: source === "website" ? "Please call after 5 pm." : "",
      nextCallOn: nextCall === null ? null : addDays(today, nextCall), demoOn: status === "demo" ? addDays(today, nextCall ?? 0) : null,
      lostReason: status === "lost" ? note : "", createdOn, createdAt: new Date(`${createdOn}T12:00:00+05:30`),
    }).returning({ id: enquiries.id });
    if (note) await db.insert(enquiryNotes).values({ enquiryId: row.id, authorId: counsellor.id, body: note, createdAt: new Date(`${createdOn}T17:30:00+05:30`) });
  }
  // This month's newcomers came from an enquiry too.
  for (const [i, pupil] of later.entries()) {
    await db.insert(enquiries).values({
      branchId: groups[pupil.group].branchId, studentName: pupil.name, parentName: pupil.parent.name, phone: `91000${String(pupils.indexOf(pupil) + 1).padStart(5, "0")}`,
      classLevel: offers[BATCHES[pupil.group][1]].classLevel, courseId: offers[BATCHES[pupil.group][1]].id, source: (["website", "referral", "walk-in"] as const)[i % 3], status: "joined",
      assignedTo: counsellor.id, studentId: pupil.id, createdOn: addDays(pupil.joinedOn, -4),
    });
  }

  /* ---------- Notices, questions, someone who left ---------- */

  await createNotice(db, owner, { title: "Office closed on Sunday", body: "The office is closed this Sunday. Classes on Saturday run as usual.", audience: "everyone", branchId: null, batchId: null }, addDays(today, -1));
  await createNotice(db, teachers[2], { title: "Bring your geometry box", body: "We start constructions this week. Please send a compass, a protractor and a ruler.", audience: "families", branchId: null, batchId: groups[0].id }, addDays(today, -3));
  await createNotice(db, owner, { title: "Marks by Saturday", body: "Please enter the marks of Unit test 3 before Saturday evening.", audience: "staff", branchId: null, batchId: null }, addDays(today, -4));

  await askQuestion(db, pupils[2].parent, { studentId: pupils[2].id, about: "fees", body: "Can we pay the January instalment on the 10th?" }, addDays(today, -1));
  await askQuestion(db, pupils[14].parent, { studentId: pupils[14].id, about: "classes", body: "Is there an extra class before the unit test?" }, today);
  await db.insert(questions).values({
    studentId: pupils[0].id, askedBy: pupils[0].parent.id, about: "marks", body: "Can we see the answer sheet of Unit test 2?", createdOn: addDays(today, -6),
    reply: "Yes. It is at the office, and you can see it any day after 4 pm.", repliedBy: manager.id, repliedOn: addDays(today, -5),
  });

  const leaver = pupils.findLast((pupil) => pupil.group === 3 && pupil.joinedOn < addDays(startsOn, 10) && pupil.care < 0.8)!;
  await db.update(feePlans).set({ openingPaidPaise: 30_000_00 }).where(eq(feePlans.id, leaver.planId));
  await markLeft(db, owner, { studentId: leaver.id, leftOn: addDays(today, -2), reason: "Family moved to another city" }, today);
}
