import type { Metadata } from "next";
import { listBatches } from "@/features/batches/service";
import { NoticeForm } from "@/features/notices/notice-form";
import { NoticeList } from "@/features/notices/notice-list";
import { noticesFor } from "@/features/notices/service";
import { listBranches } from "@/features/setup/service";
import { staffPage } from "@/server/session";
import { PageHead } from "@/ui/page";
import { Popup } from "@/ui/popup";

export const metadata: Metadata = { title: "Notices" };

export default async function NoticesPage() {
  const { db, actor, today } = await staffPage("notices");
  const owner = actor.role === "owner";
  const [list, batches, branches] = await Promise.all([noticesFor(db, actor), listBatches(db, actor, { view: "running" }, today), owner ? listBranches(db, actor) : null]);
  return (
    <>
      <PageHead title="Notices">
        <Popup label="New notice" title="New notice" look="main">
          <NoticeForm
            batches={batches.map((batch) => ({ value: batch.id, label: batch.name }))} branches={branches && branches.filter((branch) => branch.active).map((branch) => ({ value: branch.id, label: branch.name }))}
            branchId={actor.branchId} onlyBatches={actor.role === "teacher"}
          />
        </Popup>
      </PageHead>
      <NoticeList list={list} office />
    </>
  );
}
