"use server";

import { ATTENDANCE } from "@/db/schema";
import { saveAttendance } from "@/features/attendance/service";
import { choice, clock, day, each, id, maybeId, needed, whole, words } from "@/lib/forms";
import { action } from "@/server/action";
import { addExtraClass, addSlot, cancelClass, endSlot, restoreClass, setTeacherForDay } from "./service";

const lesson = {
  batchId: id("Pick a batch."), startTime: clock("Pick a start time."), endTime: clock("Pick an end time."),
  subjectId: id("Pick a subject."), teacherId: id("Pick a teacher."), roomId: maybeId,
};
const oneClass = { date: day(), key: needed("Open the class again.", 20) };

export const addWeekly = action({ ...lesson, weekday: whole("Pick a day.", 1, 7) }, async (input, { db, actor, today }) => {
  await addSlot(db, actor, input, today);
  return { done: "Added to the timetable." };
});

export const addExtra = action({ ...lesson, date: day() }, async (input, { db, actor }) => {
  await addExtraClass(db, actor, input);
  return { done: "Extra class added." };
});

export const stopWeekly = action({ slotId: id() }, async ({ slotId }, { db, actor, today }) => {
  await endSlot(db, actor, slotId, today);
  return { done: "Taken off the timetable." };
});

export const cancelOne = action({ ...oneClass, reason: needed("Write why it's cancelled. Families see this.") }, async (input, { db, actor }) => {
  await cancelClass(db, actor, input);
  return { done: "Class cancelled." };
});

export const restoreOne = action(oneClass, async (input, { db, actor }) => {
  await restoreClass(db, actor, input);
  return { done: "The class is back on." };
});

export const changeTeacher = action({ ...oneClass, teacherId: id("Pick a teacher.") }, async (input, { db, actor }) => {
  await setTeacherForDay(db, actor, input);
  return { done: "Teacher changed for this day." };
});

export const saveRegister = action({ ...oneClass, topic: words(200), mark: each(choice(ATTENDANCE)) }, async ({ mark, ...input }, { db, actor, today }) => {
  await saveAttendance(db, actor, { ...input, marks: mark }, today);
  return { done: "Attendance saved." };
});
