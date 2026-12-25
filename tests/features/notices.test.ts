import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { users } from "@/db/schema";
import { createNotice, deleteNotice, familyNotices, noticesFor } from "@/features/notices/service";
import { answerQuestion, askQuestion, listQuestions, questionsFor } from "@/features/questions/service";
import { addStudent, smallAcademy, type Academy } from "../helpers/academy";
import { testDb } from "../helpers/db";
import { addBranch, addPerson } from "../helpers/people";

let db: Db;
let a: Academy;
let s: Awaited<ReturnType<typeof addStudent>>;
const today = "2026-12-25";
beforeAll(async () => { db = await testDb(); });
beforeEach(async () => { a = await smallAcademy(db); s = await addStudent(db, a); });

const notice = (values = {}) => ({ title: `Notice ${a.branch.id}`, body: "Details", audience: "everyone" as const, branchId: a.branch.id, batchId: null, ...values });
const titles = async (actor: Parameters<typeof noticesFor>[1]) => (await noticesFor(db, actor)).map((n) => n.title).filter((t) => t.endsWith(` ${a.branch.id}`));

describe("notices", () => {
  it("reach the people they're for", async () => {
    await createNotice(db, a.manager, notice({ title: `All ${a.branch.id}` }), today);
    await createNotice(db, a.manager, notice({ title: `Staff ${a.branch.id}`, audience: "staff" }), today);
    await createNotice(db, a.manager, notice({ title: `Families ${a.branch.id}`, audience: "families" }), today);
    expect(await titles(s.parent)).toEqual([`Families ${a.branch.id}`, `All ${a.branch.id}`]);
    expect(await titles(s.login)).toEqual([`Families ${a.branch.id}`, `All ${a.branch.id}`]);
    expect(await titles(a.teacher)).toEqual([`Staff ${a.branch.id}`, `All ${a.branch.id}`]);
    const outsider = await addPerson(db, "teacher", (await addBranch(db)).id);
    expect(await titles(outsider)).toEqual([]);
  });
  it("for one batch reach only that batch's families and teacher", async () => {
    const other = await addStudent(db, await smallAcademy(db));
    await createNotice(db, a.teacher, notice({ audience: "families", batchId: a.batch.id }), today);
    expect(await titles(s.parent)).toHaveLength(1);
    expect(await titles(other.parent)).toHaveLength(0);
    expect(await titles(a.teacher)).toHaveLength(1);
  });
  it("reach a teacher as a parent too, when their own child studies here", async () => {
    const other = await smallAcademy(db);
    const [{ loginId }] = await db.select().from(users).where(eq(users.id, other.teacher.id));
    await addStudent(db, a, { parentPhone: loginId });
    await createNotice(db, a.manager, notice({ title: `Families ${a.branch.id}`, audience: "families" }), today);
    await createNotice(db, a.manager, notice({ title: `Staff ${a.branch.id}`, audience: "staff" }), today);
    expect(await titles(other.teacher)).toEqual([]);
    expect((await familyNotices(db, other.teacher)).map((n) => n.title)).toEqual([`Families ${a.branch.id}`]);
  });
  it("from a teacher go only to their own batches, from staff only to their branch", async () => {
    await expect(createNotice(db, a.teacher, notice(), today)).rejects.toThrow("Pick one of your batches.");
    const stranger = await smallAcademy(db);
    await expect(createNotice(db, a.teacher, notice({ batchId: stranger.batch.id }), today)).rejects.toThrow("Not found");
    await expect(createNotice(db, a.manager, notice({ branchId: null }), today)).rejects.toThrow("Only the owner can write to every branch.");
    await expect(createNotice(db, a.owner, notice({ branchId: null }), today)).resolves.toBeTruthy();
  });
  it("can be removed by the writer or a manager", async () => {
    const { id } = await createNotice(db, a.counsellor, notice(), today);
    await expect(deleteNotice(db, a.teacher, id)).rejects.toThrow("Not found");
    await deleteNotice(db, a.manager, id);
    expect(await titles(s.parent)).toEqual([]);
  });
});

describe("questions from families", () => {
  it("go to the office and the answer comes back", async () => {
    const { id } = await askQuestion(db, s.parent, { studentId: s.student.id, about: "fees", body: "Can I pay on the 5th?" }, today);
    expect((await listQuestions(db, a.counsellor, "open")).map((q) => q.id)).toEqual([id]);
    await answerQuestion(db, a.counsellor, id, "Yes, no late fee until the 7th.", today);
    expect(await listQuestions(db, a.counsellor, "open")).toEqual([]);
    expect((await questionsFor(db, s.parent, s.student.id))[0]).toMatchObject({ reply: "Yes, no late fee until the 7th.", repliedBy: a.counsellor.name });
  });
  it("stay between that family and their branch", async () => {
    const stranger = await addStudent(db, a);
    const { id } = await askQuestion(db, s.parent, { studentId: s.student.id, about: "complaint", body: "The fan is broken" }, today);
    await expect(askQuestion(db, stranger.parent, { studentId: s.student.id, about: "fees", body: "x" }, today)).rejects.toThrow("Not found");
    await expect(questionsFor(db, stranger.parent, s.student.id)).rejects.toThrow("Not found");
    const other = await addPerson(db, "manager", (await addBranch(db)).id);
    await expect(answerQuestion(db, other, id, "x", today)).rejects.toThrow("Not found");
    await expect(answerQuestion(db, a.counsellor, id, " ", today)).rejects.toThrow("Write an answer first.");
  });
});
