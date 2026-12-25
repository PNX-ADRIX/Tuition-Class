import { notFound } from "next/navigation";
import type { NextRequest } from "next/server";
import { fileFor } from "@/features/exports/files";
import { NotFoundError, UserError } from "@/lib/errors";
import { toExcel } from "@/lib/excel";
import { staffPage } from "@/server/session";

export async function GET(request: NextRequest, { params }: RouteContext<"/office/files/[name]">) {
  const { db, actor, today } = await staffPage();
  try {
    const { name, sheets } = await fileFor(db, actor, (await params).name, request.nextUrl.searchParams, today);
    return new Response(new Uint8Array(await toExcel(sheets)), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${name}.xlsx"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    // Someone without the permission sees the same as for a wrong address, as on the pages.
    if (error instanceof NotFoundError || error instanceof UserError) notFound();
    throw error;
  }
}
