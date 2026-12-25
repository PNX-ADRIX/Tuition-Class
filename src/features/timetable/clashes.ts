import { formatTime, overlaps } from "@/lib/dates";

export type Booking = {
  batchId: number; batchName: string; subjectName: string;
  teacherId: number; teacherName: string;
  roomId: number | null; roomName: string | null;
  startTime: string; endTime: string;
};

/**
  Compares a class with the others at that time and says what's in the way.
  Two batches may sit together: same teacher, same room, same start and end.
*/
export function findClashes(wanted: Booking, others: Booking[]): string[] {
  const found: string[] = [];
  for (const other of others) {
    if (!overlaps(wanted.startTime, wanted.endTime, other.startTime, other.endTime)) continue;
    const time = `from ${formatTime(other.startTime)} to ${formatTime(other.endTime)}.`;
    if (wanted.batchId === other.batchId) {
      found.push(`${other.batchName} already has ${other.subjectName} ${time}`);
      continue;
    }
    const sameTeacher = wanted.teacherId === other.teacherId;
    const sameRoom = wanted.roomId !== null && wanted.roomId === other.roomId;
    const together = sameTeacher && sameRoom && wanted.startTime === other.startTime && wanted.endTime === other.endTime;
    if (together) continue;
    if (sameTeacher) found.push(`${other.teacherName} teaches ${other.batchName} ${other.subjectName} ${time}`);
    if (sameRoom) found.push(`${other.roomName} is used by ${other.batchName} ${other.subjectName} ${time}`);
  }
  return found;
}
