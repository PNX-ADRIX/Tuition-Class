import type { Metadata } from "next";
import { NoticeList } from "@/features/notices/notice-list";
import { familyNotices } from "@/features/notices/service";
import { familyPage } from "@/server/family";
import { PageHead } from "@/ui/page";

export const metadata: Metadata = { title: "Notices" };

export default async function FamilyNotices({ params }: PageProps<"/home/[child]/notices">) {
  const { db, actor } = await familyPage((await params).child);
  const list = (await familyNotices(db, actor)).map((notice) => ({ ...notice, canRemove: false }));
  return <><PageHead title="Notices" /><NoticeList list={list} /></>;
}
