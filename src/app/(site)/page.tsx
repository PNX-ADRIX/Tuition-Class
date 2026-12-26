import type { CSSProperties } from "react";
import { getDb } from "@/db/client";
import { Arrow, BookLink } from "@/features/website/book-link";
import { BookingForm } from "@/features/website/booking-form";
import { Courses } from "@/features/website/courses";
import { Frame } from "@/features/website/frame";
import { readSite } from "@/features/website/load";
import { AnswerWindow, AttendanceWindow, FeesWindow, MarksWindow, ParentsPhone } from "@/features/website/pictures";
import { nextClasses, type NextClass, type PublicSite } from "@/features/website/public";
import { questions } from "@/features/website/questions";
import { dayName, exampleOf, headline, hours, lead, where } from "@/features/website/words";
import { formatMonth, timeInIndia, todayInIndia, WEEKDAYS, weekdayOf } from "@/lib/dates";
import { count } from "@/lib/labels";

/*
  Every part is one screen of the design kit's page, and a part with nothing in it isn't shown.
  The plan, the words and the reasons are in docs/website.md.
*/
export default async function HomePage() {
  const site = await readSite();
  const today = todayInIndia();
  const coming = await nextClasses(await getDb(), today, timeInIndia());
  const next = coming[0];
  const withSeats = coming.filter((one) => one.open > 0).slice(0, 3);
  const example = exampleOf(site, today);
  return (
    <Frame>
      <section className="hero hero--split" data-enter="" aria-labelledby="hero-h">
        <div className="wrap">
          <div className="hero-text grid hero__grid">
            <div className="hero__text span-5">
              {site.branches.length > 0 && <p className="hero__kicker"><span className="dot" aria-hidden="true" />{where(site.branches)}</p>}
              <h1 id="hero-h">{headline(site)}</h1>
              <p className="hero__lead">{lead(site)}</p>
              <div className="btn-row">
                <BookLink to="#book" />
                {site.courses.length > 0 && <a className="btn btn--secondary" href="#courses">See the courses<Arrow /></a>}
              </div>
            </div>
            <div className="hero__media span-6 start-7">
              <ParentsPhone {...example} />
              {next && (
                <div className="ly-float next-class">
                  <span className="ly-live">Next class</span>
                  <span className="ly-float__title">{next.subjectName}, {next.batchName}</span>
                  <span className="t-small muted">{dayName(next.date, today)}, {hours(next.from, next.to)}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {site.courses.length > 0 && (
        <section className="section grow" id="courses" aria-labelledby="courses-h">
          <div className="wrap">
            <div className="section-head">
              <h2 id="courses-h">Courses, batches and fees</h2>
              <p>Fees are for the whole course. Open seats are counted from today&apos;s batch lists.</p>
            </div>
            <Courses courses={site.courses} branches={site.branches.length} today={today} />
          </div>
        </section>
      )}

      <section className="section" id="parents" style={{ "--h": 2, "--hm": 2 } as CSSProperties} data-moment="pinned-chapters" aria-labelledby="parents-h">
        <div className="wrap mo-pc__grid">
          <div className="mo-pc__text">
            <h2 id="parents-h">What parents see: attendance, marks and fees</h2>
            <ol className="mo-pc__steps">
              <li className="mo-pc__step">
                <h3>Attendance, class by class</h3>
                <p>The teacher marks the register during the class. You see present, late or absent, and what was taught that day.</p>
                <figure className="mo-pc__visual"><AttendanceWindow {...example} /></figure>
              </li>
              <li className="mo-pc__step">
                <h3>Marks beside the batch average</h3>
                <p>Each test shows your child&apos;s marks and the average of the batch. Nobody sees another child&apos;s marks, and there is no rank list.</p>
                <figure className="mo-pc__visual"><MarksWindow {...example} /></figure>
              </li>
              <li className="mo-pc__step">
                <h3>Fees, dates and receipts</h3>
                <p>Every instalment with its date, what is paid and what is left. Each payment has a numbered receipt you can print again.</p>
                <a className="link" href="/fees">How fees and refunds are counted</a>
                <figure className="mo-pc__visual"><FeesWindow {...example} /></figure>
              </li>
            </ol>
          </div>
          <div className="mo-pc__visuals frame" />
        </div>
      </section>

      <section className="section statement" id="office" data-moment="word-highlight" aria-label="Write to the office">
        <div className="wrap">
          <p className="t-label">Write to the office</p>
          <p className="mo-wh__text">You should not have to ring twice to get an answer. Write your question on your child&apos;s page. The office answers <strong>in writing</strong>, and the answer <strong>stays there</strong> for the next time you need it.</p>
        </div>
      </section>

      {site.about.length > 0 && (
        <section className="section grow" id="about" aria-labelledby="about-h">
          <div className="wrap grid">
            <div className="section-head span-5"><h2 id="about-h">About the academy</h2></div>
            <div className="span-6 start-7 stack-5">{site.about.map((text) => <p key={text} className="t-lead">{text}</p>)}</div>
          </div>
        </section>
      )}
      {site.teachers.length > 0 && <Teachers teachers={site.teachers} />}
      {site.results.length > 0 && <Results results={site.results} />}

      <section className="section grow book" id="book" aria-labelledby="book-h">
        <div className="wrap grid">
          <div className="span-5 book__left">
            <div className="section-head">
              <h2 id="book-h">Book a demo class</h2>
              <p>Your child sits in with the batch before you decide anything.</p>
            </div>
            <ol className="steps">
              {["You send the form.", "The office calls you to fix a day.", "Your child comes to that class."].map((step, i) => (
                <li key={step}><span className="step-num" aria-hidden="true">{i + 1}</span>{step}</li>
              ))}
            </ol>
            {withSeats.length > 0 && <Coming classes={withSeats} />}
          </div>
          <div className="span-6 start-7">
            <BookingForm
              classes={[...new Set(site.courses.map((course) => course.classLevel))].sort((a, b) => a.localeCompare(b, "en", { numeric: true }))}
              courses={site.courses.map(({ id, name }) => ({ id, name }))}
              branches={site.branches.map(({ id, name }) => ({ id, name }))}
            />
          </div>
        </div>
      </section>

      <section className="section grow" id="questions" aria-labelledby="questions-h">
        <div className="wrap grid">
          <div className="span-5">
            <div className="section-head"><h2 id="questions-h">Questions parents ask</h2><p>Ask the office anything else when they call.</p></div>
            <div className="answer-picture"><AnswerWindow {...example} /></div>
          </div>
          <div className="faq span-6 start-7">
            {questions(site).map(({ question, answer }) => <div key={question} className="faq__item"><h3>{question}</h3><p>{answer}</p></div>)}
          </div>
        </div>
      </section>
    </Frame>
  );
}

/** Straight from the timetable: when a child could sit in. */
function Coming({ classes }: { classes: NextClass[] }) {
  return (
    <div className="coming">
      <h3>Next classes with a free seat</h3>
      <ul>
        {classes.map((one) => (
          <li key={`${one.batchName} ${one.branchName}`}>
            <span className="coming__day"><b>{Number(one.date.slice(8))}</b>{WEEKDAYS[weekdayOf(one.date) - 1].slice(0, 3)}</span>
            <span><b>{one.batchName}</b><span>{one.subjectName}, {hours(one.from, one.to)}. {count(one.open, "seat")} open.</span></span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Teachers({ teachers }: Pick<PublicSite, "teachers">) {
  return (
    <section className="section grow" id="teachers" aria-labelledby="teachers-h">
      <div className="wrap">
        <div className="section-head"><h2 id="teachers-h">Teachers</h2><p>Who teaches what, and what they studied.</p></div>
        <ul className="rows people">
          {teachers.map((teacher) => (
            <li key={teacher.name}>
              <div><h3>{teacher.name}</h3><p>{teacher.teaches}</p></div>
              <div><p>{teacher.qualification}</p>{teacher.about && <p className="t-small">{teacher.about}</p>}</div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Results({ results }: Pick<PublicSite, "results">) {
  return (
    <section className="section grow" id="results" aria-labelledby="results-h">
      <div className="wrap">
        <div className="section-head"><h2 id="results-h">Results our students shared</h2><p>Each student agreed after the result came out.</p></div>
        <ul className="rows results">
          {results.map((result) => (
            <li key={`${result.studentName} ${result.exam}`}>
              <span className="rows__name">{result.studentName}</span>
              <span className="rows__value">{result.score}</span>
              <p className="t-small">{result.exam}, {formatMonth(result.resultOn)}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
