import { and, asc, count, desc, eq, gte, inArray, isNull, lte, or, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { contains, LIST_LIMIT, ownBranch } from "@/db/filters";
import { courses, enquiries, enquiryNotes, users, type EnquirySource, type EnquiryStatus } from "@/db/schema";
import { recordChange } from "@/features/changes";
import { requireDetails, tidyName } from "@/features/students/admission";
import { NotFoundError, UserError } from "@/lib/errors";
import { requireBranch, requirePermission, type Actor } from "@/lib/permissions";
import { normalisePhone, phoneDigits } from "@/lib/phone";

const OPEN = ["new", "contacted", "demo"] as const satisfies readonly EnquiryStatus[];
const WEBSITE_PER_DAY = 5;

export type NewEnquiry = {
  branchId: number; studentName: string; parentName: string; phone: string; classLevel: string;
  courseId: number | null; source: EnquirySource; referredBy: string; message: string;
};

/** `actor` is null when a family fills in the form on the website. */
export async function createEnquiry(db: Db, actor: Actor | null, input: NewEnquiry, today: string) {
  if (actor) {
    requirePermission(actor, "enquiries");
    requireBranch(actor, input.branchId);
  }
  const phone = normalisePhone(input.phone);
  if (!phone) throw new UserError("Write a 10-digit mobile number.", "phone");
  const studentName = tidyName(input.studentName);

  return db.transaction(async (tx) => {
    if (!actor && (await websiteRequestsToday(tx, phone, today)) >= WEBSITE_PER_DAY) {
      throw new UserError("We already have your request. We'll call you soon.");
    }
    const [open] = await tx.select({ id: enquiries.id }).from(enquiries).where(and(
      eq(enquiries.branchId, input.branchId), eq(enquiries.phone, phone), inArray(enquiries.status, OPEN),
      sql`lower(trim(regexp_replace(${enquiries.studentName}, '[[:space:]]+', ' ', 'g'))) = lower(${studentName})`,
    ));
    if (open) {
      const words = [actor ? "Asked again." : "Asked again on the website.", input.message.trim()].filter(Boolean).join(" ");
      await tx.insert(enquiryNotes).values({ enquiryId: open.id, authorId: actor?.id ?? null, body: words });
      await tx.update(enquiries).set({ nextCallOn: today }).where(eq(enquiries.id, open.id));
      return { id: open.id, already: true };
    }
    const [created] = await tx.insert(enquiries).values({
      ...input, phone, studentName, parentName: tidyName(input.parentName), message: input.message.trim(),
      source: actor ? input.source : "website", assignedTo: actor?.id ?? null, nextCallOn: today, createdOn: today,
    }).returning({ id: enquiries.id });
    return { id: created.id, already: false };
  });
}

async function websiteRequestsToday(db: Db, phone: string, today: string) {
  const [made] = await db.select({ n: count() }).from(enquiries)
    .where(and(eq(enquiries.phone, phone), eq(enquiries.source, "website"), eq(enquiries.createdOn, today)));
  const [repeated] = await db.select({ n: count() }).from(enquiryNotes)
    .innerJoin(enquiries, eq(enquiries.id, enquiryNotes.enquiryId))
    .where(and(eq(enquiries.phone, phone), isNull(enquiryNotes.authorId), gte(enquiryNotes.createdAt, sql`now() - interval '1 day'`)));
  return made.n + repeated.n;
}

export type Call = { note: string; status: EnquiryStatus; nextCallOn: string | null; demoOn: string | null; lostReason: string };

/** One call: what was said, where the enquiry stands now, and when to call again. */
export async function logCall(db: Db, actor: Actor, id: number, call: Call, today: string) {
  await db.transaction(async (tx) => {
    const enquiry = await findForChange(tx, actor, id);
    if (enquiry.status === "joined") throw new UserError("This student has already joined.");
    if (call.status === "joined") throw new UserError("Use Admit to turn this enquiry into a student.", "status");
    if (call.status === "demo") {
      if (!call.demoOn) throw new UserError("Pick the demo class date.", "demoOn");
      if (call.demoOn < today) throw new UserError("The demo class can't be in the past.", "demoOn");
    }
    if (call.status === "lost" && !call.lostReason.trim()) throw new UserError("Write why they didn't join.", "lostReason");
    if (call.nextCallOn && call.nextCallOn < today) throw new UserError("The next call can't be in the past.", "nextCallOn");

    await tx.update(enquiries).set({
      status: call.status,
      nextCallOn: call.status === "lost" ? null : call.nextCallOn,
      demoOn: call.status === "demo" ? call.demoOn : enquiry.demoOn,
      lostReason: call.status === "lost" ? call.lostReason.trim() : "",
      assignedTo: enquiry.assignedTo ?? actor.id,
    }).where(eq(enquiries.id, id));
    if (call.note.trim()) {
      await tx.insert(enquiryNotes).values({ enquiryId: id, authorId: actor.id, body: call.note.trim() });
    }
  });
}

export async function assignEnquiry(db: Db, actor: Actor, id: number, userId: number | null) {
  const enquiry = await findForChange(db, actor, id);
  if (userId !== null) {
    const [person] = await db.select({ role: users.role, branchId: users.branchId, active: users.active }).from(users).where(eq(users.id, userId));
    const fits = person?.active && ["owner", "manager", "counsellor"].includes(person.role)
      && (person.role === "owner" || person.branchId === enquiry.branchId);
    if (!fits) throw new UserError("Pick someone from this branch who handles enquiries.", "assignedTo");
  }
  await db.update(enquiries).set({ assignedTo: userId }).where(eq(enquiries.id, id));
}

/** Removes the family at their request. The row stays without a name, so the counts by source and month stay right. */
export async function eraseEnquiry(db: Db, actor: Actor, id: number) {
  requirePermission(actor, "setup");
  await db.transaction(async (tx) => {
    const enquiry = await findForChange(tx, actor, id);
    if (enquiry.status === "joined" || enquiry.studentId) throw new UserError("This family has joined. Remove the student's details instead.");
    if (enquiry.status !== "lost") throw new UserError("Mark it as not joining first.");
    await tx.update(enquiries)
      .set({ studentName: "Removed", parentName: "", phone: "", referredBy: "", message: "", lostReason: "" }).where(eq(enquiries.id, id));
    await tx.delete(enquiryNotes).where(eq(enquiryNotes.enquiryId, id));
    await recordChange(tx, actor, "removed personal details", "enquiry", id);
  });
}

/** Holds the enquiry until the change is saved, so a call and a removal at the same moment can't mix. */
async function findForChange(db: Db, actor: Actor, id: number) {
  const enquiry = await findEnquiry(db, actor, id, true);
  requireDetails(enquiry);
  return enquiry;
}

async function findEnquiry(db: Db, actor: Actor, id: number, lock = false) {
  requirePermission(actor, "enquiries");
  const query = db.select().from(enquiries).where(and(eq(enquiries.id, id), ownBranch(actor, enquiries.branchId)));
  const [row] = await (lock ? query.for("update") : query);
  if (!row) throw new NotFoundError();
  return row;
}

export async function getEnquiry(db: Db, actor: Actor, id: number) {
  const enquiry = await findEnquiry(db, actor, id);
  const [notes, [course], [assignee]] = await Promise.all([
    db.select({ id: enquiryNotes.id, body: enquiryNotes.body, author: users.name, at: enquiryNotes.createdAt })
      .from(enquiryNotes).leftJoin(users, eq(users.id, enquiryNotes.authorId))
      .where(eq(enquiryNotes.enquiryId, id)).orderBy(desc(enquiryNotes.id)),
    db.select({ name: courses.name }).from(courses).where(eq(courses.id, enquiry.courseId ?? 0)),
    db.select({ name: users.name }).from(users).where(eq(users.id, enquiry.assignedTo ?? 0)),
  ]);
  return { ...enquiry, courseName: course?.name ?? null, assignedName: assignee?.name ?? null, notes };
}

export type EnquiryView = "due" | "open" | "joined" | "lost" | "all";

export async function listEnquiries(db: Db, actor: Actor, filter: { view: EnquiryView; search?: string }, today: string) {
  requirePermission(actor, "enquiries");
  const digits = phoneDigits(filter.search ?? "");
  const search = filter.search?.trim()
    ? or(contains(enquiries.studentName, filter.search), contains(enquiries.parentName, filter.search), digits.length >= 3 ? contains(enquiries.phone, digits) : undefined)
    : undefined;
  return db.select({
    id: enquiries.id, studentName: enquiries.studentName, parentName: enquiries.parentName, phone: enquiries.phone,
    classLevel: enquiries.classLevel, courseName: courses.name, source: enquiries.source, status: enquiries.status,
    nextCallOn: enquiries.nextCallOn, demoOn: enquiries.demoOn, createdOn: enquiries.createdOn, assignedName: users.name,
  })
    .from(enquiries)
    .leftJoin(courses, eq(courses.id, enquiries.courseId))
    .leftJoin(users, eq(users.id, enquiries.assignedTo))
    .where(and(ownBranch(actor, enquiries.branchId), viewFilter(filter.view, today), search))
    .orderBy(...(filter.view === "due" ? [asc(enquiries.nextCallOn), asc(enquiries.id)] : [desc(enquiries.createdOn), desc(enquiries.id)]))
    .limit(LIST_LIMIT);
}

function viewFilter(view: EnquiryView, today: string) {
  if (view === "due") return and(inArray(enquiries.status, OPEN), lte(enquiries.nextCallOn, today));
  if (view === "open") return inArray(enquiries.status, OPEN);
  return view === "all" ? undefined : eq(enquiries.status, view);
}

export async function enquiryCounts(db: Db, actor: Actor, today: string) {
  requirePermission(actor, "enquiries");
  const tally = (view: EnquiryView) => sql<number>`count(*) filter (where ${viewFilter(view, today)})`.mapWith(Number);
  const [row] = await db.select({ due: tally("due"), open: tally("open"), joined: tally("joined"), lost: tally("lost"), all: count() })
    .from(enquiries).where(ownBranch(actor, enquiries.branchId));
  return row;
}
