"use server";

import { needed, whole, maybeWhole, words } from "@/lib/forms";
import { action } from "@/server/action";
import { saveSettings } from "./service";

export const editAcademy = action({
  name: needed("Write the academy's name.", 80), code: needed("Use 2 to 6 letters.", 6), headline: words(120), about: words(1500),
  phone: words(40), whatsapp: words(20), email: words(120), officeHours: words(120), upiId: words(80), gstin: words(15),
  reminderDays: (days) => days.map(Number), refundWithinDays: whole("Write a number of days from 1 to 30.", 1, 30), minimumAge: maybeWhole(3, 25), feePolicy: words(6000),
}, async (input, { db, actor }) => {
  await saveSettings(db, actor, input);
});
