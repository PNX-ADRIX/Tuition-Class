import type { ReactNode } from "react";
import { whatsappLink } from "@/features/messages/texts";
import { todayInIndia } from "@/lib/dates";
import { BookLink } from "./book-link";
import { SiteFooter } from "./footer";
import { readSite } from "./load";
import { SiteNav } from "./nav";

/** The menu, the last screen and the phone's bar round every page of the website. `page` is the address of a small page. */
export async function Frame({ children, page }: { children: ReactNode; page?: string }) {
  const site = await readSite();
  const today = todayInIndia();
  const to = (part: string) => (page ? `/${part === "top" ? "" : `#${part}`}` : `#${part}`);
  return (
    <>
      <SiteNav site={site} today={today} to={to} />
      <main id="top">{children}</main>
      <SiteFooter site={site} year={today.slice(0, 4)} to={to} page={page} />
      <nav className="actionbar" aria-label="Quick actions">
        <BookLink to={to("book")} />
        {site.whatsapp && !site.isSample && <a className="btn btn--secondary" href={whatsappLink(site.whatsapp, "Hello, I have a question about your classes.")}>WhatsApp</a>}
      </nav>
    </>
  );
}
