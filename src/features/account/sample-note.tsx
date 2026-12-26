import { isDemo } from "@/db/client";

/** On every page of the signed-in system while the made-up academy is loaded. */
export function SampleNote() {
  return (
    <p className="no-print bg-due-wash px-4 py-2 text-center text-sm text-due">
      Sample academy: every name and amount is made up, and WhatsApp and UPI links are off.
      {isDemo() && " No database is connected yet, so nothing you save here is kept."}
    </p>
  );
}
