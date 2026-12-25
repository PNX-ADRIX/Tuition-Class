/** Money is kept as whole paise everywhere. Only these functions turn it into text or back. */

const rupees = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

export function formatRupees(paise: number): string {
  const sign = paise < 0 ? "−" : "";
  const whole = Math.floor(Math.abs(paise) / 100);
  const rest = Math.abs(paise) % 100;
  const tail = rest === 0 ? "" : `.${String(rest).padStart(2, "0")}`;
  return `${sign}₹${rupees.format(whole)}${tail}`;
}

/** Reads "12,500", "₹1,500.50" or "Rs. 900". Anything else is null, never a guess. */
export function parseRupees(text: string): number | null {
  const cleaned = text.trim().replace(/^(₹|rs\.?|inr)\s*/i, "").replace(/,/g, "");
  const match = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(cleaned);
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0") || 0);
}

/** Splits an amount into equal whole-rupee parts. The first part takes what's left over. */
export function splitEvenly(paise: number, parts: number): number[] {
  if (!Number.isInteger(parts) || parts < 1) throw new RangeError("parts must be 1 or more");
  const share = Math.floor(paise / parts / 100) * 100;
  return Array.from({ length: parts }, (_, i) => (i === 0 ? paise - share * (parts - 1) : share));
}
