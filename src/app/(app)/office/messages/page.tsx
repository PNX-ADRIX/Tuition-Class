import type { Metadata } from "next";
import { LIST_LIMIT } from "@/db/filters";
import { MESSAGE_KINDS } from "@/db/schema";
import { MessageList } from "@/features/messages/message-list";
import { countWaiting, listMessages } from "@/features/messages/service";
import { getSettings } from "@/features/settings/service";
import { MESSAGE_NAMES, options } from "@/lib/labels";
import { can } from "@/lib/permissions";
import { one, staffPage } from "@/server/session";
import { Empty, ListEnd, PageHead, Panel, Tabs } from "@/ui/page";
import { Filter } from "@/ui/search";

export const metadata: Metadata = { title: "Messages" };

export default async function MessagesPage({ searchParams }: PageProps<"/office/messages">) {
  const { db, actor } = await staffPage("messages");
  const query = await searchParams;
  const view = one(query.view) === "sent" ? "sent" : "waiting";
  const kind = MESSAGE_KINDS.find((name) => name === one(query.kind));
  const [list, waiting, academy] = await Promise.all([listMessages(db, actor, view, kind), countWaiting(db, actor), getSettings(db)]);
  return (
    <>
      <PageHead title="Messages" note="Written by the system for parents who agreed to WhatsApp. Send opens WhatsApp with the words ready, and you press send there." />
      <Tabs label="Messages" items={[{ href: "/office/messages", label: "To send", count: waiting, active: view === "waiting" }, { href: "/office/messages?view=sent", label: "Sent", active: view === "sent" }]} />
      <div className="mb-5"><Filter label="Kind" name="kind" empty="All kinds" options={options(MESSAGE_NAMES)} /></div>
      {list.length === 0
        ? <Panel><Empty title={view === "sent" ? "Nothing sent yet" : "Nothing to send"}>{view === "waiting" && "Absences, receipts and fee reminders appear here as they happen."}</Empty></Panel>
        : <MessageList list={list} off={academy.isSample} mayOpen={can(actor, "students.view")} />}
      <ListEnd shown={list.length} limit={LIST_LIMIT}>{view === "waiting" ? "The next ones come up as you send these." : undefined}</ListEnd>
    </>
  );
}
