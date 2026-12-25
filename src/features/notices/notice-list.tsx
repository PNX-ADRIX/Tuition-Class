import { formatDate } from "@/lib/dates";
import { AUDIENCE_NAMES } from "@/lib/labels";
import { ActionButton } from "@/ui/form";
import { Empty, Panel } from "@/ui/page";
import { Popup } from "@/ui/popup";
import { remove } from "./actions";
import type { noticesFor } from "./service";

/** The same list for the office and for families, who only see the words and the date. */
export function NoticeList({ list, office = false }: { list: Awaited<ReturnType<typeof noticesFor>>; office?: boolean }) {
  if (list.length === 0) return <Panel><Empty title="No notices yet" /></Panel>;
  return (
    <ul className="grid max-w-3xl gap-3">
      {list.map((notice) => (
        <li key={notice.id} className="rounded-panel border border-line bg-sheet p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
            <div>
              <h2 className="text-[17px] leading-snug font-semibold">{notice.title}</h2>
              <p className="mt-0.5 text-sm text-soft">
                {formatDate(notice.createdOn)}{office && `, for ${notice.batchName ?? `${AUDIENCE_NAMES[notice.audience].toLowerCase()} in ${notice.branchName ?? "every branch"}`}${notice.author ? `, by ${notice.author}` : ""}`}
              </p>
            </div>
            {notice.canRemove && (
              <Popup label="Remove" title={`Remove “${notice.title}”?`} look="danger" size="sm">
                <p className="mb-5 text-soft">Nobody will see it any more.</p>
                <ActionButton action={remove} send={{ id: notice.id }} look="danger">Remove notice</ActionButton>
              </Popup>
            )}
          </div>
          <p className="mt-3 max-w-prose whitespace-pre-line">{notice.body}</p>
        </li>
      ))}
    </ul>
  );
}
