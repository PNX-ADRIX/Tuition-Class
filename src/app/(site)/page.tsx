import type { CSSProperties } from "react";
import { Academy } from "@/features/website/academy";
import { Arrow, BookLink } from "@/features/website/book-link";
import { BookingForm } from "@/features/website/booking-form";
import { Courses, painted, WeekTable } from "@/features/website/courses";
import { Elements } from "@/features/website/elements";
import { Frame } from "@/features/website/frame";
import { readSite, siteDb } from "@/features/website/load";
import { nameTiles } from "@/features/website/name-tiles";
import { Parents } from "@/features/website/parents";
import { nextClasses, type NextClass } from "@/features/website/public";
import { questions } from "@/features/website/questions";
import { Stage } from "@/features/website/stage";
import { weekOf, type Subject } from "@/features/website/week-table";
import { exampleOf, headline, hours, lead, where } from "@/features/website/words";
import { timeInIndia, todayInIndia, WEEKDAYS, weekdayOf } from "@/lib/dates";
import { count } from "@/lib/labels";

/*
  Every part is one screen of the design kit's page, and a part with nothing in it isn't shown.
  The plan, the words and the reasons are in docs/website.md.
*/
export default async function HomePage() {
  const site = await readSite();
  const today = todayInIndia();
  const coming = await nextClasses(await siteDb(), today, timeInIndia());
  const week = weekOf(site.courses);
  const tiles = nameTiles(site);
  const withSeats = coming.filter((one) => one.open > 0).slice(0, 3);
  const example = exampleOf(site, today);
  return (
    <Frame>
      <Stage tiles={tiles} week={week} />
      <section className="hero hero--tiles" data-enter="" aria-labelledby="hero-h">
        <div className="wrap">
          <div className="hero-text hero__in">
            <div className="hero__head">
              <div>
                {site.branches.length > 0 && <p className="hero__kicker"><span className="dot" aria-hidden="true" />{where(site.branches)}</p>}
                <h1 id="hero-h">{headline(site)}</h1>
              </div>
              <div className="hero__say">
                <p className="hero__lead">{lead(site)}</p>
                <div className="btn-row">
                  <BookLink to="#book" />
                  {site.courses.length > 0 && <a className="btn btn--secondary" href="#courses">See the courses<Arrow /></a>}
                </div>
              </div>
            </div>
            <Elements tiles={tiles} />
          </div>
        </div>
      </section>

      {site.courses.length > 0 && (
        <section className="section grow" id="courses" style={{ "--hm": 2 } as CSSProperties} aria-labelledby="courses-h">
          <div className="wrap week">
            <div className="section-head">
              <h2 id="courses-h">Courses and fees</h2>
              <p>Open a course to see its classes in the academy&apos;s week.</p>
            </div>
            {week.slots.length > 0 && <WeekTable week={week} open={site.courses[0].id} />}
            <Courses courses={site.courses} week={week} branches={site.branches.length} today={today} />
          </div>
        </section>
      )}

      <Parents example={example} name={site.name} />

      <Academy about={site.about} teachers={site.teachers} results={site.results} subjects={week.subjects} />

      <section className="section grow book" id="book" style={{ "--hm": 2 } as CSSProperties} aria-labelledby="book-h">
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
            {withSeats.length > 0 && <Coming classes={withSeats} subjects={week.subjects} />}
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

      <section className="section grow" id="questions" style={{ "--hm": 2 } as CSSProperties} aria-labelledby="questions-h">
        <div className="wrap asks">
          <div className="section-head"><h2 id="questions-h">Questions parents ask</h2><p>Ask the office anything else when they call.</p></div>
          {questions(site).map(({ question, answer }) => <div key={question} className="asks__one"><h3>{question}</h3><p>{answer}</p></div>)}
        </div>
      </section>
    </Frame>
  );
}

/** Straight from the timetable: when a child could sit in. The day has the colour of the class's subject. */
function Coming({ classes, subjects }: { classes: NextClass[]; subjects: Subject[] }) {
  return (
    <div className="coming">
      <h3>Next classes with a free seat</h3>
      <ul>
        {classes.map((one) => (
          <li key={`${one.batchName} ${one.branchName}`}>
            <span className="coming__day" style={painted(subjects.findIndex((subject) => subject.name === one.subjectName))}><b>{Number(one.date.slice(8))}</b>{WEEKDAYS[weekdayOf(one.date) - 1].slice(0, 3)}</span>
            <span><b>{one.batchName}</b><span>{one.subjectName}, {hours(one.from, one.to)}. {count(one.open, "seat")} open.</span></span>
          </li>
        ))}
      </ul>
    </div>
  );
}
