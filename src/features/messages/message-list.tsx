import Link from "next/link";
import { formatDate, todayInIndia } from "@/lib/dates";
import { MESSAGE_NAMES } from "@/lib/labels";
import { ActionButton } from "@/ui/form";
import { Badge } from "@/ui/page";
import { PhoneLink } from "@/ui/phone-link";
import { skip } from "./actions";
import type { listMessages } from "./service";
import { SendMessage } from "./whatsapp";

export function MessageList({ list, off, mayOpen }: { list: Awaited<ReturnType<typeof listMessages>>; off: boolean; mayOpen: boolean }) {
  return (
    <ul className="grid gap-3">
      {list.map((message) => (
        <li key={message.id} className="grid gap-3 rounded-panel border border-line bg-sheet p-4 sm:grid-cols-[1fr_auto] sm:gap-6 sm:p-5">
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1"><span className="font-semibold">{message.toName}</span><PhoneLink phone={message.toPhone} /><Badge tone={message.kind === "absent" ? "bad" : message.kind === "fee" ? "due" : "good"}>{MESSAGE_NAMES[message.kind]}</Badge></p>
            <p className="mt-2 max-w-prose">{message.body}</p>
            <p className="mt-2 text-sm text-soft">
              For {mayOpen ? <Link href={`/office/students/${message.studentId}`} className="underline decoration-line-strong underline-offset-3 hover:text-ink">{message.studentName}</Link> : message.studentName}, {message.sentAt ? `sent on ${formatDate(todayInIndia(message.sentAt))}` : `written on ${formatDate(message.createdOn)}`}
            </p>
          </div>
          {!message.sentAt && (
            <div className="flex flex-wrap items-start gap-2 sm:flex-col sm:items-stretch">
              <SendMessage message={message} off={off} size="sm">Send</SendMessage>
              <ActionButton action={skip} send={{ id: message.id }} look="plain" size="sm">Skip</ActionButton>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
