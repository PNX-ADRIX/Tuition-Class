import type { Metadata } from "next";
import { ask } from "@/features/questions/actions";
import { questionsFor } from "@/features/questions/service";
import { formatDate } from "@/lib/dates";
import { options, TOPIC_NAMES } from "@/lib/labels";
import { familyPage } from "@/server/family";
import { ChoiceField, TextArea } from "@/ui/fields";
import { Form, FormError, Submit } from "@/ui/form";
import { Badge, PageHead, Panel } from "@/ui/page";

export const metadata: Metadata = { title: "Ask the office" };

export default async function AskTheOffice({ params }: PageProps<"/home/[child]/ask">) {
  const { db, actor, child } = await familyPage((await params).child);
  const list = await questionsFor(db, actor, child.id);
  return (
    <>
      <PageHead title="Ask the office" note={`About ${child.name}. The answer appears on this page.`} />
      <div className="grid gap-5">
        <Panel>
          <Form action={ask} send={{ studentId: child.id }} className="grid gap-4">
            <FormError />
            <ChoiceField name="about" label="About" options={options(TOPIC_NAMES)} />
            <TextArea name="body" label="Your question" rows={4} />
            <Submit className="justify-self-start max-sm:w-full">Send question</Submit>
          </Form>
        </Panel>
        {list.map((question) => (
          <article key={question.id} className="rounded-panel border border-line bg-sheet p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-soft">
              <p>{TOPIC_NAMES[question.about as keyof typeof TOPIC_NAMES]}, {formatDate(question.createdOn)}, {question.askedBy}</p>
              {!question.reply && <Badge tone="due">Waiting</Badge>}
            </div>
            <p className="mt-2 max-w-prose whitespace-pre-line">{question.body}</p>
            {question.reply && (
              <div className="mt-4 border-l-2 border-pen pl-4">
                <p className="max-w-prose whitespace-pre-line">{question.reply}</p>
                <p className="mt-1 text-sm text-soft">{[question.repliedBy, question.repliedOn && formatDate(question.repliedOn)].filter(Boolean).join(", ")}</p>
              </div>
            )}
          </article>
        ))}
      </div>
    </>
  );
}
