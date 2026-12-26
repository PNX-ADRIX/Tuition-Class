import { getDb } from "@/db/client";
import { todayInIndia } from "@/lib/dates";
import { fillSample } from "./sample-data";

// Loads the made-up academy into an empty database: npm run db:sample
fillSample(await getDb(), todayInIndia())
  .then(() => { console.log("The sample academy is ready. Start it with: npm run dev"); process.exit(0); })
  .catch((error: Error & { cause?: { code?: string } }) => {
    // 42P01 is a missing table. Only on a server, because the local database makes its own.
    console.error(error.cause?.code === "42P01" ? "Run npm run db:migrate first." : error.message);
    process.exit(1);
  });
