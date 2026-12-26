import type { Db } from "@/db/client";
import { createEnquiry } from "@/features/enquiries/service";
import { UserError } from "@/lib/errors";
import { openBranches, shownCourses } from "./public";

export type BookingRequest = {
  studentName: string; classLevel: string; parentName: string; phone: string; courseId: number | null; branchId: number | null; message: string;
  /** Hidden from people. Only a program that fills in every field writes something here. */
  website: string;
};

/** A family asks for a demo class. The office finds it on today's call list. */
export async function bookDemo(db: Db, { website, ...request }: BookingRequest, today: string): Promise<void> {
  // No error here: a program that is told it was caught would try again without the hidden field.
  if (website) return;
  const branchId = await pickBranch(db, request.branchId);
  await checkCourse(db, request.courseId);
  await createEnquiry(db, null, { ...request, branchId, source: "website", referredBy: "" }, today);
}

async function pickBranch(db: Db, wanted: number | null): Promise<number> {
  const open = await openBranches(db);
  if (!open.length) throw new UserError("We can't take requests here right now. Please call the academy.");
  const branch = wanted === null && open.length === 1 ? open[0] : open.find((place) => place.id === wanted);
  if (!branch) throw new UserError("Pick a branch.", "branchId");
  return branch.id;
}

async function checkCourse(db: Db, wanted: number | null) {
  if (wanted === null) return;
  if (!(await shownCourses(db)).some((course) => course.id === wanted)) throw new UserError("Pick a course from the list.", "courseId");
}
