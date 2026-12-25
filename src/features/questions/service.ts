import { and, count, desc, eq, isNotNull, isNull } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Db } from "@/db/client";
import { ownBranch } from "@/db/filters";
import { questions, students, users } from "@/db/schema";
import { requireChild } from "@/features/students/access";
import { NotFoundError, UserError } from "@/lib/errors";
import { requirePermission, type Actor } from "@/lib/permissions";

export const QUESTION_TOPICS = { fees: "Fees", classes: "Classes", marks: "Marks", complaint: "Complaint", other: "Something else" } as const;
export type QuestionTopic = keyof typeof QUESTION_TOPICS;

const OPEN_LIMIT = 5;
const asker = alias(users, "asker");
const answerer = alias(users, "answerer");

export async function askQuestion(db: Db, actor: Actor, input: { studentId: number; about: QuestionTopic; body: string }, today: string) {
  await requireChild(db, actor, input.studentId);
  if (!input.body.trim()) throw new UserError("Write your question first.", "body");
  const [open] = await db.select({ n: count() }).from(questions).where(and(eq(questions.studentId, input.studentId), isNull(questions.repliedOn)));
  if (open.n >= OPEN_LIMIT) throw new UserError(`You have ${open.n} questions waiting. The office will answer those first.`);
  const [row] = await db.insert(questions).values({ ...input, body: input.body.trim(), askedBy: actor.id, createdOn: today }).returning({ id: questions.id });
  return row;
}

export async function questionsFor(db: Db, actor: Actor, studentId: number) {
  await requireChild(db, actor, studentId);
  return db.select({
    id: questions.id, about: questions.about, body: questions.body, createdOn: questions.createdOn, askedBy: asker.name,
    reply: questions.reply, repliedBy: answerer.name, repliedOn: questions.repliedOn,
  })
    .from(questions).innerJoin(asker, eq(asker.id, questions.askedBy)).leftJoin(answerer, eq(answerer.id, questions.repliedBy))
    .where(eq(questions.studentId, studentId)).orderBy(desc(questions.id)).limit(50);
}

export async function listQuestions(db: Db, actor: Actor, view: "open" | "answered") {
  requirePermission(actor, "questions");
  return db.select({
    id: questions.id, about: questions.about, body: questions.body, createdOn: questions.createdOn, askedBy: asker.name, askerPhone: asker.phone,
    reply: questions.reply, repliedBy: answerer.name, repliedOn: questions.repliedOn, studentId: students.id, studentName: students.name,
  })
    .from(questions).innerJoin(students, eq(students.id, questions.studentId))
    .innerJoin(asker, eq(asker.id, questions.askedBy)).leftJoin(answerer, eq(answerer.id, questions.repliedBy))
    .where(and(ownBranch(actor, students.branchId), view === "open" ? isNull(questions.repliedOn) : isNotNull(questions.repliedOn)))
    .orderBy(view === "open" ? questions.id : desc(questions.repliedOn)).limit(200);
}

export async function answerQuestion(db: Db, actor: Actor, id: number, reply: string, today: string) {
  requirePermission(actor, "questions");
  const [question] = await db.select({ id: questions.id }).from(questions).innerJoin(students, eq(students.id, questions.studentId))
    .where(and(eq(questions.id, id), ownBranch(actor, students.branchId)));
  if (!question) throw new NotFoundError();
  if (!reply.trim()) throw new UserError("Write an answer first.", "reply");
  await db.update(questions).set({ reply: reply.trim(), repliedBy: actor.id, repliedOn: today }).where(eq(questions.id, id));
}
