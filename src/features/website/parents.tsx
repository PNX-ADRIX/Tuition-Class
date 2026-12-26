import type { ComponentType, ReactNode } from "react";
import { AnswerWindow, AttendanceWindow, FeesWindow, MarksWindow, ParentsPhone, type Shown } from "./pictures";
import { Tour } from "./tour";

type Step = { name: string; text: string; more?: ReactNode; Sheet: ComponentType<Shown> };

const STEPS: Step[] = [
  { name: "Attendance, class by class", text: "The teacher marks the register in class. You see present, late or absent, and what was taught that day.", Sheet: AttendanceWindow },
  { name: "Marks beside the batch average", text: "Each test shows your child's marks and the average of the batch. There is no rank list.", Sheet: MarksWindow },
  {
    name: "Fees, dates and receipts", text: "Every instalment with its date, what is paid and what is left. Each payment has a receipt you can print again.",
    more: <a className="link" href="/fees">How fees and refunds are counted</a>, Sheet: FeesWindow,
  },
  { name: "Answers in writing", text: "Write to the office from your child's page. The answer stays there for the next time you need it.", Sheet: AnswerWindow },
];

/** How thick the phone is, in layers. */
const EDGE = 7;

/**
  The pages a family gets, coming off a phone one after the other while the section holds still. Without movement, or without scripts,
  the same four steps stand in a grid, each with its page.
*/
export function Parents({ example, name }: { example: Shown; name: string }) {
  return (
    <section className="section grow ground-brand tour" id="parents" aria-labelledby="parents-h">
      <div className="wrap tour__pin">
        <div className="tour__words">
          <h2 id="parents-h">Your child&apos;s page on your phone</h2>
          <ol className="tour__steps">
            {STEPS.map(({ name, text, more, Sheet }, i) => (
              <li key={name} className="tour__step" data-on={i === 0 ? "" : undefined}>
                <div className="tour__text"><h3>{name}</h3><div className="tour__more"><p>{text}</p>{more}</div></div>
                <figure className="tour__sheet"><Sheet {...example} /></figure>
              </li>
            ))}
          </ol>
        </div>
        <div className="tour__stage">
          <div className="tour__phone">
            {Array.from({ length: EDGE }, (_, i) => <span key={i} className="tour__edge" style={{ transform: `translateZ(${-2.5 * (i + 1)}px)` }} />)}
            <span className="tour__back" style={{ transform: `translateZ(${-2.5 * (EDGE + 1)}px) rotateY(180deg)` }}><span className="mark" data-mark="stack" />{name}</span>
            <ParentsPhone {...example} />
          </div>
        </div>
      </div>
      <Tour />
    </section>
  );
}
