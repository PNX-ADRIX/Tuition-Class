"use server";

import { redirect } from "next/navigation";
import { day, id, maybeId, needed, rupees, tick, whole, words } from "@/lib/forms";
import { action } from "@/server/action";
import { saveBatch, saveCourse } from "./service";

export const editBatch = action({
  id: maybeId, name: needed("Write the batch's name.", 60), courseId: id("Pick a course."), branchId: id("Pick a branch."),
  seats: whole("Write how many seats it has.", 1, 1000), startsOn: day(), endsOn: day(),
}, async ({ id: batchId, ...input }, { db, actor, today }) => {
  const saved = await saveBatch(db, actor, batchId, input, today);
  if (batchId === null) redirect(`/office/batches/${saved.id}`);
  return { done: "Batch saved." };
});

export const editCourse = action({
  id: maybeId, name: needed("Write the course's name.", 80), classLevel: needed("Write the class, like Class 10.", 40), teaches: words(200), summary: words(300),
  months: whole("Write how many months it runs.", 1, 60), feePaise: rupees("Write the fee."), onWebsite: tick, active: tick,
}, async ({ id: courseId, ...input }, { db, actor }) => {
  await saveCourse(db, actor, courseId, input);
  return { done: "Course saved." };
});
