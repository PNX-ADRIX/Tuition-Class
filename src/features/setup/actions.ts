"use server";

import { ROLES } from "@/db/schema";
import { choice, id, maybeId, needed, tick, whole, words } from "@/lib/forms";
import { normalisePhone } from "@/lib/phone";
import { action } from "@/server/action";
import {
  addStaff, removeRoom, resetStaffPassword, saveBranch, saveRoom, saveSubject, saveTeacherProfile, setStaffActive, updateStaff, type StaffRole,
} from "./service";

export const editBranch = action({
  id: maybeId, name: needed("Write the branch's name.", 60), area: words(80), city: words(60), phone: words(40), active: tick,
}, async ({ id: branchId, ...input }, { db, actor, today }) => {
  await saveBranch(db, actor, branchId, input, today);
  return { done: "Branch saved." };
});

export const editRoom = action({
  id: maybeId, branchId: id("Pick a branch."), name: needed("Write the room's name.", 40), seats: whole("Write how many seats it has.", 1, 1000),
}, async ({ id: roomId, ...input }, { db, actor }) => {
  await saveRoom(db, actor, roomId, input);
  return { done: "Room saved." };
});

export const dropRoom = action({ id: id() }, async (input, { db, actor }) => {
  await removeRoom(db, actor, input.id);
  return { done: "Room removed." };
});

export const editSubject = action({ id: maybeId, name: needed("Write the subject's name.", 60) }, async (input, { db, actor }) => {
  await saveSubject(db, actor, input.id, input.name);
  return { done: "Subject saved." };
});

/* ---------- Staff ---------- */

const person = {
  name: needed("Write their name.", 80), phone: needed("Write a 10-digit mobile number.", 20),
  role: choice(ROLES.filter((role): role is StaffRole => role !== "parent" && role !== "student"), "Pick what they do."), branchId: maybeId,
};

export const newStaff = action(person, async (input, { db, actor }) => {
  const made = await addStaff(db, actor, input);
  return { done: "Staff member added.", data: { name: input.name, loginId: normalisePhone(input.phone), password: made.password } };
});

export const editStaff = action({ id: id(), ...person }, async ({ id: userId, ...input }, { db, actor, today }) => {
  await updateStaff(db, actor, userId, input, today);
});

export const switchStaff = action({ id: id(), active: choice(["yes", "no"]) }, async (input, { db, actor, today }) => {
  const active = input.active === "yes";
  await setStaffActive(db, actor, input.id, active, today);
  return { done: active ? "They can sign in again." : "Switched off. They're signed out everywhere." };
});

export const staffPassword = action({ id: id() }, async (input, { db, actor }) => ({ done: "", data: await resetStaffPassword(db, actor, input.id) }));

export const editProfile = action({
  id: id(), qualification: words(120), teaches: words(120), about: words(400), onWebsite: tick,
}, async ({ id: userId, ...input }, { db, actor }) => {
  await saveTeacherProfile(db, actor, userId, input);
});
