import { describe, expect, it } from "vitest";
import { findClashes, type Booking } from "@/features/timetable/clashes";

const booking = (values: Partial<Booking> = {}): Booking => ({
  batchId: 1, batchName: "10-A", teacherId: 11, teacherName: "Ravi", roomId: 21, roomName: "Room 1",
  subjectName: "Maths", startTime: "16:00", endTime: "17:00", ...values,
});

describe("findClashes", () => {
  it("lets one class start when another ends", () => {
    expect(findClashes(booking({ startTime: "17:00", endTime: "18:00" }), [booking()])).toEqual([]);
  });
  it("names the class a teacher is already in", () => {
    const clash = findClashes(booking({ batchId: 2, batchName: "9-B", roomId: 22, startTime: "16:30", endTime: "17:30" }), [booking()]);
    expect(clash).toEqual(["Ravi teaches 10-A Maths from 4:00 pm to 5:00 pm."]);
  });
  it("names the class already in the room", () => {
    const clash = findClashes(booking({ batchId: 2, teacherId: 12, startTime: "16:30", endTime: "17:30" }), [booking()]);
    expect(clash).toEqual(["Room 1 is used by 10-A Maths from 4:00 pm to 5:00 pm."]);
  });
  it("says when the batch itself is busy", () => {
    const clash = findClashes(booking({ teacherId: 12, roomId: 22, startTime: "16:59", endTime: "18:00" }), [booking()]);
    expect(clash).toEqual(["10-A already has Maths from 4:00 pm to 5:00 pm."]);
  });
  it("allows two batches to sit together: same teacher, room and times", () => {
    expect(findClashes(booking({ batchId: 2, batchName: "10-B" }), [booking()])).toEqual([]);
  });
  it("doesn't count two classes without a room as sharing one", () => {
    expect(findClashes(booking({ batchId: 2, teacherId: 12, roomId: null }), [booking({ roomId: null })])).toEqual([]);
  });
});
