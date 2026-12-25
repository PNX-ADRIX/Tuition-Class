import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { figtree } from "@/ui/fonts";
import { Toasts } from "@/ui/toast";
import "./app.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: { default: "Ingenious Academy", template: "%s · Ingenious Academy" },
  robots: { index: false, follow: false },
  // Families and staff can add the system to their phone's home screen.
  manifest: "/app.webmanifest",
  appleWebApp: { capable: true, title: "Ingenious", statusBarStyle: "default" },
};
export const viewport: Viewport = { themeColor: "#eef0f3" };

export default function SystemLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-IN" className={figtree.variable}>
      <body className="font-sans">
        <a href="#main" className="fixed top-2 left-2 z-50 -translate-y-20 rounded-control bg-ink px-4 py-3 font-semibold text-white focus:translate-y-0">Skip to the page</a>
        {children}
        <Toasts />
      </body>
    </html>
  );
}
