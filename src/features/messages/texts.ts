import { formatDate, formatDayShort, formatTime } from "@/lib/dates";
import { formatRupees } from "@/lib/money";

/* The words parents get on WhatsApp. Plain, polite, and never naming another child. */

type Academy = { name: string; phone: string };
type To = { parent: string; student: string };

const call = (academy: Academy) => (academy.phone ? `please call us on ${academy.phone}` : "please tell the office");
const sign = (academy: Academy) => academy.name;

export const absentText = (academy: Academy, c: { subject: string; date: string; startTime: string }) => (to: To) =>
  `Namaste ${to.parent} ji, ${to.student} was absent from ${c.subject} on ${formatDayShort(c.date)} at ${formatTime(c.startTime)}. If this is wrong, ${call(academy)}. ${sign(academy)}`;

export const absentFixedText = (academy: Academy, c: { subject: string; date: string }) => (to: To) =>
  `Namaste ${to.parent} ji, a correction: ${to.student} was in ${c.subject} on ${formatDayShort(c.date)}. Please ignore our earlier message. Sorry for the worry. ${sign(academy)}`;

/** Names the course, because the family may still owe money for another one. */
export const receiptText = (academy: Academy, p: { course: string; amountPaise: number; receiptNo: string; receivedOn: string; balancePaise: number }) => (to: To) =>
  `Namaste ${to.parent} ji, we received ${formatRupees(p.amountPaise)} for ${to.student} on ${formatDate(p.receivedOn)}. Receipt ${p.receiptNo}. ${p.balancePaise > 0 ? `${formatRupees(p.balancePaise)} is left for ${p.course}.` : `${p.course} is fully paid.`} Thank you. ${sign(academy)}`;

export const receiptCancelledText = (academy: Academy, p: { amountPaise: number; receiptNo: string; reason: string }) => (to: To) =>
  `Namaste ${to.parent} ji, receipt ${p.receiptNo} for ${formatRupees(p.amountPaise)} (${to.student}) was cancelled: ${p.reason}. If you don't agree, ${call(academy)}. ${sign(academy)}`;

export const feeText = (academy: Academy, f: { amountPaise: number; dueOn: string }, today: string) => (to: To) => {
  const when = f.dueOn > today ? `is due on ${formatDate(f.dueOn)}` : f.dueOn === today ? "is due today" : `was due on ${formatDate(f.dueOn)}`;
  const close = f.dueOn < today ? `If you have already paid, ${call(academy)}.` : "";
  return `Namaste ${to.parent} ji, ${to.student}'s fee of ${formatRupees(f.amountPaise)} ${when}. ${close} ${sign(academy)}`.replace(/\s+/g, " ");
};

type Logins = { parent: string; phone: string; parentPassword: string | null; student: string; admissionNo: string; studentPassword: string; site: string };

/** One-time passwords are shown once and never kept, so this is only written in the browser. */
export const loginText = (academy: Academy, to: Logins) => [
  `Namaste ${to.parent} ji, ${to.student} now studies at ${academy.name} (${to.admissionNo}). See attendance, marks and fees at ${to.site}/login`,
  to.parentPassword ? `Your sign-in: ${to.phone}\nPassword: ${to.parentPassword}` : `Your sign-in: ${to.phone}, with the password you already use`,
  `${to.student}'s sign-in: ${to.admissionNo}\nPassword: ${to.studentPassword}`,
  to.parentPassword ? "You'll each choose your own password the first time." : `${to.student} will choose a new password the first time.`,
].join("\n\n");

export const enquiryText = (academy: Academy, writer: string, ask: { parent: string; student: string; about: string }) =>
  `Namaste${ask.parent ? ` ${ask.parent} ji` : ""}, this is ${writer} from ${academy.name}. Thank you for asking about ${ask.about} for ${ask.student}. When is a good time to call you?`;

/** Opens WhatsApp on that number with the text ready to send. */
export const whatsappLink = (phone: string, text: string) => `https://wa.me/91${phone}?text=${encodeURIComponent(text)}`;
