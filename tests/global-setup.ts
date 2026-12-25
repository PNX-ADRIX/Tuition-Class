import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";

const FOLDER = path.join("node_modules", ".cache", "test-db");

/** Runs the real migrations once and saves the empty database. A changed migration gets a new copy. */
export default async function setup() {
  const hash = createHash("sha256").update(readFileSync("node_modules/@electric-sql/pglite/package.json"));
  for (const file of readdirSync("drizzle").filter((name) => name.endsWith(".sql")).sort()) {
    hash.update(readFileSync(path.join("drizzle", file)));
  }
  const file = path.join(FOLDER, `${hash.digest("hex").slice(0, 16)}.tar`);
  process.env.TEST_DB_COPY = file;
  if (existsSync(file)) return;

  const client = await PGlite.create();
  await migrate(drizzle(client), { migrationsFolder: "drizzle" });
  mkdirSync(FOLDER, { recursive: true });
  writeFileSync(file, Buffer.from(await (await client.dumpDataDir("none")).arrayBuffer()));
  await client.close();
}
