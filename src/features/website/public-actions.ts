"use server";

import { getDb } from "@/db/client";
import { todayInIndia } from "@/lib/dates";
import { maybeId, needed, words } from "@/lib/forms";
import { formatPhone, normalisePhone } from "@/lib/phone";
import { openAction } from "@/server/action";
import { bookDemo } from "./booking";

export const bookDemoClass = openAction(
  {
    studentName: needed("Write the student's name.", 80), classLevel: needed("Write the class, like Class 10.", 40), parentName: words(80),
    phone: needed("Write a mobile number.", 20), courseId: maybeId, branchId: maybeId, message: words(500), website: words(200),
  },
  async (input) => {
    await bookDemo(await getDb(), input, todayInIndia());
    // A program caught by the hidden field reads the same words, even when its number makes no sense.
    const number = normalisePhone(input.phone) ?? input.phone;
    return { done: `Request sent. The office will call you on ${formatPhone(number)} to fix a day.` };
  },
);
