import type { CSSProperties } from "react";
import { formatMonth } from "@/lib/dates";
import { Brick } from "./brick";
import { Lean } from "./lean";
import type { PublicSite } from "./public";
import { subjectColour } from "./scene/looks";
import { nameSymbol, subjectIn, tilesInRow } from "./teacher-tiles";
import type { Subject } from "./week-table";

const TEACHERS = "Teachers";
const RESULTS = "Results our students shared";
const AGREED = "Each student agreed after the result came out.";
/** For a teacher whose subject isn't in the week. */
const PLAIN = { paint: "#17181c", ink: "#ffffff" };

type Props = Pick<PublicSite, "about" | "teachers" | "results"> & { subjects: Subject[] };

/** What the owner writes about the place, its teachers and its results. A small academy has little of each, so they share one section. */
export function Academy({ about, teachers, results, subjects }: Props) {
  // The first part there is gives the section its heading and its address.
  const first = about.length ? "about" : teachers.length ? "teachers" : results.length ? "results" : null;
  if (!first) return null;
  // One to three teachers stand beside the words. More of them take the whole width under them.
  const beside = teachers.length > 0 && teachers.length < 4;
  const words = about.map((text) => <p key={text}>{text}</p>);
  const studied = teachers.some((teacher) => teacher.qualification);
  return (
    <section className="section grow" id={first} aria-labelledby="academy-h">
      <div className="wrap academy">
        <div className="academy__top" data-beside={beside ? "" : undefined}>
          <div className="section-head">
            <h2 id="academy-h">{{ about: "About the academy", teachers: TEACHERS, results: RESULTS }[first]}</h2>
            {first === "teachers" && <p>{studied ? "Who teaches what, and what they studied." : "Who teaches what."}</p>}
            {first === "results" && <p>{AGREED}</p>}
            {beside && words}
          </div>
          {!beside && words.length > 0 && <div className="academy__words t-lead">{words}</div>}
          {teachers.length > 0 && (
            <div className="academy__people" id={first === "teachers" ? undefined : "teachers"}>
              {first !== "teachers" && <h3>{TEACHERS}</h3>}
              <ul className="people" style={{ "--row": beside ? teachers.length : tilesInRow(teachers.length) } as CSSProperties}>
                {teachers.map((teacher) => {
                  const subject = subjectIn(teacher.teaches, subjects);
                  return (
                    <li key={teacher.name}>
                      <Brick {...(subject < 0 ? PLAIN : subjectColour(subject))}>
                        <span className="people__teaches">{teacher.teaches}</span>
                        <span className="element__symbol" aria-hidden="true">{nameSymbol(teacher.name)}</span>
                        <span className="element__name">{teacher.name}</span>
                      </Brick>
                      {(teacher.qualification || teacher.about) && <div className="people__more">{teacher.qualification && <p>{teacher.qualification}</p>}{teacher.about && <p className="t-small">{teacher.about}</p>}</div>}
                    </li>
                  );
                })}
              </ul>
              <Lean />
            </div>
          )}
        </div>
        {results.length > 0 && (
          <div id={first === "results" ? undefined : "results"}>
            {first !== "results" && <div className="scores__head"><h3>{RESULTS}</h3><p className="t-small">{AGREED}</p></div>}
            <ul className="scores">
              {results.map((result) => (
                <li key={`${result.studentName} ${result.exam}`}>
                  <div><p className="rows__name">{result.studentName}</p><p className="t-small">{result.exam}, {formatMonth(result.resultOn)}</p></div>
                  <p className="scores__score">{result.score}</p>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
