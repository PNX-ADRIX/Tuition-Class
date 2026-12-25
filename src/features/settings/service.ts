import type { Db } from "@/db/client";
import { settings } from "@/db/schema";

export type Settings = typeof settings.$inferSelect;

export async function getSettings(db: Db): Promise<Settings> {
  const [row] = await db.select().from(settings);
  if (row) return row;
  await db.insert(settings).values({}).onConflictDoNothing();
  return (await db.select().from(settings))[0];
}
