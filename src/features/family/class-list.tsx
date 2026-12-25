import type { DayClass } from "@/features/timetable/service";
import { formatTime } from "@/lib/dates";
import { cn } from "@/ui/cn";
import { Badge } from "@/ui/page";

/** One day of a child's classes. */
export function ClassList({ list }: { list: DayClass[] }) {
  return (
    <ul>
      {list.map((day) => {
        const off = day.status === "cancelled";
        return (
          <li key={day.key} className="flex items-start gap-4 border-t border-line px-4 py-3.5 first:border-t-0 sm:px-5">
            <p className="w-19 shrink-0 tabular-nums"><span className={cn("font-medium", off && "line-through")}>{formatTime(day.startTime)}</span><span className="block text-sm text-soft">{formatTime(day.endTime)}</span></p>
            <div className="min-w-0 flex-1">
              <p className={cn("font-medium", off && "line-through")}>{day.subjectName}</p>
              <p className="text-sm text-soft">{[day.teacherName, day.roomName].filter(Boolean).join(", ")}</p>
              {off && day.cancelReason && <p className="mt-1 text-sm">{day.cancelReason}</p>}
            </div>
            {off ? <Badge tone="bad">Cancelled</Badge> : day.extra && <Badge tone="pen">Extra class</Badge>}
          </li>
        );
      })}
    </ul>
  );
}
