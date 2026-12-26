import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Kit } from "@/features/website/kit";
import { readSite } from "@/features/website/load";
import { headline, lead } from "@/features/website/words";
import { figtree } from "@/ui/fonts";

/** Saving anything in the office makes the website new at once. This is for what changes by itself, such as the next class. */
export const revalidate = 300;
export const viewport: Viewport = { themeColor: "#eef0f3" };

const onVercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const ADDRESS = process.env.SITE_URL ?? (onVercel ? `https://${onVercel}` : "http://localhost:3000");

export async function generateMetadata(): Promise<Metadata> {
  const site = await readSite();
  const title = `${site.name}: ${headline(site)}`;
  const description = lead(site);
  return {
    metadataBase: new URL(ADDRESS),
    title: { default: title, template: `%s · ${site.name}` },
    description,
    openGraph: { type: "website", siteName: site.name, title, description, locale: "en_IN" },
    // Search engines have to leave the made-up academy alone.
    robots: site.isSample ? { index: false, follow: false } : undefined,
    other: { "site-kind": "other", "page-type": "service" },
  };
}

const STYLES = [
  ...["system.css", "ui/cards.css", "motion/motion.css", "layout/layout.css", "moments/pinned-chapters/moment.css", "moments/word-highlight/moment.css"].map((file) => `/assets/${file}`),
  "/site.css", "/site-pictures.css",
];
const LATER = ["moments/moments.js", "moments/lib.js", "moments/pinned-chapters/moment.js", "moments/word-highlight/moment.js"];
// These classes hold the first words for the entrance. Both let go by themselves, so a script that never comes hides nothing.
const BEFORE_PAINT = `{const c=document.documentElement.classList;c.add("m-enter","mo-js");setTimeout(()=>c.add("m-enter-done"),700);setTimeout(()=>c.add("mo-safe"),2500)}`;

/** The design kit in public/assets is used as it came. Our own layer comes after it, from public too: Next.js would put an imported file first. */
export default function WebsiteLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-IN" data-type="service" data-radius="soft" data-buttons="arrow" data-motion="" className={figtree.variable} suppressHydrationWarning>
      <head>
        {STYLES.map((file) => <link key={file} rel="stylesheet" href={file} />)}
        <script dangerouslySetInnerHTML={{ __html: BEFORE_PAINT }} />
        {LATER.map((file) => <link key={file} rel="modulepreload" href={`/assets/${file}`} />)}
      </head>
      <body>
        {children}
        <Kit />
      </body>
    </html>
  );
}
