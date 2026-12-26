/** Every way of typing an Indian mobile number becomes the same ten digits, or null. */
export function normalisePhone(text: string): string | null {
  if (/[a-z]/i.test(text)) return null;
  let digits = text.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
}

/** The digits to search for, without the country code or the 0 in front that stored numbers don't have. */
export function phoneDigits(text: string): string {
  const digits = text.replace(/\D/g, "");
  // Typed without a +, "91" can also be how a number starts.
  if (digits.startsWith("91") && (digits.length > 10 || /^\D*\+/.test(text))) return digits.slice(2);
  return digits.replace(/^0(?=[6-9]\d\d)/, "");
}

/** A mobile number, or a landline with its area code: ten digits. Only toll-free numbers are longer. */
export function isFullNumber(text: string): boolean {
  const digits = text.replace(/[\s()-]/g, "").replace(/^(\+91|91(?=\d{10}))?0?/, "");
  return /^(\d{10}|18[06]0\d{6,8})$/.test(digits);
}
export const FULL_NUMBER = "Write the full number, with the area code for a landline.";

export function formatPhone(phone: string): string {
  return `${phone.slice(0, 5)} ${phone.slice(5)}`;
}
