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

const SMALL = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const UNITS: [number, string][] = [[1_00_00_000, "crore"], [1_00_000, "lakh"], [1_000, "thousand"], [100, "hundred"]];

function inWords(n: number): string {
  if (n < 20) return SMALL[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? `-${SMALL[n % 10]}` : "");
  const [size, name] = UNITS.find(([unit]) => n >= unit)!;
  return `${inWords(Math.floor(n / size))} ${name}${n % size ? ` ${inWords(n % size)}` : ""}`;
}

/** "Rupees one lakh twenty thousand only", for receipts. */
export function rupeesInWords(paise: number): string {
  const rest = paise % 100;
  return `Rupees ${inWords(Math.floor(paise / 100))}${rest ? ` and paise ${inWords(rest)}` : ""} only`;
}
