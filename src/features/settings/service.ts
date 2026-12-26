import type { Db } from "@/db/client";
import { settings } from "@/db/schema";
import { recordChange } from "@/features/changes";
import { UserError } from "@/lib/errors";
import { requirePermission, type Actor } from "@/lib/permissions";
import { FULL_NUMBER, isFullNumber, normalisePhone } from "@/lib/phone";

export type Settings = typeof settings.$inferSelect;
export type SettingsDetails = Omit<Settings, "id" | "remindersWrittenOn" | "isSample">;

export async function getSettings(db: Db): Promise<Settings> {
  const [row] = await db.select().from(settings);
  if (row) return row;
  await db.insert(settings).values({}).onConflictDoNothing();
  return (await db.select().from(settings))[0];
}

export async function saveSettings(db: Db, actor: Actor, input: SettingsDetails) {
  requirePermission(actor, "setup");
  const values = {
    ...input,
    name: input.name.trim(), code: input.code.trim().toUpperCase(), phone: input.phone.trim(), email: input.email.trim(), upiId: input.upiId.trim(), gstin: input.gstin.trim().toUpperCase(),
    reminderDays: [...new Set(input.reminderDays)].sort((a, b) => a - b),
  };
  if (!values.name) throw new UserError("Write the academy's name.", "name");
  if (!/^[A-Z]{2,6}$/.test(values.code)) throw new UserError("Use 2 to 6 letters.", "code");
  if (values.phone && !isFullNumber(values.phone)) throw new UserError(FULL_NUMBER, "phone");
  if (values.email && !/^\S+@\S+\.\S+$/.test(values.email)) throw new UserError("An email address looks like name@example.com.", "email");
  if (values.upiId && !/^[\w.-]{2,}@[a-z][a-z0-9]+$/i.test(values.upiId)) throw new UserError("A UPI ID looks like name@bank.", "upiId");
  if (values.gstin && !/^\d{2}[A-Z0-9]{13}$/.test(values.gstin)) throw new UserError("A GST number has 15 letters and digits.", "gstin");
  if (values.whatsapp.trim()) {
    const whatsapp = normalisePhone(values.whatsapp);
    if (!whatsapp) throw new UserError("Write a 10-digit mobile number.", "whatsapp");
    values.whatsapp = whatsapp;
  }
  if (values.reminderDays.some((day) => !Number.isInteger(day) || day < -30 || day > 60)) throw new UserError("Write days from -30 to 60, like -3, 0, 3, 7.", "reminderDays");
  if (!(values.refundWithinDays >= 1 && values.refundWithinDays <= 30)) throw new UserError("Write a number of days from 1 to 30.", "refundWithinDays");
  if (values.minimumAge !== null && !(values.minimumAge >= 3 && values.minimumAge <= 25)) throw new UserError("Write an age from 3 to 25, or leave it empty.", "minimumAge");
  await getSettings(db);
  await db.update(settings).set(values);
  await recordChange(db, actor, "edited settings", "settings", 1);
}
