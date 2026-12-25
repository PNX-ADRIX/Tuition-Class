import Link from "next/link";
import type { ReactNode } from "react";

export type Bar = { key: string | number; label: ReactNode; value: number; shown: ReactNode; note?: ReactNode; href?: string; limit?: number };

/**
  Amounts side by side: a name, a bar and the figure on each line, so nothing has to be read off an axis.
  With a `limit` the bar fills a track, such as seats taken out of all seats.
*/
export function Bars({ label, rows, heads }: { label: string; rows: Bar[]; heads: [string, string] }) {
  const top = Math.max(1, ...rows.map((row) => row.value));
  return (
    <table className="w-full text-[15px]" aria-label={label}>
      <thead className="sr-only"><tr><th scope="col">{heads[0]}</th><td /><th scope="col">{heads[1]}</th></tr></thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.key} className="group">
            <th scope="row" className="w-px py-1.5 pr-4 text-left font-normal whitespace-nowrap">
              {row.href ? <Link href={row.href} className="underline-offset-3 hover:underline">{row.label}</Link> : row.label}
            </th>
            <td className="py-1.5">
              <div className={row.limit ? "h-2.5 rounded-r-[4px] bg-pen-wash" : "h-2.5"}>
                {row.value > 0 && <div className="h-full min-w-1 rounded-r-[4px] bg-pen transition-colors group-hover:bg-pen-dark" style={{ width: `${Math.min(1, row.value / (row.limit ?? top)) * 100}%` }} />}
              </div>
            </td>
            <td className="w-px py-1.5 pl-4 text-right whitespace-nowrap tabular-nums"><span className="font-medium">{row.shown}</span>{row.note && <span className="text-soft"> {row.note}</span>}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
