import { CalendarBlank, CalendarCheck, CurrencyInr, Exam, HouseSimple, Receipt } from "@phosphor-icons/react/ssr";
import type { CSSProperties, ReactNode } from "react";
import { addDays, formatDate, formatDayShort, formatMonth, formatTime, WEEKDAYS, weekdayOf } from "@/lib/dates";
import { MARK_NAMES, TOPIC_NAMES } from "@/lib/labels";
import { formatRupees } from "@/lib/money";
import { exampleAttendance, exampleFees, exampleTests, nextLessons } from "./picture-days";

/*
  What a parent sees in the system, drawn for the website: a phone, and three windows of the same page. Each is a picture,
  read out as one sentence. The child is made up, so it has no name; the batch, its hours, subjects and fee are real.
  The looks are in public/site-pictures.css.
*/

export type Shown = {
  /** A real batch, such as "Class 10 Evening", and its hours, "Mon to Fri, 4 to 5 pm". */
  batch: string; hours: string;
  /** What it teaches, such as ["Maths", "Physics", "Chemistry"]. One to six words. */
  subjects: string[];
  /** The course fee, for the fees window. */
  feePaise: number;
  /** "2026-12-26". The pictures always look current. */
  today: string;
};

type Look = "good" | "due" | "bad" | "calm";
const MARK_LOOKS = { present: "good", late: "due", absent: "bad" } as const;
const FEE_BADGES = { paid: ["good", "Paid"], next: ["due", "Due next"], later: ["calm", "Later"] } as const;

/** A course may not say yet what it teaches. */
const named = (subjects: string[]) => { const list = subjects.map((subject) => subject.trim()).filter(Boolean); return list.length ? list : ["Class"]; };

const Badge = ({ look, children }: { look: Look; children: ReactNode }) => <span className={`pp-badge pp-badge--${look}`}>{children}</span>;

/* ---------- The phone ---------- */

const TABS = [["Home", HouseSimple], ["Timetable", CalendarBlank], ["Attendance", CalendarCheck], ["Marks", Exam], ["Fees", CurrencyInr]] as const;

/** Fills its frame, which has to be positioned and has a height. The frame's font size sets the size of everything in it. */
export function ParentsPhone(shown: Shown) {
  const subjects = named(shown.subjects);
  const { next } = exampleFees(shown.today, shown.feePaise);
  const { month, percent } = exampleAttendance(shown.today, shown.hours, subjects);
  const { past: [last], coming } = exampleTests(shown.today, shown.hours, subjects);
  const { date, lessons } = nextLessons(shown.today, shown.hours, subjects);
  const isToday = date === shown.today;
  return (
    <div
      className="pp-phone" role="img"
      aria-label={`Example of the parents' page on a phone: your child in ${shown.batch}, ${formatRupees(next.amountPaise)} to pay by ${formatDate(next.dueOn)}, ${percent}% attendance, ${last.score} of ${last.outOf} in the last test, and the classes of the day.`}
    >
      <div className="pp-body" aria-hidden="true">
        <div className="pp-screen">
          <div className="pp-page">
            <div className="pp-who"><span className="pp-child">Your child</span><span className="pp-soft">{shown.batch}</span></div>
            <div className="pp-tile pp-tile--fees">
              <span className="pp-soft">Fees to pay</span><span className="pp-big">{formatRupees(next.amountPaise)}</span><span className="pp-soft">Due on {formatDate(next.dueOn)}</span>
            </div>
            <div className="pp-pair">
              <div className="pp-tile"><span className="pp-soft">Attendance</span><span className="pp-big">{percent}%</span><span className="pp-soft">{month === shown.today.slice(0, 7) ? "This month" : formatMonth(month).split(" ")[0]}</span></div>
              <div className="pp-tile"><span className="pp-soft">Last test</span><span className="pp-big">{last.score} of {last.outOf}</span><span className="pp-soft pp-cut">{last.subject}</span></div>
            </div>
            <div className="pp-card">
              <div className="pp-card__head">
                <span className="pp-strong">{isToday ? "Today" : WEEKDAYS[weekdayOf(date) - 1]}</span>
                <span className="pp-soft">{isToday ? formatDayShort(date) : formatDayShort(date).slice(5)}</span>
                <span className="pp-link">Timetable</span>
              </div>
              {lessons.map((lesson, i) => (
                <div key={i} className="pp-lesson">
                  {lesson.from && lesson.to && <span className="pp-lesson__time">{formatTime(lesson.from)}<span className="pp-soft">{formatTime(lesson.to)}</span></span>}
                  <span className="pp-cut">{lesson.subject}</span>
                </div>
              ))}
            </div>
            <div className="pp-card">
              <div className="pp-card__head"><span className="pp-strong">Next test</span></div>
              <div className="pp-card__in"><span className="pp-cut">{coming.name}, {coming.subject}</span><span className="pp-soft">{formatDate(coming.date)}, {coming.outOf} marks</span></div>
            </div>
            <span className="pp-soft pp-asks">Something to ask? <span className="pp-link">Write to the office</span></span>
          </div>
          <div className="pp-bar">
            {TABS.map(([name, Sign], i) => <span key={name} className={i === 0 ? "pp-tab pp-tab--on" : "pp-tab"}><Sign weight={i === 0 ? "fill" : "regular"} />{name}</span>)}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------- The three windows ---------- */

function Window({ says, title, batch, side, children }: { says: string; title: string; batch: string; side?: ReactNode; children: ReactNode }) {
  return (
    <div className="pp-window" role="img" aria-label={says}>
      <div className="pp-ground" aria-hidden="true">
        <div className="pp-sheet">
          <div className="pp-head">
            <span className="pp-head__title">{title}</span><span className="pp-head__whose">Your child, {batch}</span>{side && <span className="pp-head__side">{side}</span>}
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}

const Figures = ({ items }: { items: [string, ReactNode][] }) => (
  <div className="pp-figures">{items.map(([name, value]) => <div key={name} className="pp-figure"><span className="pp-soft">{name}</span><span className="pp-big">{value}</span></div>)}</div>
);

const Heads = ({ names }: { names: string[] }) => <div className="pp-row pp-row--head">{names.map((name) => <span key={name}>{name}</span>)}</div>;

export function AttendanceWindow({ batch, hours, subjects, today }: Shown) {
  const { month, came, absent, leave, percent, days } = exampleAttendance(today, hours, named(subjects));
  return (
    <Window
      title="Attendance" batch={batch} side={formatMonth(month)}
      says={`Example of the attendance page: ${percent}% in ${formatMonth(month)}, and each class day with the subject, what was taught and the mark.`}
    >
      <Figures items={[["Attendance", `${percent}%`], ["Came", came], ["Absent", absent], ["On leave", leave]]} />
      <div className="pp-rows pp-rows--days">
        <Heads names={["Day", "Class", "Taught", "Mark"]} />
        {days.map((day) => (
          <div key={day.date} className="pp-row">
            <span className="pp-row__first">{formatDayShort(day.date)}</span>
            <span className="pp-row__name pp-cut">{day.subject}</span>
            <span className="pp-row__more">{day.topic}</span>
            <Badge look={MARK_LOOKS[day.mark]}>{MARK_NAMES[day.mark]}</Badge>
          </div>
        ))}
      </div>
    </Window>
  );
}

export function MarksWindow({ batch, hours, subjects, today }: Shown) {
  const { past } = exampleTests(today, hours, named(subjects));
  const share = (marks: number, outOf: number) => `${(marks / outOf) * 100}%`;
  return (
    <Window
      title="Marks" batch={batch} side={<><i className="pp-tick" />Batch average</>}
      says={`Example of the marks page: each test with your child's marks beside the batch average, such as ${past[0].score} of ${past[0].outOf} and ${past[0].average}.`}
    >
      <div className="pp-tests">
        {past.map((test) => (
          <div key={test.name} className="pp-test">
            <span className="pp-test__name pp-cut">{test.name}, {test.subject}</span>
            <span className="pp-test__score"><b>{test.score}</b> of {test.outOf}</span>
            <span className="pp-meter" style={{ "--pp-score": share(test.score, test.outOf), "--pp-average": share(test.average, test.outOf) } as CSSProperties}><i className="pp-fill" /><i className="pp-tick" /></span>
            <span className="pp-soft">{formatDate(test.date)}</span>
            <span className="pp-soft pp-test__average">Batch average {test.average}</span>
          </div>
        ))}
      </div>
    </Window>
  );
}

export function FeesWindow({ batch, feePaise, today }: Shown) {
  const { lines, paidPaise, balancePaise, receipt } = exampleFees(today, feePaise);
  return (
    <Window
      title="Fees" batch={batch}
      says={`Example of the fees page: a course fee of ${formatRupees(feePaise)} with ${formatRupees(paidPaise)} paid and ${formatRupees(balancePaise)} left, the instalments with their dates, and the last receipt.`}
    >
      <Figures items={[["Course fee", formatRupees(feePaise)], ["Paid", formatRupees(paidPaise)], ["Balance", formatRupees(balancePaise)]]} />
      <div className="pp-rows pp-rows--fees">
        <Heads names={["Due", "For", "Amount", "Status"]} />
        {lines.map((line, i) => {
          const [look, word] = FEE_BADGES[line.standing];
          return (
            <div key={line.dueOn} className="pp-row">
              <span className="pp-row__first">{formatDate(line.dueOn)}</span>
              <span className="pp-row__more">Instalment {i + 1}</span>
              <span className="pp-row__sum">{formatRupees(line.amountPaise)}</span>
              <Badge look={look}>{word}</Badge>
            </div>
          );
        })}
      </div>
      <div className="pp-receipt">
        <Receipt /><span className="pp-strong">Receipt {receipt.number}</span><span className="pp-soft">{formatDate(receipt.date)}, by UPI</span><span className="pp-strong">{formatRupees(receipt.amountPaise)}</span>
      </div>
    </Window>
  );
}

/** The page where a family writes to the office: one question answered, one still waiting. */
export function AnswerWindow({ batch, today }: Pick<Shown, "batch" | "today">) {
  return (
    <Window
      title="Ask the office" batch={batch}
      says="Example of the page where you write to the office: one question answered in writing the next day, and a new one that is waiting."
    >
      <div className="pp-ask">
        <span className="pp-soft">{TOPIC_NAMES.classes}, {formatDate(addDays(today, -2))}</span>
        <span>We are travelling this week. Can my child sit with another batch once?</span>
        <span className="pp-answer">Yes, with the weekend batch. The teacher knows.<span className="pp-soft">The office, {formatDate(addDays(today, -1))}</span></span>
      </div>
      <div className="pp-ask">
        <span className="pp-soft">{TOPIC_NAMES.fees}, {formatDate(today)}</span><Badge look="due">Waiting</Badge>
        <span>Can we pay the next instalment a week later?</span>
      </div>
    </Window>
  );
}
