import { ImageResponse } from "next/og";
import { readSite } from "@/features/website/load";
import { headline, where } from "@/features/website/words";

export const dynamic = "force-dynamic";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "The academy's name and what it teaches";

/** The picture WhatsApp shows when somebody sends the website's link. */
export default async function ShareImage() {
  const site = await readSite();
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: "#eef0f3", color: "#0b0c0e" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 24, fontSize: 44 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
          {[24, 42, 60].map((width) => <div key={width} style={{ width, height: 16, borderRadius: 8, background: "#1f2de6" }} />)}
        </div>
        {site.name}
      </div>
      <div style={{ display: "flex", fontSize: 92, lineHeight: 1.05, letterSpacing: "-0.03em", maxWidth: 980, textWrap: "balance" }}>{headline(site)}</div>
      <div style={{ display: "flex", fontSize: 32, color: "#5d6470" }}>{where(site.branches)}</div>
    </div>,
    size,
  );
}
