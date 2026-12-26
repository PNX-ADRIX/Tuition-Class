import { WEEKDAYS } from "@/lib/dates";
import { formatRupees } from "@/lib/money";
import type { PublicBatch, PublicCourse } from "./public";
import { batchNote, batchTime } from "./words";

/** Each course with its batches and its fee. The menu links to every row. */
export function Courses({ courses, branches, today }: { courses: PublicCourse[]; branches: number; today: string }) {
  return (
    <ul className="rows courses">
      {courses.map((course) => (
        <li key={course.id} id={`course-${course.id}`}>
          <div className="courses__what">
            <h3>{course.name}</h3>
            {course.summary && <p>{course.summary}</p>}
            {course.teaches && <p>{course.teaches}</p>}
          </div>
          <div className="courses__batches">
            {course.batches.length === 0 && <p>The next batch has no date yet.</p>}
            {course.batches.map((batch) => (
              <div key={batch.id} className="batch">
                <Week batch={batch} />
                <span className="batch__time">{batchTime(batch.times)}</span>
                <span className="batch__note">{batchNote(batch, { today, branches })}</span>
              </div>
            ))}
          </div>
          <p className="courses__fee"><span>{formatRupees(course.feePaise)}</span><span>{course.months} months</span></p>
        </li>
      ))}
    </ul>
  );
}

/** Monday to Sunday, with the days this batch meets filled in. */
function Week({ batch }: { batch: PublicBatch }) {
  if (!batch.weekdays.length) return null;
  return (
    <span className="week" role="img" aria-label={batch.times.map((time) => time.days).join(", ")}>
      {WEEKDAYS.map((name, i) => <i key={name} className={batch.weekdays.includes(i + 1) ? "on" : undefined}>{name[0]}</i>)}
    </span>
  );
}
