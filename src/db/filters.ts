import { eq, ilike, sql, type SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import type { Actor } from "@/lib/permissions";

/** No page lists more than this at once. A page that reaches it says so (ListEnd). */
export const LIST_LIMIT = 300;

/** Limits a query to what this person's branch may see. The owner has no limit. */
export function ownBranch(actor: Actor, column: PgColumn): SQL | undefined {
  if (actor.role === "owner") return undefined;
  return actor.branchId === null ? sql`false` : eq(column, actor.branchId);
}

/** Finds text anywhere in a column. "%" and "_" mean themselves. */
export function contains(column: PgColumn, text: string): SQL {
  return ilike(column, `%${text.trim().replace(/[\\%_]/g, "\\$&")}%`);
}
