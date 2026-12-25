import type { Db } from "@/db/client";
import { importTemplate } from "@/features/import/students";
import { getStudent } from "@/features/students/service";
import { isDate } from "@/lib/dates";
import { NotFoundError } from "@/lib/errors";
import type { Sheet } from "@/lib/excel";
import type { Actor } from "@/lib/permissions";
import { attendanceSheets, collectionSheets, dueSheets, everythingSheets, studentRecordSheets, studentSheets } from "./service";

/** The file behind /office/files/NAME. Something wrong in the address is the same as a file that isn't there. */
export async function fileFor(db: Db, actor: Actor, name: string, query: URLSearchParams, today: string): Promise<{ name: string; sheets: Sheet[] }> {
  const day = (key: string) => valid(query.get(key), isDate);
  const number = (key: string) => Number(valid(query.get(key), (text) => /^[1-9]\d{0,8}$/.test(text)));
  switch (name) {
    case "students": {
      const view = query.get("view") === "left" ? "left" : "current";
      return { name: `${view === "left" ? "students-who-left" : "students"}-${today}`, sheets: await studentSheets(db, actor, view, today) };
    }
    case "dues": return { name: `fees-due-${today}`, sheets: await dueSheets(db, actor, today) };
    case "collection": {
      const range = { from: day("from"), to: day("to") };
      return { name: `fees-collected-${range.from}-to-${range.to}`, sheets: await collectionSheets(db, actor, range) };
    }
    case "attendance": {
      const month = valid(query.get("month"), (text) => isDate(`${text}-01`));
      return { name: `attendance-${month}`, sheets: await attendanceSheets(db, actor, { batchId: number("batchId"), month }) };
    }
    case "record": {
      const studentId = number("studentId");
      const sheets = await studentRecordSheets(db, actor, studentId, today);
      return { name: `student-${(await getStudent(db, actor, studentId)).admissionNo.toLowerCase()}`, sheets };
    }
    case "template": return { name: "student-list-to-fill-in", sheets: await importTemplate(db, actor, today) };
    case "everything": return { name: `everything-${today}`, sheets: await everythingSheets(db, actor) };
    default: throw new NotFoundError();
  }
}

function valid(text: string | null, check: (text: string) => boolean): string {
  if (text === null || !check(text)) throw new NotFoundError();
  return text;
}
