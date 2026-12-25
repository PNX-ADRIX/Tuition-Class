import { sql } from "drizzle-orm";
import type { Db } from "./client";
import { counters } from "./schema";

/**
  The next number in a series. Call it inside the transaction that uses the number: the row stays
  locked until that finishes, so numbers never repeat, and a failed save gives its number back.
*/
export async function nextNumber(tx: Db, name: string): Promise<number> {
  const [row] = await tx.insert(counters).values({ name, value: 1 })
    .onConflictDoUpdate({ target: counters.name, set: { value: sql`${counters.value} + 1` } })
    .returning({ value: counters.value });
  return row.value;
}
