import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import type { Db } from "@/db/client";
import * as schema from "@/db/schema";

let open: PGlite[] = [];

/** A fresh, empty database in memory, from the copy that global-setup.ts migrated. */
export async function testDb(): Promise<Db> {
  const copy = new Blob([readFileSync(process.env.TEST_DB_COPY!)]);
  const client = await PGlite.create({ loadDataDir: copy, relaxedDurability: true });
  open.push(client);
  return drizzle(client, { schema, casing: "snake_case" });
}

/** Called after every test file, so finished databases don't fill the memory. */
export async function closeTestDbs() {
  await Promise.all(open.map((client) => client.close()));
  open = [];
}
