import { and, count, eq, isNull, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { nextNumber } from "@/db/counters";
import {
  batches, consents, courses, documents, enquiries, enquiryNotes, enrolments, feePlans, guardians, instalments, students, users, type DocumentKind,
} from "@/db/schema";
import { recordChange } from "@/features/changes";
import { monthlyInstalments } from "@/features/fees/ledger";
import { getSettings } from "@/features/settings/service";
import { oneTimeLogin, readPhone } from "@/lib/auth/accounts";
import { addMonths } from "@/lib/dates";
import { NotFoundError, UserError } from "@/lib/errors";
import { can, requireBranch, requirePermission, type Actor } from "@/lib/permissions";

export type Admission = {
  enquiryId: number | null;
  name: string; classLevel: string; school: string; dateOfBirth: string | null; phone: string; address: string;
  parentName: string; parentPhone: string; relation: string;
  dataConsent: boolean; whatsappConsent: boolean; documents: DocumentKind[];
  batchId: number; joinedOn: string;
  discountPaise: number; discountReason: string; instalments: number; firstDueOn: string;
};

export const tidyName = (name: string) => name.trim().replace(/\s+/g, " ");

/** Everything an admission needs, saved together or not at all. */
export async function admitStudent(db: Db, actor: Actor, input: Admission, today: string) {
  requirePermission(actor, "admissions");
  if (!input.dataConsent) throw new UserError("The parent has to agree before you can keep this record.", "dataConsent");
  const parentPhone = readPhone(input.parentPhone, "parentPhone");
  const phone = input.phone.trim() ? readPhone(input.phone) : null;
  const name = tidyName(input.name);
  const parentName = tidyName(input.parentName);
  if (input.discountPaise > 0) {
    if (!can(actor, "fees.adjust")) throw new UserError("Ask a manager to give a discount.", "discountPaise");
    if (!input.discountReason.trim()) throw new UserError("Write the reason for the discount.", "discountReason");
  }
  const academy = await getSettings(db);
  checkAge(academy.minimumAge, input.dateOfBirth, input.joinedOn);
  const [parentLogin, studentLogin] = await Promise.all([oneTimeLogin(), oneTimeLogin()]);

  return db.transaction(async (tx) => {
    // Locking the batch row makes two admissions into the last seat wait for each other.
    const [batch] = await tx.select().from(batches).where(eq(batches.id, input.batchId)).for("update");
    if (!batch) throw new NotFoundError();
    requireBranch(actor, batch.branchId);
    await checkSeat(tx, batch, today > input.joinedOn ? today : input.joinedOn);
    await checkNotAdmitted(tx, name, parentPhone);
    if (input.enquiryId !== null) await checkEnquiry(tx, actor, input.enquiryId);

    const [course] = await tx.select().from(courses).where(eq(courses.id, batch.courseId));
    if (input.discountPaise > course.feePaise) throw new UserError("The discount is more than the fee.", "discountPaise");

    const year = today.slice(0, 4);
    const serial = await nextNumber(tx, `admission:${year}`);
    const admissionNo = `${academy.code}-${year}-${String(serial).padStart(4, "0")}`;

    const [known] = await tx.select({ id: users.id }).from(users).where(eq(users.loginId, parentPhone));
    const parentId = known?.id ?? (await tx.insert(users)
      .values({ role: "parent", name: parentName, loginId: parentPhone, phone: parentPhone, passwordHash: parentLogin.passwordHash })
      .returning({ id: users.id }))[0].id;
    const [login] = await tx.insert(users)
      .values({ role: "student", name, loginId: admissionNo, passwordHash: studentLogin.passwordHash })
      .returning({ id: users.id });

    const [student] = await tx.insert(students).values({
      admissionNo, userId: login.id, branchId: batch.branchId, name, classLevel: input.classLevel.trim(), school: input.school.trim(),
      dateOfBirth: input.dateOfBirth, phone, address: input.address.trim(), joinedOn: input.joinedOn,
    }).returning({ id: students.id });
    const studentId = student.id;

    await tx.insert(guardians).values({ studentId, userId: parentId, relation: input.relation });
    await tx.insert(consents).values((input.whatsappConsent ? ["data", "whatsapp"] as const : ["data"] as const)
      .map((kind) => ({ studentId, kind, givenBy: parentName, givenOn: today, recordedBy: actor.id })));
    if (input.documents.length) {
      await tx.insert(documents).values(input.documents.map((kind) => ({ studentId, kind, receivedOn: today })));
    }
    await tx.insert(enrolments).values({ studentId, batchId: batch.id, joinedOn: input.joinedOn });

    const [plan] = await tx.insert(feePlans).values({
      studentId, courseId: course.id, title: course.name, feePaise: course.feePaise,
      discountPaise: input.discountPaise, discountReason: input.discountReason.trim(),
      startsOn: input.joinedOn > batch.startsOn ? input.joinedOn : batch.startsOn, endsOn: batch.endsOn,
    }).returning({ id: feePlans.id });
    const parts = monthlyInstalments(course.feePaise - input.discountPaise, input.instalments, input.firstDueOn);
    if (parts.length) await tx.insert(instalments).values(parts.map((part) => ({ ...part, planId: plan.id })));

    if (input.enquiryId !== null) {
      await tx.update(enquiries).set({ status: "joined", studentId, nextCallOn: null }).where(eq(enquiries.id, input.enquiryId));
      await tx.insert(enquiryNotes).values({ enquiryId: input.enquiryId, authorId: actor.id, body: `Admitted as ${admissionNo}.` });
    }
    await recordChange(tx, actor, "admitted", "student", studentId, { admissionNo, batch: batch.name, discountPaise: input.discountPaise });

    return {
      studentId, admissionNo,
      parent: { loginId: parentPhone, password: known ? null : parentLogin.password },
      student: { password: studentLogin.password },
    };
  });
}

function checkAge(minimumAge: number | null, dateOfBirth: string | null, joinedOn: string) {
  if (minimumAge === null) return;
  if (!dateOfBirth) throw new UserError("Write the date of birth.", "dateOfBirth");
  if (addMonths(dateOfBirth, minimumAge * 12) > joinedOn) {
    throw new UserError(`Students must be at least ${minimumAge} to join.`, "dateOfBirth");
  }
}

/** The batch row must already be locked. */
export async function checkSeat(tx: Db, batch: typeof batches.$inferSelect, onDate: string) {
  if (onDate > batch.endsOn) throw new UserError("This batch has ended.", "batchId");
  const [taken] = await tx.select({ n: count() }).from(enrolments).where(and(eq(enrolments.batchId, batch.id), isNull(enrolments.leftOn)));
  if (taken.n >= batch.seats) throw new UserError(`${batch.name} is full (${taken.n} of ${batch.seats} seats).`, "batchId");
}

async function checkNotAdmitted(tx: Db, name: string, parentPhone: string) {
  const [twin] = await tx.select({ admissionNo: students.admissionNo }).from(students)
    .innerJoin(guardians, eq(guardians.studentId, students.id)).innerJoin(users, eq(users.id, guardians.userId))
    .where(and(eq(users.phone, parentPhone), isNull(students.leftOn), sql`lower(${students.name}) = lower(${name})`));
  if (twin) throw new UserError(`${name} is already admitted (${twin.admissionNo}).`, "name");
}

async function checkEnquiry(tx: Db, actor: Actor, id: number) {
  const [enquiry] = await tx.select().from(enquiries).where(eq(enquiries.id, id)).for("update");
  if (!enquiry) throw new NotFoundError();
  requireBranch(actor, enquiry.branchId);
  if (enquiry.status === "joined") throw new UserError("This enquiry has already joined.");
}
