import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { DEMO_COPY } from "@/db/client";
import { todayInIndia } from "@/lib/dates";

// Runs on Vercel before each build (vercel.json). With a database connected, its tables are brought up to date.
// Without one, the release carries the made-up academy, so its address works from the first day.
if (process.env.DATABASE_URL) {
  await import("./migrate.mjs");
} else {
  const { demoCopy } = await import("./demo-copy");
  mkdirSync(path.dirname(DEMO_COPY), { recursive: true });
  writeFileSync(DEMO_COPY, await demoCopy(todayInIndia()));
  console.log("No DATABASE_URL, so this release shows the made-up academy. Nothing saved in it is kept.");
}
