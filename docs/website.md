# The public website

One page with what a parent asks before joining, and two small ones: Fees and refunds, and Privacy. Everything on it comes from the system, so the office changes the website by changing its own records. A part with nothing in it isn't shown, and neither is its menu entry.

## What shows, and where it comes from

| Part | Filled in at | Without it |
|---|---|---|
| First line | Set-up, Academy: "First line of the website" | "Coaching for Class 10, 11 and 12", made from the courses |
| Text under it | Counted: the largest batch (up to 40 seats) and the lowest fee | One sentence about the classroom and the phone |
| The name in six tiles | The academy's name. "Ingenious" is made of six elements | The subjects of the timetable, for an academy with another name |
| The week in 3D, and next classes with a free seat | The timetable | Not shown |
| Courses, batches and fees | Courses and fees, "Show on the website". Open seats are counted from today's batch lists | Not shown |
| Your child's page: attendance, marks, fees and answers | Drawn, with the names and times of a real batch | An example batch |
| About the academy | Set-up, Academy | Not shown |
| Teachers, a tile for each | Set-up, Website: ticked one by one, with what they teach and studied. The tile has the colour of the first subject named that is in the timetable. Phone numbers never show | Not shown |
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

There are none yet, so the page doesn't lean on them: its pictures are the tiles, the week, and the parents' own pages, drawn in HTML (`pictures.tsx`). The figures in those pages are examples. Four photographs would help most:

1. The front door of each branch, from across the street.
2. A classroom from the door, with a class in it.
3. A teacher at the board.
4. Students' hands at work, without faces.

Anyone who can be recognised has to agree in writing first, and for a child a parent has to.

## The idea of the front page

The name Ingenious can be written with six elements: indium, germanium, nickel, oxygen, uranium and sulphur. So the page is one set of tiles, as in a periodic table. They spell the name, they become the classes of the week, they stand for the teachers, and they end the page.

- A colour always means a subject: in the week, beside a course, on a teacher's tile, and on the day of a free seat. The two letters say it too, so nobody has to tell colours apart.
- Movement always shows something. The name lies down and becomes the week, a course raises its own classes, and the parents' pages come out of the phone. The form and the questions stay still.
- The page is complete without any of it. Without 3D graphics, without scripts, or for someone who asked for less movement, it shows flat tiles, a plain table and the four pages side by side.

## How it is built

- `src/app/(site)/` has the pages and `src/features/website/` the parts. `public.ts` names every field a visitor may read, one by one.
- `public/assets/` is the design kit, used as it came. Our own styles are in `public/site.css` and `public/site-pictures.css`, which load after it.
- Each part is a `section` with one heading. On a computer it fills one screen or two (`--h`), and on a phone it grows with what it holds.
- The menu, the first screen's entrance and the button effects come from the kit's scripts, which `kit.tsx` starts. The page can be read, and the form works, without them.
- The 3D of the first two screens is in `scene/`, drawn with three.js, and GSAP ties it to the scrolling. `stage.tsx` loads it after the page can be read, and only where a graphics card can draw it. It draws over the real buttons and the real table, which stay there for the keyboard and for screen readers.
- The parents' phone (`parents.tsx`, `tour.tsx`) and the solid tiles (`brick.tsx`, `lean.tsx`) are plain HTML turned in 3D by the stylesheet.
- The section with the parents' phone is three screens long on purpose: it stays still while its four pages take turns.
