"use server";

import { redirect } from "next/navigation";
import { day, each, id, maybeScore, needed, tick, whole, words } from "@/lib/forms";
import { action } from "@/server/action";
import { createExam, deleteExam, publishExam, saveMarks, unpublishExam, updateExam } from "./service";

const details = { subjectId: id("Pick a subject."), name: needed("Write the test's name.", 80), heldOn: day(), maxMarks: whole("Write the full marks.", 1, 1000) };

export const addExam = action({ batchId: id("Pick a batch."), ...details }, async (input, { db, actor, today }) => {
  const exam = await createExam(db, actor, input, today);
  redirect(`/office/tests/${exam.id}`);
});

export const editExam = action({ examId: id(), ...details }, async ({ examId, ...input }, { db, actor, today }) => {
  await updateExam(db, actor, examId, input, today);
  return { done: "Test saved." };
});

export const enterMarks = action({ examId: id(), score: each(maybeScore), absent: each(tick), remark: each(words(200)) }, async ({ examId, score, absent, remark }, { db, actor }) => {
  const entries = Object.keys(score).map((key) => [key, { score: score[Number(key)], absent: absent[Number(key)] ?? false, remark: remark[Number(key)] ?? "" }]);
  await saveMarks(db, actor, examId, Object.fromEntries(entries));
  return { done: "Marks saved." };
});

export const showMarks = action({ examId: id() }, async ({ examId }, { db, actor, today }) => {
  await publishExam(db, actor, examId, today);
  return { done: "Families can see these marks now." };
});

export const hideMarks = action({ examId: id() }, async ({ examId }, { db, actor }) => {
  await unpublishExam(db, actor, examId);
  return { done: "Hidden from families. You can correct the marks." };
});

export const removeExam = action({ examId: id() }, async ({ examId }, { db, actor }) => {
  await deleteExam(db, actor, examId);
  redirect("/office/tests");
});
