import type { Metadata } from "next";
import { refundOnLeaving } from "@/features/fees/ledger";
import { Frame } from "@/features/website/frame";
import { readSite } from "@/features/website/load";
import { Part, Reading } from "@/features/website/reading";
import { formatRupees } from "@/lib/money";

export const metadata: Metadata = { title: "Fees and refunds" };

// Worked out by the rule the office's own screen uses, so the two can't say different things.
const course = { feePaise: 24_000_00, startsOn: "2026-04-01", endsOn: "2027-01-25", days: 300 };
const paidPaise = 12_000_00;
const left = refundOnLeaving({ ...course, leftOn: "2026-07-10", chargesPaise: 0, paidPaise });

export default async function FeesPage() {
  const site = await readSite();
  return (
    <Frame page="/fees">
      <Reading title="Fees and refunds" intro="What each course costs, how you pay, and what comes back if your child leaves early.">
        {site.courses.length > 0 && (
          <Part title="Course fees">
            <ul className="rows">
              {site.courses.map((one) => (
                <li key={one.id}>
                  <span className="rows__name">{one.name}</span><span className="rows__value">{formatRupees(one.feePaise)}</span>
                  <p className="t-small">{one.classLevel}, {one.months} months</p>
                </li>
              ))}
            </ul>
            <p className="after-rows">The fee is for the whole course, with tax included.</p>
          </Part>
        )}
        <Part title="How to pay">
          <p>At the office, by cash, UPI, card, cheque or bank transfer.{site.paysByUpi && " Or by UPI from your child's page: send us the reference number, and the receipt appears once the office has seen the money."}</p>
          <p>The office agrees the instalments with you at admission. Every payment has a numbered receipt that stays on your child&apos;s page. Charges for books, exams or late payment are listed there too.</p>
        </Part>
        <Part title="If your child leaves">
          <p>You pay for the days from your child&apos;s first day until the day they leave, and for charges already on the account. What you paid beyond that comes back within {site.refundWithinDays} days.</p>
          <p>
            For example, a course costs {formatRupees(course.feePaise)} and runs for {course.days} days. A child who leaves after 100 days has used {formatRupees(left.usedFeePaise)}. If
            you had paid {formatRupees(paidPaise)} by then, {formatRupees(left.refundPaise)} comes back.
          </p>
        </Part>
        {site.feePolicy.length > 0 && <Part title="The academy's fee policy">{site.feePolicy.map((text) => <p key={text} className="as-written">{text}</p>)}</Part>}
      </Reading>
    </Frame>
  );
}
