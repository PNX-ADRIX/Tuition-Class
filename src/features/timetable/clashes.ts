import { formatDate, formatTime, overlaps } from "@/lib/dates";

export type Booking = {
  batchId: number; batchName: string; subjectName: string;
  teacherId: number; teacherName: string;
  roomId: number | null; roomName: string | null;
  startTime: string; endTime: string;
  /** Set when a weekly class meets this one on a single date, so the message can name it. */
  onlyOn?: string;
};

/**
  Compares a class with the others at that time and says what's in the way.
  Two batches may sit together: same teacher, same room, same start and end.
*/
export function findClashes<T extends Booking>(wanted: Booking, others: T[], maySitTogether: (other: T) => boolean = () => true): string[] {
  const found: string[] = [];
  for (const other of others) {
    if (!overlaps(wanted.startTime, wanted.endTime, other.startTime, other.endTime)) continue;
    const time = `${other.onlyOn ? `on ${formatDate(other.onlyOn)} ` : ""}from ${formatTime(other.startTime)} to ${formatTime(other.endTime)}.`;
    if (wanted.batchId === other.batchId) {
      found.push(`${other.batchName} already has ${other.subjectName} ${time}`);
      continue;
    }
    const sameTeacher = wanted.teacherId === other.teacherId;
    const sameRoom = wanted.roomId !== null && wanted.roomId === other.roomId;
    const together = sameTeacher && sameRoom && wanted.startTime === other.startTime && wanted.endTime === other.endTime && maySitTogether(other);
    if (together) continue;
    if (sameTeacher) found.push(`${other.teacherName} teaches ${other.batchName} ${other.subjectName} ${time}`);
    if (sameRoom) found.push(`${other.roomName} is used by ${other.batchName} ${other.subjectName} ${time}`);
  }
  return found;
}
