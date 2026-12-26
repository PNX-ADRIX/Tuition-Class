"use server";

import { day, id, maybeDay, maybeId, needed, tick } from "@/lib/forms";
import { action } from "@/server/action";
import { deleteResult, saveResult } from "./service";

export const editResult = action({
  id: maybeId, studentName: needed("Write the student's name.", 80), exam: needed("Write the exam, like Class 10 board exam.", 80), score: needed("Write the score or rank.", 40),
  resultOn: day("Pick the day the result came out."), consentOn: maybeDay, onWebsite: tick,
}, async ({ id: resultId, ...input }, { db, actor, today }) => {
  await saveResult(db, actor, resultId, input, today);
  return { done: "Result saved." };
});

export const dropResult = action({ id: id() }, async (input, { db, actor }) => {
  await deleteResult(db, actor, input.id);
  return { done: "Result removed." };
});
