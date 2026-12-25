import { readSheet } from "read-excel-file/node";
import writeExcelFile from "write-excel-file/node";
import { UserError } from "@/lib/errors";

export type Cell = string | number | boolean | Date | null;
type Kind = "text" | "number" | "money" | "date";
export type Sheet = { name: string; columns: { header: string; width: number; kind: Kind }[]; rows: (string | number | null)[][] };

/** Dates go in as "YYYY-MM-DD" and money as paise. Excel gets real dates and rupees, so sums and filters work. */
export function makeSheet<T>(
  name: string, rows: T[], columns: { header: string; width?: number; kind?: Kind; value: (row: T) => string | number | null }[],
): Sheet {
  return {
    name,
    columns: columns.map(({ header, width = 16, kind = "text" }) => ({ header, width, kind })),
    rows: rows.map((row) => columns.map((column) => column.value(row))),
  };
}

export async function toExcel(sheets: Sheet[]): Promise<Buffer> {
  return writeExcelFile(sheets.map((sheet) => ({
    sheet: sheet.name,
    stickyRowsCount: 1,
    columns: sheet.columns.map(({ width }) => ({ width })),
    data: [
      sheet.columns.map(({ header }) => ({ value: header, fontWeight: "bold" as const })),
      ...sheet.rows.map((row) => row.map((value, i) => toCell(value, sheet.columns[i].kind))),
    ],
  }))).toBuffer();
}

function toCell(value: string | number | null, kind: Kind) {
  if (value === null || value === "") return null;
  if (kind === "date") return { value: new Date(`${value}T00:00:00Z`), type: Date, format: "dd mmm yyyy" };
  if (kind === "money") return { value: Number(value) / 100, type: Number, format: "#,##0.00" };
  if (kind === "number") return { value: Number(value), type: Number };
  return { value: String(value), type: String, format: "@" };
}

/** The first sheet, row by row. */
export async function readExcel(file: Buffer): Promise<Cell[][]> {
  try {
    return (await readSheet(file)) as Cell[][];
  } catch {
    throw new UserError("This isn't an Excel file (.xlsx).", "file");
  }
}
