import type {
  AttendanceMark, Audience, ChargeKind, DocumentKind, EnquirySource, EnquiryStatus, MessageKind, PaymentMethod, Role,
} from "@/db/schema";

/* The words people see for the values the database keeps. */

export type Tone = "good" | "due" | "bad" | "pen" | "calm";

export const ROLE_NAMES: Record<Role, string> = {
  owner: "Owner", manager: "Manager", counsellor: "Counsellor", accountant: "Accountant", teacher: "Teacher", parent: "Parent", student: "Student",
};
export const SOURCE_NAMES: Record<EnquirySource, string> = {
  website: "Website", "walk-in": "Walk-in", phone: "Phone call", referral: "Referral", social: "Social media", other: "Other",
};
export const METHOD_NAMES: Record<PaymentMethod, string> = { cash: "Cash", upi: "UPI", cheque: "Cheque", card: "Card", bank: "Bank transfer" };
export const CHARGE_NAMES: Record<ChargeKind, string> = { late: "Late fee", books: "Books", exam: "Exam fee", other: "Other charge" };
export const chargeName = (charge: { kind: ChargeKind; note: string }) => (charge.note ? `${CHARGE_NAMES[charge.kind]}: ${charge.note}` : CHARGE_NAMES[charge.kind]);
export const DOCUMENT_NAMES: Record<DocumentKind, string> = { photo: "Photo", id: "ID proof", marksheet: "Last marksheet", address: "Address proof" };
export const AUDIENCE_NAMES: Record<Audience, string> = { everyone: "Everyone", staff: "Staff", families: "Families" };
export const MESSAGE_NAMES: Record<MessageKind, string> = { absent: "Absence", fee: "Fee", receipt: "Receipt" };
export const TOPIC_NAMES = { fees: "Fees", classes: "Classes", marks: "Marks", complaint: "Complaint", other: "Something else" } as const;
export type QuestionTopic = keyof typeof TOPIC_NAMES;

export const STATUS: Record<EnquiryStatus, { label: string; tone: Tone }> = {
  new: { label: "New", tone: "pen" }, contacted: { label: "Called", tone: "calm" }, demo: { label: "Demo class", tone: "due" },
  joined: { label: "Joined", tone: "good" }, lost: { label: "Not joining", tone: "calm" },
};
export const MARK_NAMES: Record<AttendanceMark, string> = { present: "Present", late: "Late", absent: "Absent", leave: "Leave" };
export const MARK_TONES: Record<AttendanceMark, Tone> = { present: "good", late: "due", absent: "bad", leave: "calm" };

/** For a list to pick from. */
export const options = <T extends string>(names: Record<T, string>) => Object.entries<string>(names).map(([value, label]) => ({ value, label }));

/** "1 student", "4 students". */
export const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-IN")} ${n === 1 ? one : many}`;
