import type { Admission } from "@/features/students/admission";
import type { Academy } from "./academy";

let phone = 7_000_000_000;
export const today = "2026-12-25";

export const form = (a: Academy, values: Partial<Admission> = {}): Admission => ({
  enquiryId: null, name: "Asha Verma", classLevel: "Class 10", school: "City School", dateOfBirth: "2010-05-02", phone: "", address: "Civil Lines",
  parentName: "Sunita Verma", parentPhone: String(++phone), relation: "Mother", dataConsent: true, whatsappConsent: true, documents: ["photo"],
  batchId: a.batch.id, joinedOn: today, discountPaise: 0, discountReason: "", instalments: 4, firstDueOn: today, ...values,
});
