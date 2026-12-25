import { getDb } from "@/db/client";
import { todayInIndia } from "@/lib/dates";
import { fillSample } from "./sample-data";

// Loads the made-up academy into an empty database: npm run db:sample
fillSample(await getDb(), todayInIndia())
  .then(() => { console.log("The sample academy is ready. Start it with: npm run dev"); process.exit(0); })
  .catch((error: Error) => { console.error(error.message); process.exit(1); });
