import { can, type Actor } from "@/lib/permissions";
import { formatDayShort, formatTime } from "@/lib/dates";
import { LinkButton } from "@/ui/button";
import { Badge } from "@/ui/page";
import { Cell, Row, RowLink, Table } from "@/ui/table";
import type { DayClass } from "./service";

export const classHref = (day: Pick<DayClass, "date" | "key">) => `/office/classes/${day.date}/${day.key}`;

/** Whether this person fills in the register of this class. */
export const marksIt = (actor: Actor, day: DayClass) => can(actor, "attendance.mark") && (can(actor, "attendance.anyDay") || day.teacherId === actor.id);

/** The classes of one or more days, with what happened to each. */
export function DayList({ actor, days, now, label, showDate = false }: { actor: Actor; days: DayClass[]; now: { today: string; time: string }; label: string; showDate?: boolean }) {
  return (
    <Table label={label} head={["Time", "Class", "Teacher", "Room", { label: "Attendance", end: true }]}>
      {days.map((day) => {
        const started = day.date < now.today || (day.date === now.today && day.startTime <= now.time);
        return (
          <Row key={`${day.date}${day.key}`}>
            <Cell className="whitespace-nowrap tabular-nums max-md:text-soft">{showDate && <span className="mr-2">{formatDayShort(day.date)}</span>}{formatTime(day.startTime)}</Cell>
            <Cell className="max-md:order-2">
              <RowLink href={classHref(day)}>{day.batchName}</RowLink>
              <span className="block text-soft">{day.subjectName}{day.extra && " · Extra class"}</span>
            </Cell>
            <Cell className="text-soft max-md:order-3">{day.teacherName}{day.roomName && <span className="md:hidden">, {day.roomName}</span>}</Cell>
            <Cell className="text-soft" phone="hide">{day.roomName}</Cell>
            <Cell end side>
              {day.status === "held" && <Badge tone="good">Marked</Badge>}
              {day.status === "cancelled" && <Badge>Cancelled</Badge>}
              {day.status === "planned" && started && (marksIt(actor, day)
                ? <LinkButton href={classHref(day)} size="sm" className="relative">Mark</LinkButton>
                : <Badge tone="due">Not marked</Badge>)}
            </Cell>
          </Row>
        );
      })}
    </Table>
  );
}
