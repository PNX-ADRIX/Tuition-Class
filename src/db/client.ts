import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

/** Either driver, or an open transaction. */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

export const MIGRATIONS = path.join(process.cwd(), "drizzle");
const DATA_FOLDER = path.join(process.cwd(), ".data");
/** The made-up academy that a release without a database carries. scripts/before-release.mts writes it. */
export const DEMO_COPY = path.join(process.cwd(), ".demo", "academy.tar.gz");

const store = globalThis as typeof globalThis & { __academyDb?: Promise<Db> };

/** One connection for the whole program, kept across hot reloads. */
export function getDb(): Promise<Db> {
  store.__academyDb ??= open().catch((error) => {
    store.__academyDb = undefined;
    throw error;
  });
  return store.__academyDb;
}

/** Many hosts wipe the disk on every release, so a live site never keeps its records in a local file unless it is told to. */
export function whichDatabase(env: Partial<NodeJS.ProcessEnv>, hasDemo: boolean) {
  if (env.DATABASE_URL) return "server";
  if (env.NODE_ENV !== "production" || env.LOCAL_DATABASE === "1") return "local";
  return hasDemo ? "demo" : "none";
}

const chosen = () => whichDatabase(process.env, existsSync(DEMO_COPY));

/** The academy is made up and lives in memory: what people save there is gone when the program stops. */
export const isDemo = () => chosen() === "demo";

/** Whether a page can be prepared while the program is being built. The local files open for one program only. */
export const readyAtBuild = () => ["server", "demo"].includes(chosen());

async function open(): Promise<Db> {
  switch (chosen()) {
    case "server": return openServer(process.env.DATABASE_URL!);
    case "local": return openLocal();
    case "demo": return openDemo(readFileSync(DEMO_COPY));
    case "none": throw new Error("Set DATABASE_URL to a Postgres database. See README.md, Going live.");
  }
}

async function openServer(url: string): Promise<Db> {
  const { default: postgres } = await import("postgres");
  const { drizzle } = await import("drizzle-orm/postgres-js");
  // Hosted databases share their connections between programs, and a prepared statement belongs to one connection.
  return drizzle(postgres(url, { max: 5, prepare: false }), { schema, casing: "snake_case" });
}

export async function openDemo(copy: Uint8Array): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const client = await PGlite.create({ loadDataDir: new Blob([copy as Uint8Array<ArrayBuffer>]), relaxedDurability: true });
  return drizzle(client, { schema, casing: "snake_case" });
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
