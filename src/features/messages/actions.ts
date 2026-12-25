"use server";

import { id } from "@/lib/forms";
import { action } from "@/server/action";
import { markSent, skipMessage } from "./service";

export const sent = action({ id: id() }, async (input, { db, actor }) => {
  await markSent(db, actor, input.id);
  return { done: "Moved to Sent." };
});

export const skip = action({ id: id() }, async (input, { db, actor }) => {
  await skipMessage(db, actor, input.id);
  return { done: "Skipped. It won't be sent." };
});
