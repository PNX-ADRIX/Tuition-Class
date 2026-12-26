import type { PublicSite } from "./public";

/** What parents ask before they join. Every answer describes what the system and the office really do. */
export function questions(site: PublicSite): { question: string; answer: string }[] {
  return [
    {
      question: "What happens in a demo class?",
      answer: "Your child joins the batch for one class, with its usual teacher and students. The office calls you first, and you agree the day together.",
    },
    {
      question: "How do I pay the fees?",
      answer: `At the office, by cash, UPI, card, cheque or bank transfer. ${site.paysByUpi ? "You can also pay by UPI from your phone and send us the reference number. The receipt appears once the office has seen the money. " : ""}The dates are agreed at admission and stay on your child's page.`,
    },
    {
      question: "What if my child leaves in the middle of the course?",
      answer: `You pay for the days until then. Tell the office the last day, and what you paid beyond it comes back within ${site.refundWithinDays} days.`,
    },
    {
      question: "How do I sign in?",
      answer: "With your mobile number and the password you get at admission, which you change the first time. All your children here show under one sign-in. Your child can sign in too, with the admission number.",
    },
    ...(site.minimumAge === null ? [] : [{ question: "How old must my child be?", answer: `At least ${site.minimumAge} on the day they join.` }]),
    {
      question: "Who can see my child's marks and details?",
      answer: "You, your child, the academy's office and the teachers of your child's batches. No other family can. You can ask the office for a copy, or for the record to be removed.",
    },
  ];
}
