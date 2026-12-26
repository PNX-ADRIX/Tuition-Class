import type { Metadata } from "next";
import Link from "next/link";
import { LIST_LIMIT } from "@/db/filters";
import { answer } from "@/features/questions/actions";
import { listQuestions } from "@/features/questions/service";
import { formatDate } from "@/lib/dates";
import { TOPIC_NAMES } from "@/lib/labels";
import { one, staffPage } from "@/server/session";
import { TextArea } from "@/ui/fields";
import { Form, FormError, Submit } from "@/ui/form";
import { Badge, Empty, ListEnd, PageHead, Panel, Tabs } from "@/ui/page";
import { PhoneLink } from "@/ui/phone-link";

export const metadata: Metadata = { title: "Questions" };

export default async function QuestionsPage({ searchParams }: PageProps<"/office/questions">) {
  const { db, actor } = await staffPage("questions");
  const view = one((await searchParams).view) === "answered" ? "answered" : "open";
  const list = await listQuestions(db, actor, view);
  return (
    <>
      <PageHead title="Questions" note="From parents and students, sent from their own pages." />
      <Tabs label="Questions" items={[{ href: "/office/questions", label: "To answer", active: view === "open" }, { href: "/office/questions?view=answered", label: "Answered", active: view === "answered" }]} />
      {list.length === 0 && <Panel><Empty title={view === "open" ? "Nothing to answer" : "No answers yet"} /></Panel>}
      <ul className="grid max-w-3xl gap-3">
        {list.map((item) => (
          <li key={item.id} className="rounded-panel border border-line bg-sheet p-4 sm:p-5">
            <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1"><span className="font-semibold">{item.askedBy}</span>{item.askerPhone && <PhoneLink phone={item.askerPhone} />}<Badge tone={item.about === "complaint" ? "bad" : "calm"}>{TOPIC_NAMES[item.about]}</Badge></p>
            <p className="mt-0.5 text-sm text-soft">About <Link href={`/office/students/${item.studentId}`} className="underline decoration-line-strong underline-offset-3 hover:text-ink">{item.studentName}</Link>, {formatDate(item.createdOn)}</p>
            <p className="mt-3 whitespace-pre-line">{item.body}</p>
            {item.repliedOn ? (
              <div className="mt-4 border-t border-line pt-3">
                <p className="text-sm text-soft">{item.repliedBy ?? "The office"}, {formatDate(item.repliedOn)}</p>
                <p className="mt-1 whitespace-pre-line">{item.reply}</p>
              </div>
            ) : (
              <Form action={answer} send={{ id: item.id }} className="mt-4 grid gap-3 border-t border-line pt-4">
                <FormError />
                <TextArea name="reply" label="Your answer" rows={2} />
                <Submit className="justify-self-start">Send answer</Submit>
              </Form>
            )}
          </li>
        ))}
      </ul>
      <ListEnd shown={list.length} limit={LIST_LIMIT} />
    </>
  );
}
