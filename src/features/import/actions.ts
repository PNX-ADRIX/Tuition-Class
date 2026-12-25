"use server";

import { choice, tick, upload } from "@/lib/forms";
import { readExcel } from "@/lib/excel";
import { count } from "@/lib/labels";
import { action } from "@/server/action";
import { checkStudentSheet, importStudents } from "./students";

type Checked = { kind: "checked"; ready: boolean; rows: { line: number; name: string; batchName: string; parentName: string; parentPhone: string; problems: string[] }[] };
type Saved = { kind: "saved"; logins: Awaited<ReturnType<typeof importStudents>> };
export type ImportAnswer = Checked | Saved;

/** The same form checks the sheet first and saves it on the second press. */
export const bringIn = action({ file: upload("Pick the Excel file first."), step: choice(["check", "save"]), agreed: tick }, async (input, { db, actor, today }): Promise<{ done: string; data: ImportAnswer }> => {
  const sheet = await readExcel(Buffer.from(await input.file.arrayBuffer()));
  if (input.step === "check") {
    const { rows, ready } = await checkStudentSheet(db, actor, sheet, today);
    return {
      done: "",
      data: { kind: "checked", ready, rows: rows.map(({ line, name, batchName, parentName, parentPhone, problems }) => ({ line, name, batchName, parentName, parentPhone, problems })) },
    };
  }
  const logins = await importStudents(db, actor, sheet, { agreed: input.agreed }, today);
  return { done: `${count(logins.length, "student")} added.`, data: { kind: "saved", logins } };
});
