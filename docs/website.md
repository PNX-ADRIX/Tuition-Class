# The public website

One page with what a parent asks before joining, and two small ones: Fees and refunds, and Privacy. Everything on it comes from the system, so the office changes the website by changing its own records. A part with nothing in it isn't shown, and neither is its menu entry.

## What shows, and where it comes from

| Part | Filled in at | Without it |
|---|---|---|
| First line | Set-up, Academy: "First line of the website" | "Coaching for Class 10, 11 and 12", made from the courses |
| Text under it | Counted: the largest batch (up to 40 seats) and the lowest fee | One sentence about the classroom and the phone |
| Next class, and next classes with a free seat | The timetable | Not shown |
| Courses, batches and fees | Courses and fees, "Show on the website". Open seats are counted from today's batch lists | Not shown |
| What parents see: attendance, marks and fees | Drawn, with the names and times of a real batch | An example batch |
| About the academy | Set-up, Academy | Not shown |
| Teachers | Set-up, Website: ticked one by one. Phone numbers never show | Not shown |
| Results | Set-up, Website: only with the date the student agreed | Not shown |
| Book a demo class | Goes to Enquiries, on today's call list | |
| Questions parents ask | `src/features/website/questions.ts`; refund days, lowest age and UPI come from Set-up | |
| Branches, office hours, phone, email, WhatsApp | Set-up, Academy, and Set-up, Branches and rooms | Not shown |

The text about the academy, its teachers and its results share one section, because a small academy has little of each.

While the sample academy is loaded, the page carries a Demo mark, hides phone, email and WhatsApp, and asks search engines to stay away.

## Rules for its words

- Say only what the system knows or the office really does. No promises about marks or ranks, no "limited seats", no rank list.
- One name for each thing: batch, demo class, register, receipt, the office. The main button always says "Book a demo class".
- "You" is the parent, "your child" the student.
- Whoever changes what is stored, shown or removed also changes `privacy/page.tsx` and the questions.

These sentences describe how the academy works. The owner should read them once before the site goes live:

- A demo class means sitting in with the batch, with its usual teacher and students.
- Fees can be paid by cash, UPI, card, cheque or bank transfer, and the instalment dates are agreed at admission.
- Someone who leaves pays for the days until then, and the rest comes back within the refund days.
- The office answers questions in writing on the child's page.

The central guidelines for coaching centres also ask the website for the number of students taught and how many were admitted where they applied. The system can't know the second number, so write both in "About the academy", only with figures the academy can prove.

## Photographs

There are none yet, so the pictures are the parents' own page, drawn in HTML (`pictures.tsx`). The figures in them are examples. Four photographs would help most:

1. The front door of each branch, from across the street.
2. A classroom from the door, with a class in it.
3. A teacher at the board.
4. Students' hands at work, without faces.

Anyone who can be recognised has to agree in writing first, and for a child a parent has to.

## How it is built

- `src/app/(site)/` has the pages and `src/features/website/` the parts. `public.ts` names every field a visitor may read, one by one.
- `public/assets/` is the design kit, used as it came. Our own styles are in `public/site.css` and `public/site-pictures.css`, which load after it.
- Each part is a `section` with one heading. On a computer it fills one screen or two (`--h`), and on a phone it grows with what it holds.
- The menu, the two moving parts (the parents' page and "Write to the office") and the button effects come from the kit's scripts, which `kit.tsx` starts. The page can be read, and the form works, without them.
