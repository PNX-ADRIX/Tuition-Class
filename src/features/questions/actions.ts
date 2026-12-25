"use server";

import { choice, id, needed } from "@/lib/forms";
import { TOPIC_NAMES, type QuestionTopic } from "@/lib/labels";
import { action } from "@/server/action";
import { answerQuestion, askQuestion } from "./service";

export const answer = action({ id: id(), reply: needed("Write an answer first.", 2000) }, async (input, { db, actor, today }) => {
  await answerQuestion(db, actor, input.id, input.reply, today);
  return { done: "Answered. The family can read it now." };
});

/** Sent by a parent or student. */
export const ask = action({
  studentId: id(), about: choice(Object.keys(TOPIC_NAMES) as QuestionTopic[], "Pick what it's about."), body: needed("Write your question first.", 2000),
}, async (input, { db, actor, today }) => {
  await askQuestion(db, actor, input, today);
  return { done: "Sent to the office." };
});
