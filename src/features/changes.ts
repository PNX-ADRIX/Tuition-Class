import type { Db } from "@/db/client";
import { changes } from "@/db/schema";
import type { Actor } from "@/lib/permissions";

/** Keeps who did what, for money, marks, access and personal details. */
export async function recordChange(
  db: Db, actor: Actor | null, action: string, entity: string, entityId: number, detail: Record<string, unknown> = {},
) {
  await db.insert(changes).values({ actorId: actor?.id ?? null, action, entity, entityId, detail });
}
