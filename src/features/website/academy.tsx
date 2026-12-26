import { formatMonth } from "@/lib/dates";
import type { PublicSite } from "./public";

const TEACHERS = "Teachers";
const RESULTS = "Results our students shared";
const AGREED = "Each student agreed after the result came out.";

/** What the owner writes about the place, its teachers and its results. A small academy has little of each, so they share one section. */
export function Academy({ about, teachers, results }: Pick<PublicSite, "about" | "teachers" | "results">) {
  // The first part there is gives the section its heading and its address.
  const first = about.length ? "about" : teachers.length ? "teachers" : results.length ? "results" : null;
  if (!first) return null;
  const words = about.map((text) => <p key={text}>{text}</p>);
  return (
    <section className="section grow" id={first} aria-labelledby="academy-h">
      <div className="wrap academy">
        <div className="grid">
          <div className="section-head span-5">
            <h2 id="academy-h">{{ about: "About the academy", teachers: TEACHERS, results: RESULTS }[first]}</h2>
            {first === "teachers" && <p>Who teaches what, and what they studied.</p>}
            {first === "results" && <p>{AGREED}</p>}
            {teachers.length > 0 && words}
          </div>
          {teachers.length > 0 ? (
            <div className="span-6 start-7" id={first === "teachers" ? undefined : "teachers"}>
              {first !== "teachers" && <h3>{TEACHERS}</h3>}
              <ul className="rows people">
                {teachers.map((teacher) => (
                  <li key={teacher.name}>
                    <div><p className="rows__name">{teacher.name}</p><p>{teacher.teaches}</p></div>
                    <div><p>{teacher.qualification}</p>{teacher.about && <p className="t-small">{teacher.about}</p>}</div>
                  </li>
                ))}
              </ul>
            </div>
          ) : words.length > 0 && <div className="span-6 start-7 stack-5 t-lead">{words}</div>}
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
