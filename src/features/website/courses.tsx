import type { CSSProperties } from "react";
import { WEEKDAYS } from "@/lib/dates";
import { formatRupees } from "@/lib/money";
import type { PublicCourse } from "./public";
import { subjectColour } from "./scene/looks";
import type { Week, WeekSlot } from "./week-table";
import { batchNote, batchTime, hourName, hours } from "./words";

/** The colour of a subject, by its place in the week. */
export const painted = (subject: number) => { const { paint, ink } = subjectColour(subject); return { "--paint": paint, "--on": ink } as CSSProperties; };

/** The courses with their fees. One is open at a time, and its classes stand up in the week beside the list. */
export function Courses({ courses, week, branches, today }: { courses: PublicCourse[]; week: Week; branches: number; today: string }) {
  return (
    <div className="courses">
      {courses.map((course, i) => {
        const taught = week.subjects.map((subject, colour) => ({ ...subject, colour })).filter(({ name }) => week.slots.some((slot) => slot.courseId === course.id && slot.subject === name));
        return (
          <details key={course.id} id={`course-${course.id}`} name="course" data-course={course.id} open={i === 0}>
            <summary>
              <h3>{course.name}</h3>
              <span className="courses__fee">{formatRupees(course.feePaise)}</span>
              <svg className="chev" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </summary>
            <div className="courses__more">
              {course.summary && <p>{course.summary}</p>}
              {taught.length > 0
                ? <ul className="subjects">{taught.map((subject) => <li key={subject.name}><span className="symbol" style={painted(subject.colour)} aria-hidden="true">{subject.symbol}</span>{subject.name}</li>)}</ul>
                : course.teaches && <p>{course.teaches}</p>}
              {course.batches.map((batch) => (
                <p key={batch.id} className="courses__batch"><b>{batchTime(batch.times)}</b><span>{batchNote(batch, { today, branches })}</span></p>
              ))}
              {course.batches.length === 0 && <p>The next batch has no date yet.</p>}
              <p className="courses__months">The fee covers all {course.months} months.</p>
            </div>
          </details>
        );
      })}
    </div>
  );
}

/** The week as a plain table: what the 3D draws, and what is read out. The classes of `open` stand out in it. */
export function WeekTable({ week, open }: { week: Week; open: number }) {
  const subjectOf = (slot: WeekSlot) => week.subjects.findIndex((subject) => subject.name === slot.subject);
  return (
    <table className="week__table">
      <caption className="sr-only">The classes of a week, by day and by the hour they start</caption>
      <thead><tr><td />{WEEKDAYS.map((day) => <th key={day} scope="col"><abbr title={day}>{day.slice(0, 3)}</abbr></th>)}</tr></thead>
      <tbody>
        {week.hours.map((hour) => (
          <tr key={hour}>
            <th scope="row">{hourName(hour)}</th>
            {WEEKDAYS.map((day, i) => (
              <td key={day}>
                {week.slots.filter((slot) => slot.hour === hour && slot.weekday === i + 1).map((slot) => (
                  <span key={`${slot.batchName} ${slot.from}`} className="lesson" data-course={slot.courseId} data-other={slot.courseId === open ? undefined : ""} style={painted(subjectOf(slot))}>
                    <span aria-hidden="true">{week.subjects[subjectOf(slot)].symbol}</span>
                    <span className="sr-only">{slot.subject}, {hours(slot.from, slot.to)}, {slot.batchName}.</span>
                  </span>
                ))}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
