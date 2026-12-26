import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { Db } from "@/db/client";
import * as schema from "@/db/schema";
import { demoToken } from "@/features/account/sample";
import { openSession } from "@/lib/auth/service";
import { fillSample } from "./sample-data";

/** The made-up academy in one file, with everyone's door already open. See src/features/account/sample.ts. */
export async function demoCopy(today: string): Promise<Uint8Array> {
  const client = await PGlite.create({ relaxedDurability: true });
  const db: Db = drizzle(client, { schema, casing: "snake_case" });
  await migrate(drizzle(client), { migrationsFolder: "drizzle" });
  await fillSample(db, today);
  for (const { id } of await db.select({ id: schema.users.id }).from(schema.users)) await openSession(db, id, new Date("2100-01-01"), demoToken(id));
  const copy = new Uint8Array(await (await client.dumpDataDir("gzip")).arrayBuffer());
  await client.close();
  return copy;
}
