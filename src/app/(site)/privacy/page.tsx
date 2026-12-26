import type { Metadata } from "next";
import { Frame } from "@/features/website/frame";
import { readSite } from "@/features/website/load";
import { Part, Reading } from "@/features/website/reading";
import { SESSION_DAYS } from "@/lib/auth/service";

export const metadata: Metadata = { title: "Privacy" };

/** Says what the system really does. Whoever changes what is stored, shown or removed changes this page too. */
export default async function PrivacyPage() {
  const site = await readSite();
  return (
    <Frame page="/privacy">
      <Reading title="Privacy" intro={`What ${site.name} writes down about your family, who can read it, and how to have it removed.`}>
        <Part title="When you book a demo class">
          <p>Your child&apos;s name and class, your name and mobile number, the course and branch you pick, and your message if you write one. The office uses them only to call you about classes.</p>
        </Part>
        <Part title="When your child joins">
          <p>The office adds your child&apos;s school, date of birth, phone and address, and the names and numbers of the parents. After that the system keeps attendance, marks, fees, receipts and your questions to the office. Of papers such as a marksheet it notes only that they were handed in.</p>
        </Part>
        <Part title="Who can read it">
          <p>You and your child, after signing in. The owner of the academy and the office of your branch. The teachers of your child&apos;s batches see the name, attendance and marks, but no phone number, address or fees.</p>
          <p>No other family sees anything about your child. A result appears on this website only after the student has agreed to it.</p>
        </Part>
        <Part title="Messages on WhatsApp">
          <p>The office writes to you about absences, fees and receipts only if you agreed to it at admission. Tell the office when you want it to stop.</p>
        </Part>
        <Part title="Copies, corrections and removal">
          <p>Ask the office for a copy of what is kept, or to correct a mistake. The owner can remove your details: right away if your child never joined, and otherwise once your child has left and the fees are settled.</p>
          <p>Names, numbers, addresses and messages are then deleted. Receipts stay, because the academy has to keep its accounts, and so do attendance and marks. None of them carries a name any more.</p>
        </Part>
        <Part title="Cookies">
          <p>Reading this website sets no cookies, and nothing here follows you to other websites. Signing in sets one cookie. It keeps you signed in for {SESSION_DAYS} days, or until you sign out.</p>
        </Part>
      </Reading>
    </Frame>
  );
}
