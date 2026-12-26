import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { users } from "@/db/schema";
import { listCounsellors, listTeachers, timetableChoices } from "@/features/setup/service";
import type { Actor } from "@/lib/permissions";
import { addRoom, addSubject } from "../helpers/academy";
import { testDb } from "../helpers/db";
import { addBranch, addPerson } from "../helpers/people";

let db: Db;
let here: number;
let away: number;
let owner: Actor;
let manager: Actor;
// These lists show everyone who fits, so each test gets a database of its own.
beforeEach(async () => {
  db = await testDb();
  here = (await addBranch(db, "Main Road")).id;
  away = (await addBranch(db, "Station Road")).id;
  owner = await addPerson(db, "owner", null, "Anil");
  manager = await addPerson(db, "manager", here, "Bela");
});

const switchOff = (person: Actor) => db.update(users).set({ active: false }).where(eq(users.id, person.id));
const names = (list: { name: string }[]) => list.map((row) => row.name);

describe("who can be picked to take a class", () => {
  it("offers the teachers first, then managers and owners who also teach, each by name", async () => {
    await addPerson(db, "teacher", here, "Zoya");
    await addPerson(db, "teacher", here, "Chetan");
    await addPerson(db, "counsellor", here, "Counsellor");
    await addPerson(db, "accountant", here, "Accountant");
    await addPerson(db, "parent", null, "Parent");
    expect(names(await listTeachers(db, manager))).toEqual(["Chetan", "Zoya", "Anil", "Bela"]);
  });
  it("leaves out a teacher whose account is switched off", async () => {
    await switchOff(await addPerson(db, "teacher", here, "Chetan"));
    await addPerson(db, "teacher", here, "Zoya");
    expect(names(await listTeachers(db, manager))).toEqual(["Zoya", "Anil", "Bela"]);
  });
  it("says which branch each one belongs to, so a form can offer only the batch's own", async () => {
    const near = await addPerson(db, "teacher", here, "Chetan");
    const far = await addPerson(db, "teacher", away, "Zoya");
    const list = await listTeachers(db, manager);
    expect(list.slice(0, 3)).toEqual([
      { id: near.id, name: "Chetan", role: "teacher", branchId: here }, { id: far.id, name: "Zoya", role: "teacher", branchId: away },
      { id: owner.id, name: "Anil", role: "owner", branchId: null },
    ]);
  });
  it("isn't shown to families", async () => {
    await expect(listTeachers(db, await addPerson(db, "parent"))).rejects.toThrow("You don't have access to this.");
  });
});

describe("who an enquiry can be given to", () => {
  it("is the owner, and the managers and counsellors of that branch, by name", async () => {
    await addPerson(db, "counsellor", here, "Zoya");
    await addPerson(db, "counsellor", here, "Aarti");
    await addPerson(db, "teacher", here, "Teacher");
    await addPerson(db, "accountant", here, "Accountant");
    await addPerson(db, "counsellor", away, "Far counsellor");
    await addPerson(db, "manager", away, "Far manager");
    expect(names(await listCounsellors(db, manager, here))).toEqual(["Aarti", "Anil", "Bela", "Zoya"]);
    expect(names(await listCounsellors(db, owner, away))).toEqual(["Anil", "Far counsellor", "Far manager"]);
  });
  it("leaves out someone whose account is switched off", async () => {
    await switchOff(await addPerson(db, "counsellor", here, "Aarti"));
    await switchOff(await addPerson(db, "owner", null, "Old owner"));
    expect(names(await listCounsellors(db, manager, here))).toEqual(["Anil", "Bela"]);
  });
  it("is shown only to people who handle enquiries, and only for their own branch", async () => {
    await expect(listCounsellors(db, manager, away)).rejects.toThrow("Not found");
    await expect(listCounsellors(db, await addPerson(db, "accountant", here), here)).rejects.toThrow("You don't have access to this.");
  });
});

describe("what the timetable forms offer", () => {
  beforeEach(async () => {
    await addRoom(db, here, "Room 2");
    await addRoom(db, here, "Room 1");
    await addRoom(db, away, "Hall");
    await addSubject(db, "Physics");
    await addSubject(db, "Biology");
    await addPerson(db, "teacher", here, "Chetan");
  });

  it("gives a manager the rooms of their own branch, and every teacher and subject, by name", async () => {
    const choices = await timetableChoices(db, manager);
    expect(choices.rooms.map((room) => [room.branchName, room.name])).toEqual([["Main Road", "Room 1"], ["Main Road", "Room 2"]]);
    expect(names(choices.teachers)).toEqual(["Chetan", "Anil", "Bela"]);
    expect(names(choices.subjects)).toEqual(["Biology", "Physics"]);
  });
  it("gives the owner the rooms of every branch, one branch after the other", async () => {
    const { rooms } = await timetableChoices(db, owner);
    expect(rooms.map((room) => [room.branchName, room.name])).toEqual([["Main Road", "Room 1"], ["Main Road", "Room 2"], ["Station Road", "Hall"]]);
  });
  it("is empty for staff who can only look at the timetable", async () => {
    for (const role of ["counsellor", "accountant", "teacher"] as const) {
      expect(await timetableChoices(db, await addPerson(db, role, here))).toEqual({ rooms: [], teachers: [], subjects: [] });
    }
  });
});
