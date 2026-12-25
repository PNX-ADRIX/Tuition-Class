import { formatPhone } from "@/lib/phone";

/** A number to tap. It stays tappable inside a row that opens a page. */
export function PhoneLink({ phone }: { phone: string }) {
  return <a href={`tel:+91${phone}`} className="relative whitespace-nowrap tabular-nums underline decoration-line-strong underline-offset-3 hover:decoration-ink">{formatPhone(phone)}</a>;
}
