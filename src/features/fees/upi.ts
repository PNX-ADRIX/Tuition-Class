/** Payment apps and people write the number in groups. Kept as bare letters and digits, one payment can't make two receipts. */
export const upiReference = (typed: string): string => typed.replace(/[^a-z0-9]/gi, "").toUpperCase();

/** The parent's UPI app opens with the academy, the amount and a note filled in. */
export function upiLink(academy: { upiId: string; name: string }, pay: { amountPaise: number; note: string }): string {
  const fields = { pa: academy.upiId, pn: academy.name, am: (pay.amountPaise / 100).toFixed(2), cu: "INR", tn: pay.note };
  // Some UPI apps don't read "+" as a space or "%40" as "@".
  return `upi://pay?${Object.entries(fields).map(([name, value]) => `${name}=${encodeURIComponent(value).replace("%40", "@")}`).join("&")}`;
}
