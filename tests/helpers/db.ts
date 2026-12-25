import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import type { Db } from "@/db/client";
import * as schema from "@/db/schema";

/** A fresh, empty database in memory, from the copy that global-setup.ts migrated. */
export async function testDb(): Promise<Db> {
  const copy = new Blob([readFileSync(process.env.TEST_DB_COPY!)]);
  return drizzle(await PGlite.create({ loadDataDir: copy }), { schema, casing: "snake_case" });
}
