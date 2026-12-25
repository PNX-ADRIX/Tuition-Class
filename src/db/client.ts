import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

/** Either driver, or an open transaction. */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

export const MIGRATIONS = path.join(process.cwd(), "drizzle");
const DATA_FOLDER = path.join(process.cwd(), ".data");

const store = globalThis as typeof globalThis & { __academyDb?: Promise<Db> };

/** One connection for the whole program, kept across hot reloads. */
export function getDb(): Promise<Db> {
  store.__academyDb ??= open().catch((error) => {
    store.__academyDb = undefined;
    throw error;
  });
  return store.__academyDb;
}

function open(): Promise<Db> {
  if (process.env.DATABASE_URL) return openServer(process.env.DATABASE_URL);
  if (process.env.NODE_ENV === "production" && process.env.LOCAL_DATABASE !== "1") {
    // Many hosts wipe the disk on every release, so a live site must never fall back to a local file.
    throw new Error("Set DATABASE_URL to a Postgres database. See README.md, Going live.");
  }
  return openLocal();
}

async function openServer(url: string): Promise<Db> {
  const { default: postgres } = await import("postgres");
  const { drizzle } = await import("drizzle-orm/postgres-js");
  return drizzle(postgres(url, { max: 5 }), { schema, casing: "snake_case" });
}

/** A real Postgres that runs inside this program and keeps its files in .data/. */
async function openLocal(): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  mkdirSync(DATA_FOLDER, { recursive: true });
  claimFolder(path.join(DATA_FOLDER, "in-use-by"));
  const db = drizzle(await PGlite.create(path.join(DATA_FOLDER, "pglite")), { schema, casing: "snake_case" });
  await migrate(db, { migrationsFolder: MIGRATIONS });
  return db;
}

/** Two programs writing to the same files would damage them. */
function claimFolder(file: string) {
  const owner = existsSync(file) ? Number(readFileSync(file, "utf8")) : 0;
  if (owner && owner !== process.pid && isRunning(owner)) {
    throw new Error(`The local database is already open in process ${owner}. Stop that program (often "npm run dev") and try again.`);
  }
  writeFileSync(file, String(process.pid));
}

function isRunning(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}
