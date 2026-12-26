import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import type { ReactNode } from "react";
import { Kit } from "@/features/website/kit";
import { readSite } from "@/features/website/load";
import { headline, lead } from "@/features/website/words";
import { figtree } from "@/ui/fonts";

export const dynamic = "force-dynamic";
export const viewport: Viewport = { themeColor: "#eef0f3" };

export async function generateMetadata(): Promise<Metadata> {
  const [site, asked] = await Promise.all([readSite(), headers()]);
  const title = `${site.name}: ${headline(site)}`;
  const description = lead(site);
  return {
    metadataBase: new URL(`${asked.get("x-forwarded-proto") ?? "http"}://${asked.get("x-forwarded-host") ?? asked.get("host")}`),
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
