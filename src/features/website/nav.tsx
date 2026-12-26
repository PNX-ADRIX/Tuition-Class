import { formatRupees } from "@/lib/money";
import { BookLink } from "./book-link";
import { FeesWindow } from "./pictures";
import type { PublicSite } from "./public";
import { courseGroups, exampleOf } from "./words";

type Props = { site: PublicSite; today: string; /** The address of a part of the home page. */ to: (part: string) => string };

/** The sections a visitor can go to. A part with nothing in it isn't on the page, so it isn't here either. */
export function parts(site: PublicSite): { part: string; name: string; /** Left out of the menu on a small laptop, where it doesn't fit. */ extra?: boolean }[] {
  return [
    ...(site.courses.length ? [{ part: "courses", name: "Courses" }] : []),
    { part: "parents", name: "Parents" },
    ...(site.teachers.length ? [{ part: "teachers", name: "Teachers" }] : []),
    ...(site.results.length ? [{ part: "results", name: "Results", extra: true }] : []),
    { part: "questions", name: "Questions", extra: true },
    { part: "contact", name: "Contact" },
  ];
}

export function SiteNav({ site, today, to }: Props) {
  return (
    <header className="nav">
      <div className="wrap nav__bar">
        <a className="skip-link" href="#top">Skip to content</a>
        <a className="nav__logo" href={to("top")}>
          <span className="mark" data-mark="stack" aria-hidden="true" />{site.name}{site.isSample && <> <span className="demo-badge">Demo</span></>}
        </a>
        <nav className="nav__links" aria-label="Main">
          {parts(site).map(({ part, name, extra }) => (
            <div key={part} className={extra ? "nav__item nav__item--extra" : "nav__item"}>
              <a className="nav__link" href={to(part)}>{name}{part === "courses" && <> <Chevron /></>}</a>
              {part === "courses" && <CoursesMenu site={site} today={today} to={to} />}
            </div>
          ))}
        </nav>
        <div className="nav__actions">
          <a className="nav__link" href="/login">Sign in</a>
          <BookLink to={to("book")} />
        </div>
        <button className="nav__toggle" type="button" aria-expanded="false" aria-label="Menu">
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M2 5h14M2 13h14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
        </button>
      </div>
    </header>
  );
}

function CoursesMenu({ site, today, to }: Props) {
  return (
    <div className="nav__menu">
      <div className="wrap grid">
        {courseGroups(site.courses).map((group) => (
          <div key={group.label} className="menu-col span-3">
            <p className="t-label">{group.label}</p>
            {group.courses.map((course) => <a key={course.id} href={to(`course-${course.id}`)}>{course.name}<span>{formatRupees(course.feePaise)}</span></a>)}
          </div>
        ))}
        <a className="menu-card span-3 start-10" href={to("parents")}>
          <div className="panel"><FeesWindow {...exampleOf(site, today)} /></div>
          <span className="t-card">What parents see on the phone</span>
          <span className="t-small muted">Attendance, marks and fees</span>
        </a>
      </div>
    </div>
  );
}

const Chevron = () => (
  <svg className="chev" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
