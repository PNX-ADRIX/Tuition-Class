import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

// Brings a Postgres server up to date before a release: DATABASE_URL=... npm run db:migrate
// The local database in .data/ does this by itself when it opens.
// Neon gives a second address that skips its shared connections, and changing tables needs that one.
const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
if (!url) {
  console.error("Set DATABASE_URL to the Postgres database first. See README.md, Going live.");
  process.exit(1);
}
const client = postgres(url, { max: 1, onnotice: () => {} });
try {
  await migrate(drizzle(client), { migrationsFolder: "drizzle" });
  console.log("The database is up to date.");
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await client.end();
}
