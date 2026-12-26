import { formatDate } from "@/lib/dates";
import { METHOD_NAMES } from "@/lib/labels";
import { formatRupees, rupeesInWords } from "@/lib/money";
import { formatPhone } from "@/lib/phone";
import type { getReceipt } from "./service";

type Props = { receipt: Awaited<ReturnType<typeof getReceipt>>; academy: { name: string; phone: string; feePolicy: string }; balancePaise: number | null; today: string };

/** One page of paper, the same for the office and the family. */
export function Receipt({ receipt, academy, balancePaise, today }: Props) {
  const { branch, gst } = receipt;
  const place = [branch.name, branch.area, branch.city].filter(Boolean).join(", ");
  const phone = branch.phone || academy.phone;
  const lines: [string, string | null][] = [
    ["Received from", receipt.parentName], ["For", `${receipt.studentName}, ${receipt.classLevel}`], ["Admission number", receipt.admissionNo], ["Course", receipt.title],
    ["Paid by", [METHOD_NAMES[receipt.method], receipt.reference].filter(Boolean).join(", ")], ["Taken by", receipt.takenBy],
  ];
  return (
    <article className="max-w-2xl rounded-panel border border-line bg-sheet p-6 sm:p-8 print:max-w-none print:border-0 print:p-0">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-ink pb-4">
        <div>
          <p className="text-xl font-semibold tracking-[-0.02em]">{academy.name}</p>
          <p className="text-soft">{place}</p>
          {phone && <p className="text-soft">{/^\d{10}$/.test(phone) ? formatPhone(phone) : phone}</p>}
          {receipt.gstin && <p className="text-soft">GSTIN {receipt.gstin}</p>}
        </div>
        <div className="sm:text-right">
          <p className="font-semibold">Fee receipt</p>
          <p className="tabular-nums">{receipt.receiptNo}</p>
          <p className="text-soft">{formatDate(receipt.receivedOn)}</p>
        </div>
      </header>
      {receipt.cancelledOn && <p className="mt-4 rounded-control bg-bad-wash px-3.5 py-2.5 font-medium text-bad">Cancelled on {formatDate(receipt.cancelledOn)}: {receipt.cancelReason}</p>}
      <dl className="mt-5 grid gap-y-2">
        {lines.filter(([, value]) => value).map(([name, value]) => (
          <div key={name} className="grid grid-cols-[9.5rem_1fr] gap-3"><dt className="text-soft">{name}</dt><dd className="min-w-0 break-words">{value}</dd></div>
        ))}
      </dl>
      <div className="mt-6 rounded-control bg-paper px-5 py-4 print:border print:border-ink">
        <p className="text-[28px] leading-9 font-semibold tracking-[-0.02em] tabular-nums">{formatRupees(receipt.amountPaise)}</p>
        <p className="text-soft">{rupeesInWords(receipt.amountPaise)}</p>
      </div>
      {gst && (
        <dl className="mt-5 grid max-w-sm gap-y-1.5 text-sm">
          {([["Fee before GST", gst.taxablePaise], ["CGST 9%", gst.cgstPaise], ["SGST 9%", gst.sgstPaise]] as const).map(([name, paise]) => (
            <div key={name} className="flex justify-between gap-4"><dt className="text-soft">{name}</dt><dd className="tabular-nums">{formatRupees(paise)}</dd></div>
          ))}
        </dl>
      )}
      {!receipt.cancelledOn && balancePaise !== null && <p className="mt-5">{balancePaise > 0 ? <>On {formatDate(today)}, <span className="font-semibold">{formatRupees(balancePaise)}</span> is left for {receipt.title}.</> : `${receipt.title} is fully paid.`}</p>}
      {academy.feePolicy && <p className="mt-5 border-t border-line pt-4 text-sm whitespace-pre-line text-soft">{academy.feePolicy}</p>}
    </article>
  );
}
