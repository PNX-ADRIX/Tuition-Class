import { Fragment } from "react";
import { formatPhone, normalisePhone } from "@/lib/phone";
import { BookLink } from "./book-link";
import { Brick } from "./brick";
import { Lean } from "./lean";
import { nameTiles } from "./name-tiles";
import { parts } from "./nav";
import type { PublicBranch, PublicSite } from "./public";
import { NAME_LOOKS } from "./scene/looks";
import { officeRows, placeOf } from "./words";

type Props = { site: PublicSite; year: string; to: (part: string) => string; /** The small page being read. */ page?: string };

/** The invitation to book and the way to the academy, together on the last screen. */
export function SiteFooter({ site, year, to, page }: Props) {
  // A demo has no real number or address to give.
  const email = site.isSample ? "" : site.email;
  const phone = site.isSample ? "" : site.phone;
  const small = [{ href: "/fees", name: "Fees and refunds" }, { href: "/privacy", name: "Privacy" }];
  return (
    <footer className="footer closing footer--visit footer--dark ground-inverse grow" id="contact" aria-labelledby="close-h">
      <div className="wrap">
        <div className="closing__cta close--type">
          <div className="section-head">
            <h2 id="close-h">See one class before you decide</h2>
            <p>Pick a course and a branch, and the office calls you.</p>
          </div>
          <BookLink to={to("book")} large />
          <NameInTiles site={site} />
        </div>
        <div className="closing__links">
          <div className="grid">
            <div className="span-6 branches">
              {site.branches.map((branch) => <Branch key={branch.id} branch={branch} demo={site.isSample} />)}
            </div>
            <div className="span-6 start-7 stack-5">
              {site.officeHours && <div><h3>Office hours</h3><OfficeHours text={site.officeHours} /></div>}
              {(phone || email) && (
                <div>
                  <h3>Call or write</h3>
                  <p className="contact-lines">
                    {phone && <a className="link link--plain" href={`tel:${dial(phone)}`}>{spoken(phone)}</a>}
                    {email && <a className="link link--plain" href={`mailto:${email}`}>{email}</a>}
                  </p>
                </div>
              )}
            </div>
          </div>
          <div>
            <nav className="footer__nav" aria-label="More">
              {parts(site).filter(({ part }) => part !== "contact").map(({ part, name }) => <a key={part} href={to(part)}>{name}</a>)}
              <a href="/login">Sign in</a>
            </nav>
            <div className="footer__legal">
              <span>© {year} {site.name}{site.isSample && ". Demo: the people, courses, branches and fees here are made up."}</span>
              <span className="legal-links">{small.map(({ href, name }) => <a key={href} href={href} aria-current={page === href ? "page" : undefined}>{name}</a>)}</span>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}

/** The page ends as it began, with the name. */
function NameInTiles({ site }: { site: PublicSite }) {
  return (
    <>
      <ul className="closing__tiles" aria-hidden="true">
        {nameTiles(site).map(({ symbol, number, name }, i) => (
          <li key={symbol}>
            <Brick {...NAME_LOOKS[i % NAME_LOOKS.length]}>
              <span>{number}</span><span className="element__symbol">{symbol}</span><span className="element__name">{name}</span>
            </Brick>
          </li>
        ))}
      </ul>
      <Lean />
    </>
  );
}

function Branch({ branch, demo }: { branch: PublicBranch; demo: boolean }) {
  const place = placeOf(branch);
  // A map finds an area only together with its town.
  const map = branch.area && branch.city ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${branch.area}, ${branch.city}`)}` : "";
  return (
    <address>
      <span className="footer__address">{branch.name}</span>
      {place && <span>{place}</span>}
      {branch.phone && !demo && <a className="link link--plain" href={`tel:${dial(branch.phone)}`}>{spoken(branch.phone)}</a>}
      {map && !demo && <a className="link" href={map}>See the area</a>}
    </address>
  );
}

function OfficeHours({ text }: { text: string }) {
  const rows = officeRows(text);
  if (!rows) return <p className="contact-lines">{text}</p>;
  return (
    <dl className="hours" data-tz="Asia/Kolkata">
      {rows.map((row) => <Fragment key={row.days}><dt data-days={row.key}>{row.days}</dt><dd>{row.hours}</dd></Fragment>)}
    </dl>
  );
}

const spoken = (phone: string) => { const mobile = normalisePhone(phone); return mobile ? formatPhone(mobile) : phone; };
const dial = (phone: string) => { const mobile = normalisePhone(phone); return mobile ? `+91${mobile}` : phone.replace(/[^\d+]/g, ""); };
