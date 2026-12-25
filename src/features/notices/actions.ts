"use server";

import { AUDIENCES } from "@/db/schema";
import { choice, id, maybeId, needed } from "@/lib/forms";
import { action } from "@/server/action";
import { createNotice, deleteNotice } from "./service";

export const post = action({
  title: needed("Write a short title.", 120), body: needed("Write the notice.", 3000), audience: choice(AUDIENCES, "Pick who it's for."), branchId: maybeId, batchId: maybeId,
}, async (input, { db, actor, today }) => {
  await createNotice(db, actor, input, today);
  return { done: "Notice is up." };
});

export const remove = action({ id: id() }, async (input, { db, actor }) => {
  await deleteNotice(db, actor, input.id);
  return { done: "Notice removed." };
});
