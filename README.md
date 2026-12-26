# Ingenious Academy

This is the public website and management system of Ingenious Academy, a coaching academy. The office uses it for enquiries, admissions, batches, the timetable, attendance, fees, tests and notices. Parents and students see classes, marks and fees on a phone.

Live address: https://tuition-class-green.vercel.app

**Where it stands now.** No database is connected to the live address yet, so it shows a made-up "sample academy". Everything can be tried, nothing saved there is kept, and anyone can sign in to it.

## Contents

- [Try it now](#try-it-now)
- [Who uses it](#who-uses-it)
- [Every page](#every-page)
- [Features](#features)
- [How to show it to the client](#how-to-show-it-to-the-client)
- [Run it on a computer](#run-it-on-a-computer)
- [Commands](#commands)
- [Going live](#going-live)
- [How the code is laid out](#how-the-code-is-laid-out)
- [Tests and checks](#tests-and-checks)
- [Known limits](#known-limits)

## Try it now

### Two minutes on the live address

1. Open https://tuition-class-green.vercel.app and scroll through the website.
2. Open https://tuition-class-green.vercel.app/login.
3. Under "Look around as", press **Owner**. You see the day's figures and the list of things to do.
4. Press **Sign out**, then press **Teacher**, and after that **Parent**. Do this on a phone too.

There are buttons for Owner, Counsellor, Accountant, Teacher, Parent and Student. There is none for Manager.

You can also type any sign-in from the table below. Without a database the live site runs as several copies that do not share what is saved: you stay signed in, but a record you just made can be missing on the next page. To try saving things, run it on [your own computer](#run-it-on-a-computer).

### Sample sign-ins

Staff and parents sign in with a 10-digit mobile number. Students sign in with their admission number. The password is the same for every sample account: `sample1234`.

| Role | Name | Sign-in | Password | Lands on | Can see |
|---|---|---|---|---|---|
| Owner | Milind Sathe | `9000000001` | `sample1234` | Today (office) | Everything, both branches |
| Manager, Main Road | Neha Bapat | `9000000002` | `sample1234` | Today (office) | Daily work and fees of the branch |
| Manager, Station Road | Irfan Sayyed | `9000000005` | `sample1234` | Today (office) | The same, for the other branch |
| Counsellor | Swati Dixit | `9000000003` | `sample1234` | Today (office) | Enquiries, admissions, students, no fees |
| Accountant | Ganesh Lokhande | `9000000004` | `sample1234` | Today (office) | Fees, receipts, student contacts |
| Teacher | Vivek Apte | `9000000006` | `sample1234` | Today (office) | Own batches: attendance, tests, notices |
| Teacher | Shalini Menon | `9000000007` | `sample1234` | Today (office) | Own batches |
| Teacher | Rahul Tiwari | `9000000008` | `sample1234` | Today (office) | Own batches |
| Teacher | Farida Ansari | `9000000009` | `sample1234` | Today (office) | Own batches |
| Teacher, Station Road | Nilesh Gaikwad | `9000000010` | `sample1234` | Today (office) | Own batches |
| Teacher, Station Road | Asha Pillai | `9000000011` | `sample1234` | Today (office) | Own batches |
| Parent, one child | Prakash Deshmukh | `9100000001` | `sample1234` | Diya's home page | Diya only |
| Parent, three children | Anita Chavan | `9100000013` | `sample1234` | First child's home page | Diya, Yash and Dev |
| Student | Diya Deshmukh | `IA-2026-0001` | `sample1234` | Own home page | Own records only |

**These accounts belong to the made-up academy only. A real academy's logins are never written in this file, because the repository is public. The sample must never be loaded into the real academy's database.**

The people and their numbers are the same in every sample. The dates count from the day it is loaded (on the live address, the day of the release), so amounts, marks and attendance differ a little from one load to another. A sample loaded from June 2027 on gives later admission numbers. Read them on the Students page.

## Who uses it

| Role | May see | May do | May not |
|---|---|---|---|
| Owner | Everything, every branch | All daily work, staff accounts, branches, courses, settings, website, one file with all records, removing a family's personal details | Change their own role or switch off their own account |
| Manager | One branch | Enquiries, admissions, batches, timetable, attendance on any day, tests, fees, discounts, refunds, cancelled receipts, notices, questions, rooms and subjects | Staff accounts, courses, branches, settings, website |
| Counsellor | One branch, no fees | Enquiries, admissions, students, notices, messages, questions from families, student lists in Excel | Fees, attendance, tests |
| Accountant | Fees, students with contacts, batches and timetable of one branch | Take payments, confirm UPI payments, add charges, send messages, fee and student files | Discounts, refunds, cancelling receipts, enquiries, admissions |
| Teacher | Their own batches. No fees, phone numbers or addresses | Mark their own classes (the same day and the next day), add tests, enter and publish marks, write notices for their batches | See other batches' students, change an older register |
| Parent | Their own children: timetable, attendance, marks, notices, fees, receipts | Pay by UPI, ask the office a question | See any other child |
| Student | The same screens, for themselves | The same | See any other student |

A staff member whose own child studies here sees that child under "My children".

## Every page

`[id]`, `[child]`, `[date]` and `[key]` stand for a number or date that the system fills in. Opening a page without the right to it shows "This page isn't here".

### Public website

| Page | Address | Who opens it | What it is for |
|---|---|---|---|
| Home | `/` | Anyone | The academy, courses, timetable, the parents' page, teachers, results, booking a demo class, questions and contact |
| Fees and refunds | `/fees` | Anyone | Course fees, how to pay, what comes back on leaving, with a worked example |
| Privacy | `/privacy` | Anyone | What is kept about a family, who reads it, how to have it removed |

**How it is laid out.** One long page with a menu at the top, and two short text pages. It works on a computer and on a phone. A part with nothing in it is not shown. While the sample is loaded, the site carries a "Demo" mark, hides phone, email and WhatsApp, and asks search engines to stay away.

**The front page, screen by screen.** It is built with three.js and GSAP, and everything on it comes from the office's own records.

| Screen | What the visitor sees | What moves |
|---|---|---|
| 1. The name | "Ingenious" spelled with six real elements: In, Ge, Ni, O, U, S. Six big tiles of metal, ice, glowing glass and sulphur, with the rows of a periodic table rising behind them | The tiles lean towards the pointer. A click or tap turns one over and tells what the element is good for. A tile can be turned by dragging |
| 2. Courses and fees | The academy's real week in 3D: a column for each day, a row for each hour, each class with its subject's colour. Beside it the list of courses with fees and open seats | Scrolling lays the name tiles down, and they become part of the week. Opening a course raises its classes. Pointing at a class names it, clicking it opens its course |
| 3. Your child's page on your phone | A phone on a blue ground with the parents' real pages: attendance, marks, fees, answers from the office | The section stays still while you scroll. The phone turns from side to side and each page comes out of it. The phone can be turned by hand |
| 4. Teachers | One solid tile for each teacher, with initials, subject and studies, in the colour that the subject has in the week. "About the academy" and results join this screen once the owner writes them | The tiles turn towards the pointer |
| 5. Book a demo class | Three steps, the next classes with a free seat, and the form | Nothing, so the form stays easy to fill in |
| 6. Questions parents ask | Five answers, and a sixth when a lowest age is set | Nothing |
| 7. The last screen | An invitation to book, the branches, office hours, and the name in tiles again on a dark ground | The tiles turn towards the pointer |

On a computer without 3D graphics, or for someone who has asked for less movement, the same page shows flat tiles, a plain timetable and the four parents' pages side by side.

### Sign-in

| Page | Address | Who opens it | What it is for |
|---|---|---|---|
| Sign in | `/login` | Anyone | Mobile or admission number and password. In the sample, the "Look around as" buttons |
| Change password | `/change-password` | Anyone signed in | Replace a one-time password, or change your own |

**How it is laid out.** One narrow box in the middle of the screen, the same on a computer and a phone.

### Office

"All staff" means owner, manager, counsellor, accountant and teacher. A teacher sees only their own batches.

| Page | Address | Who opens it | What it is for |
|---|---|---|---|
| Today | `/office` | All staff | What is waiting, today's classes. Owner and manager also see money, students and attendance figures |
| Enquiries | `/office/enquiries` | Owner, manager, counsellor | Who to call today, all open, joined, not joining. Add a new enquiry |
| One enquiry | `/office/enquiries/[id]` | Owner, manager, counsellor | Record a call, set a demo class date, admit |
| Students | `/office/students` | All staff | Find students. Current and left |
| Admit student | `/office/students/new` | Owner, manager, counsellor | Admission with batch, fee parts and the parent's consent |
| Bring in a list | `/office/students/import` | Owner, manager | Admit many students from an Excel sheet |
| One student | `/office/students/[id]` | All staff | Details, parents, batches, consent, papers, passwords |
| Student's attendance | `/office/students/[id]/attendance` | Owner, manager, teacher | Month by month |
| Student's marks | `/office/students/[id]/marks` | Owner, manager, teacher | All tests |
| Student's fees | `/office/students/[id]/fees` | Owner, manager, accountant | Instalments, payments, charges, discount, reminder |
| Leaving | `/office/students/[id]/leave` | Owner, manager | Mark as left, with the refund worked out first |
| Fees | `/office/fees` | Owner, manager, accountant | Late, all dues, refunds to pay |
| UPI to check | `/office/fees/claims` | Owner, manager, accountant | Confirm or refuse parents' UPI payments |
| Collected | `/office/fees/collected` | Owner, manager, accountant | Receipts and refunds between two dates |
| Receipt | `/office/receipts/[id]` | Owner, manager, accountant | Print, send, or cancel (owner and manager) |
| Timetable | `/office/timetable` | All staff | The week. Owner and manager add classes |
| One class | `/office/classes/[date]/[key]` | All staff | The register. Owner and manager can cancel it or change the teacher |
| Batches | `/office/batches` | All staff | Running and other batches with seats |
| One batch | `/office/batches/[id]` | All staff | Students, weekly classes, tests |
| Courses and fees | `/office/courses` | Owner | Course, class, full fee, months, shown on the website or not |
| Tests | `/office/tests` | Owner, manager, teacher | All tests and where each stands |
| One test | `/office/tests/[id]` | Owner, manager, teacher | Enter marks, publish |
| Messages | `/office/messages` | Owner, manager, counsellor, accountant | WhatsApp messages to send, and sent |
| Questions | `/office/questions` | Owner, manager, counsellor | Answer families |
| Notices | `/office/notices` | Owner, manager, counsellor, teacher | Write and remove notices |
| Excel files | `/office/reports` | Owner, manager, counsellor, accountant | Downloads. Each person is offered only what they may see |
| File download | `/office/files/[name]` | As above | The file itself |
| Set-up: Academy | `/office/setup` | Owner | Name, contacts, UPI ID, GST number, reminders, refund days, policy, lowest age |
| Rooms and subjects, branches | `/office/setup/branches` | Owner, manager | Branches are the owner's. Rooms and subjects for both |
| Staff | `/office/setup/staff` | Owner | Accounts, new passwords, switching an account off |
| Website | `/office/setup/website` | Owner | Which teachers and results are shown |

**How it is laid out.** On a computer, a menu stays on the left and shows how many things are waiting. On a phone, a top bar has a **Menu** button that opens the same menu, and tables turn into stacked rows. Each person sees only their own menu entries.

### Family (parents and students)

| Page | Address | Who opens it | What it is for |
|---|---|---|---|
| Start | `/home` | Parent, student | Opens the first child |
| Home | `/home/[child]` | Parent, student | Fee to pay, attendance, last test, today's classes, notices |
| Timetable | `/home/[child]/timetable` | Parent, student | The week |
| Attendance | `/home/[child]/attendance` | Parent, student | Each class, what was taught, present or not |
| Marks | `/home/[child]/marks` | Parent, student | Coming tests, published marks, batch average |
| Fees | `/home/[child]/fees` | Parent, student | Instalments, receipts, Pay by UPI |
| Receipt | `/home/[child]/fees/[id]` | Parent, student | One receipt, to print |
| Notices | `/home/[child]/notices` | Parent, student | Notices from the academy and teachers |
| Ask the office | `/home/[child]/ask` | Parent, student | Send a question and read the answer |

**How it is laid out.** On a phone, a bar at the bottom has Home, Timetable, Attendance, Marks and Fees. Notices and Ask the office are behind **Menu** at the top. On a computer, all of them are in a menu on the left. A parent with more than one child switches between them at the top of the page. The system can be added to a phone's home screen.

## Features

### New

- **3D front page.** Described [above](#public-website). It needs no photographs, so it looks finished before the client sends any.
- **Teachers on the website** as tiles, with subject and studies.
- **Works on Vercel without a database**, by showing the sample academy. A sign-in stays, whichever copy of the site answers.
- **Fee periods follow the batch.** Correcting a batch's dates, or moving a student, changes the days the fee pays for, so the sum on leaving is right.
- **Refunds in the Excel files**, on a sheet of their own.

### Website and enquiries

- The website is fed from the system. Courses, fees, open seats and class times come from the office's records.
- A demo class request goes straight to the office's call list for the same day.
- If a family asks again, it is added to the same enquiry. One mobile number can send at most five website requests a day.
- Walk-in, phone, referral and social media enquiries are added by the office.
- Each call is recorded with a note, a status, a next call date and a demo class date. An enquiry can be given to one person. "Not joining" needs a reason.
- Today shows where enquiries come from and how many of them joined.

### Admissions

- Admit from an enquiry, so names and numbers are not typed twice.
- The batch must have a free seat. The fee can be paid in 1 to 12 monthly parts.
- Discounts need a reason and only the owner or manager can give them.
- The parent's consent to keep the record is required. Consent for WhatsApp is separate.
- One-time passwords for the parent and student are shown once, to send, copy or print.
- Brothers and sisters share the parent's sign-in. A second parent can be added.
- A student can move to another batch of the same course, take a second course, or rejoin.
- An existing list comes in from an Excel template, up to 500 students at a time. One wrong row means nothing is saved.
- The system notes which papers were handed in. It does not store the files.

### Batches and timetable

- Courses, batches with dates and seats, rooms, subjects.
- Weekly classes repeat until the batch ends.
- A teacher, room or batch cannot be booked twice at the same time. The message names the class in the way. Two batches can sit together if teacher, room and times are the same.
- Cancel one class with a reason (families see it), change the teacher for one day, or add an extra class.

### Attendance

- Mark all present, then change only the exceptions: present, late, absent or leave.
- The teacher can write what was taught.
- A teacher can mark or correct their own class on the same day and the next day. After that only a manager or the owner can.
- The percentage counts present and late as there. Leave counts neither way.
- An absence writes a message to the parent. If the mark is corrected before it is sent, the message is taken back.

### Tests and marks

- Marks with remarks, or "Absent".
- Families see marks only after they are published. A manager can hide them again to correct.
- Families see their child's marks and the batch average. There is no rank list.

### Fees and receipts

- Every instalment has a date and shows what is paid and what is left. Payments fill the oldest first.
- Cash, UPI, cheque, card or bank transfer. Receipt numbers run in order for each financial year. A receipt is cancelled with a reason, never deleted.
- With a GST number set, receipts show the tax already inside the amount.
- Extra charges (late fee, books, exam, other) are added by hand.
- **Leaving in mid-course.** The fee after discount is counted by days, from the start of the student's fee period to the leaving date. The family owes that part and any charges. Anything paid above it is refunded within 10 days (the number can be changed). For example, on a ₹24,000 course of 300 days, a child who leaves after 100 days has used ₹8,000. If ₹12,000 was paid, ₹4,000 comes back.
- A parent can pay by UPI from their own app and type in the 12-digit reference. The office checks that the money arrived and confirms, which makes the receipt. The system does not check with any bank.

### Messages and reminders

- The system writes WhatsApp messages for absence, fees and receipts, only for parents who agreed.
- A person opens each message in WhatsApp and presses send. Nothing is sent automatically.
- Fee reminders are written before, on and after the due date. The days are chosen in Set-up.
- In the sample academy, WhatsApp and UPI links are off.

### Notices

- The owner can write to every branch, a manager or counsellor to their branch, a teacher to their own batches.
- A notice can be for everyone, staff only or families only.

### Questions

- Parents and students ask from their own page: fees, classes, marks, complaint or something else.
- The office answers in writing and the answer stays on the page. Up to five can wait for each child.

### Reports and Excel files

- Today's figures for owner and manager: collected, overdue, students, attendance, seats taken.
- Excel files: students, students who left, fees due, fees collected with refunds, attendance for a batch and month, one student's full record, and "Everything".

### Set-up and staff

- The academy's details, branches, rooms, subjects, courses, staff and website are edited in the system, not in the code.
- The owner can give a new password or switch an account off.

### Safety

- Passwords are not stored in readable form. A one-time password must be changed at first sign-in, to at least 8 characters.
- Five wrong passwords block a number for 15 minutes. A sign-in lasts 30 days.
- Each branch sees only its own records. Each family sees only its own.
- Changes such as discounts, cancelled receipts and corrected attendance are recorded. They are listed in the History sheet of the "Everything" file.
- The owner can remove a family's personal details. Receipts, attendance and marks stay without a name.

## How to show it to the client

About 20 minutes. One story: a parent, Sunil Kale, finds the website and books a demo class for his child Riya. The office follows up and admits her. Then you show the daily work and what a family sees. Sunil and Riya are made-up names that you type yourself.

### Which computer to use

**Run the meeting from your own computer** with `npm run dev`. There, what you save stays.

The live address is good for showing the client the website on their own phone, and for looking with the "Look around as" buttons. Do not run the story there. What one copy of the live site saves, another may not know. In a trial, a receipt just made opened as "This page isn't here".

| Steps | On your computer | On the live address |
|---|---|---|
| 1, website | Works | Works |
| 2 to 5, booking to first receipt | Use this | Unreliable: a saved record can go missing |
| 6 to 10, register, parent, payment, question, messages | Use this | Viewing works with the buttons. Saved changes can go missing |
| 11, owner and files | Use this | Viewing works with the Owner button |

If you must use the live address, say "This is a demo, so what we type here is not kept."

### Before the meeting

- [ ] Load a fresh sample on the day of the meeting, so "today" is right. Stop `npm run dev`. If `.data` holds only an old sample, move it out of the folder. **Never move or delete a `.data` folder that holds real records.** Then run `npm run db:sample` and `npm run dev`.
- [ ] Open a normal window for the office and a private window for the parent. The two keep separate sign-ins.
- [ ] Keep the teacher in a second browser, because all private windows of one browser share a sign-in. In Chrome or Edge, press F12, then Ctrl+Shift+M, to show it as a phone.
- [ ] Open these once, so nothing is slow the first time: `/`, `/login`, `/office`, `/office/enquiries`, `/office/students`, `/office/students/new`, `/office/fees`, `/office/fees/claims`, `/office/questions`, `/office/messages`, `/office/reports`. Open one student's fees page and one receipt too.
- [ ] Sign in once as each person you will use, and open each parent page once.
- [ ] Look up who takes Class 10 Evening on the meeting day:

| Day | Sign in as | Mobile |
|---|---|---|
| Monday, Thursday | Rahul Tiwari | `9000000008` |
| Tuesday, Friday | Vivek Apte | `9000000006` |
| Wednesday | Shalini Menon | `9000000007` |
| Saturday, Sunday | No class. Use Milind Sathe and open Friday's class in Timetable (on Sunday, pick the week that holds Friday) | `9000000001` |

On a weekend, Riya will not be in Friday's register, because she joined later.

### The story

```mermaid
flowchart TD
  A["Parent finds the website"] --> B["Books a demo class"]
  B --> C["Office calls and fixes the demo"]
  C --> D["Riya is admitted"]
  D --> E["Fee parts and first receipt"]
  E --> F["Teacher marks the register on a phone"]
  F --> G["Parent sees attendance, marks and fees"]
  G --> H["Parent pays by UPI, office confirms"]
  H --> I["Parent asks, office answers"]
  I --> J["Messages and reminders"]
  J --> K["Owner's figures and Excel files"]
```

The sign-in for each step is in the [table above](#sample-sign-ins). Password `sample1234`. To change person in a window, press **Sign out** first.

#### 1. The website (2 minutes)

- **Signed in:** nobody.
- **Address:** `/`
- **Click:** a name tile, so it turns over. Scroll slowly: the name lies down and becomes the week. Open "Class 11 Science", then click a class in the week. Scroll on through the parents' phone to the teachers.
- **Say:** "This is what a parent sees first. The name, the week, the fees and the open seats come from your own records, so nobody edits the website by hand."
- **Solves:** the website stays correct without a developer.

#### 2. Booking a demo class (1 minute)

- **Signed in:** nobody.
- **Address:** `/`, press **Book a demo class**.
- **Click:** Student's name "Riya Kale", Class "Class 10", Your name "Sunil Kale", Mobile number "9300000001", Course "Class 10 Maths and Science", Branch **"Main Road branch"** (the counsellor works there). Press **Book a demo class**.
- **Say:** "Sunil has just asked for a demo class for Riya. It is already on your office's call list."
- **Solves:** no enquiry is lost on a slip of paper.

#### 3. Following up (2 minutes)

- **Signed in:** Swati Dixit, counsellor.
- **Address:** `/office/enquiries`
- **Click:** **Riya Kale** (near the end of "To call"). Choose "Coming to a demo class", pick a date, write "Will come with her father", press **Save call**. Point at **Call** and **WhatsApp**.
- **Say:** "Every call is written down with the next date. In the morning your counsellor sees exactly whom to call."
- **Solves:** follow-ups are not forgotten, and you see why families did not join.

#### 4. Admission (2 minutes)

- **Signed in:** Swati Dixit.
- **Address:** the same page. If you left it, Riya is now under **All open**, because her next date is later.
- **Click:** **Admit**. Relation "Father", batch "Class 10 Evening". Pays in "10 monthly parts". Leave the first due date as today. Tick both boxes under "The parent agrees to". Press **Admit student**.
- **Say:** "Her details came from the enquiry, so we type very little. Riya and her father each get their own sign-in, shown once."
- **Solves:** admission, consent, seat and fee plan are done in one step. A full batch cannot be overfilled.

Note Riya's admission number from the screen.

#### 5. Fee plan and first receipt (2 minutes)

- **Signed in:** Ganesh Lokhande, accountant. The counsellor cannot see fees.
- **Address:** `/office/students`
- **Click:** search "Riya Kale", open her, then **Fees**. Show ten parts of ₹2,400. Press **Take payment**, keep ₹2,400 and "Cash", press **Make receipt**. Point at **Print**.
- **Say:** "The receipt has its own number and can be printed again at any time. It can be cancelled with a reason, but never deleted."
- **Solves:** no lost receipt books and no argument about who paid what.

#### 6. The register on a phone (2 minutes)

- **Signed in:** today's Class 10 Evening teacher (see the table above).
- **Address:** `/office`, in the phone view.
- **Click:** **Class 10 Evening** under "Your classes today". Press **Mark all present**, change **Diya Deshmukh** to **Absent**, type "Quadratic equations" under "What was taught", press **Save attendance**. Point out that Riya is already in the list.
- **Say:** "The teacher marks the class in a few taps. The teacher sees no fees and no phone numbers."
- **Solves:** the register is done in class and the office does not copy it later.

On a weekend the class is already marked: only change Diya Deshmukh and save.

#### 7. What the parent sees (3 minutes)

Riya is new, so use Diya Deshmukh from the same batch, who has months of records.

- **Signed in:** Prakash Deshmukh, parent, in the private window.
- **Address:** `/home`
- **Click:** Home, then **Attendance** (the absence you just marked), **Marks**, **Fees**, and one receipt.
- **Say:** "The family sees the absence the same day, the marks beside the batch average, and every fee and receipt. A parent sees only their own child, and there is no rank list."
- **Solves:** fewer phone calls to the office, and parents trust what they can check.

If the client asks about brothers and sisters, sign in as `9100000013` and switch between children at the top.

#### 8. Paying by UPI (2 minutes)

- **Signed in:** Prakash Deshmukh, then Ganesh Lokhande.
- **Address:** the parent's **Fees** page, then `/office/fees/claims`
- **Click:** **Pay by UPI**, type "123456789012" as the reference, press **I've paid**. In the office window, open **UPI to check**, find Diya Deshmukh, press **Money received**.
- **Say:** "The parent pays your UPI ID from their own app, so there is no gateway fee. You check your bank and press one button, and the receipt is made."
- **Solves:** UPI payments are matched to the right student.

The sample's code pays nobody. A reference can be used only once, so change a digit if you repeat this.

#### 9. A question, answered in writing (1 minute)

- **Signed in:** Prakash Deshmukh, then Swati Dixit.
- **Address:** **Ask the office** (behind Menu on a phone), then `/office/questions`
- **Click:** choose "Classes" under About, type "Is there a class on 1 January?", press **Send question**. In the office, the new question is the last one. Type an answer, press **Send answer**. Reload the parent's page.
- **Say:** "The question and the answer stay on the child's page, so nobody has to ring twice."
- **Solves:** questions do not get lost in personal phones.

#### 10. Messages and reminders (1 minute)

- **Signed in:** Swati Dixit.
- **Address:** `/office/messages`
- **Click:** show the absence message for Prakash Deshmukh and the fee reminders. Press **Send** on one: the sample says WhatsApp is off.
- **Say:** "The system writes the message. With your real records, Send opens WhatsApp with the words ready, and your staff press send."
- **Solves:** reminders go out politely and on time, without typing each one.

#### 11. The owner's view and Excel files (2 minutes)

- **Signed in:** Milind Sathe, owner.
- **Address:** `/office`, then `/office/reports`
- **Click:** collected today, overdue fees, seats taken. Switch branch at the top. In Excel files, press **Download** under "Everything".
- **Say:** "This is your morning page for both branches. And all your records come out in Excel whenever you want them."
- **Solves:** the owner does not wait for someone to prepare a report, and is not locked in.

### What is not built

Say this plainly if asked. These are not in the system today:

- Online or live classes, selling courses, completion certificates.
- Online tests, homework, notes and videos, monthly progress reports.
- Two-way chat (families can send questions to the office).
- Expenses and teacher pay.
- QR or biometric attendance.
- An Android app from the Play Store.
- Uploading files such as photographs or documents.
- Automatic WhatsApp sending, which needs the academy's own Meta account.
- Card payment online, which needs the academy's own Razorpay account. The office can record a card payment it took itself.

### Questions an owner usually asks

**Who can see what?** See [Who uses it](#who-uses-it). Teachers see no fees or phone numbers. A branch sees only its own records. A parent sees only their own children.

**What if a teacher leaves?** First give their weekly classes to someone else: stop each class on the batch's page and add it again with the new teacher. Then the owner switches the account off. That person is signed out at once, and what they recorded stays. A teacher who still has classes cannot be switched off.

**Can I get my data out?** Yes. The owner's "Everything" file opens in Excel or Google Sheets. It has students, parents, fees, receipts, refunds, attendance, marks, enquiries, staff and history. A database backup is also possible.

**What does it cost to run?** The academy needs hosting and a database. On Vercel, a paying business needs the paid Pro plan, because the free plan is for personal use. A domain name is extra if the academy wants its own. WhatsApp messages go from the office's own WhatsApp, and UPI payments have no gateway fee. Check current prices with each provider before naming a figure.

**What if the internet is down?** The hosted system needs internet, and it has no offline mode. A teacher can mark the class later the same day or the next day, and a manager after that. Excel files already downloaded still open.

**What if someone forgets a password?** The office gives a new one-time password to a parent or student. The owner does it for staff.

**Do you take backups?** The system does not make them. Agree who does it and how often.

### To collect from the client after the meeting

- [ ] Academy name, short code for admission numbers (2 to 6 letters), office phone, WhatsApp number, email, office hours.
- [ ] UPI ID, and GST number if there is one.
- [ ] Branches and rooms.
- [ ] Courses: class, full fee, months.
- [ ] Batches: branch, dates, seats. The weekly timetable.
- [ ] Staff: names, mobile numbers, roles, branches.
- [ ] The present student list, to put into the Excel template.
- [ ] Fee and refund policy, refund days, reminder days, lowest age.
- [ ] Teachers to show on the website, and results with the date each student agreed in writing.
- [ ] A short "About the academy" text. Include the number of students taught and admitted only if the academy can prove them.
- [ ] Photographs: the front door of each branch, a classroom with a class, a teacher at the board, students' hands at work. Anyone who can be recognised agrees in writing first, and for a child a parent does.
- [ ] Confirmation of the sentences listed in `docs/website.md`.
- [ ] Domain name, who owns the hosting and database accounts, who takes backups.

## Run it on a computer

You need Node 22.12 or newer (24 is fine). Run everything from the project folder.

```
npm install
npm run db:sample
npm run dev
```

Open http://localhost:3000/login. `db:sample` loads the made-up academy. The sample password is `SAMPLE_PASSWORD` in `scripts/sample-data.ts`. WhatsApp and UPI links are off in the sample.

**Where the data is.** With no `DATABASE_URL` set, a Postgres that runs inside the program keeps its files in `.data` in the project folder. Git ignores it. It updates its own tables when it opens.

**Only one program at a time can open it.** So `db:sample` and `db:owner` will not run while `npm run dev` is running. You then see:

> The local database is already open in process 1234. Stop that program (often "npm run dev") and try again.

The number is the process ID of the program that has it open. Stop that program. The number is kept in `.data/in-use-by`, and is ignored once that process has ended. If the message stays and that number belongs to some unrelated program, delete the file.

### First sign-in for a real academy

The sample and real records cannot share a database.

1. Stop the program.
2. Move the sample data out of the project folder: `mv .data ../academy-sample-data`
3. Make the owner's account, with the owner's own name and mobile number:

```
npm run db:owner -- "Full name" 9876543210
```

4. It prints a one-time password. Write it down now, because it is not stored in readable form.
5. Run `npm run dev` and sign in with the mobile number. You are asked to choose a new password of at least 8 characters.

If the owner forgets the password, run the same command with the same number to get a new one.

Fill in **Set-up** in this order. Each step needs the ones before it.

1. **Academy.** Name, short code (it starts admission numbers), phone, WhatsApp number, UPI ID, GST number if there is one, reminder days, refund days, lowest age, and the fee and refund policy. Do this first: the code, fees and policy are used from the first admission.
2. **Branches and rooms: branches.** Staff, rooms and batches each belong to a branch.
3. **Rooms and subjects.** A weekly class needs a subject. A room is optional, but without one the system cannot see two classes using the same room.
4. **Courses and fees.** Name, class, full fee and length in months.
5. **Staff.** Everyone except the owner needs a branch. Each new account gets a one-time password, shown once.

Then, from the main menu:

6. **Batches.** A course, a branch, dates and seats.
7. **Timetable.** Weekly classes: batch, day, time, subject and teacher. The Timetable page offers only batches that are running. For one that starts later, add classes on the batch's own page.
8. **Students.** Admit them one at a time, each into a batch with seats left. For an existing list, the owner or a manager can use **Students, Admit student, Bring in a list**. Download the Excel template there; its batch names must match yours. It takes up to 500 students at a time, and one wrong row means nothing is saved. Parents' and students' one-time passwords are shown once.

### What the office controls on the website

- **Set-up, Academy:** the name, first line, about text, phone, WhatsApp number, email, office hours, and fee and refund policy.
- **Courses and fees:** a course appears when "Show on the website" is ticked.
- **Teachers:** under Set-up, Website, tick "Show on the website" for each person. Phone numbers are never shown.
- **Results:** added by the owner under Set-up, Website. A result appears only when ticked, and ticking needs the date the student agreed. That date cannot be before the result date.

`docs/website.md` lists the sentences the academy should confirm, the photographs to ask for, and how the page is built.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Runs the program for development |
| `npm run build` | Builds it for production |
| `npm start` | Runs the built program |
| `npm run check` | Tests, type check and style check |
| `npm test fees` | Only the test files whose name matches |
| `npm run typecheck` | Type check only |
| `npm run lint` | Style check only |
| `npm run db:sample` | Loads the made-up academy into an empty database |
| `npm run db:owner -- "Full name" 9876543210` | Makes the owner's account, or a new password for it |
| `npm run db:migrate` | Brings a server database's tables up to date |
| `npm run db:generate -- --name what_changed` | Writes a migration from the schema |
| `npm run vercel-build` | The build that Vercel runs |

## Going live

Use any host that runs Node and a Postgres database. Give the program the database address in `DATABASE_URL`. For each new version:

```
npm install
npm run db:migrate
npm run build
npm start
```

`db:migrate` must run before each start of a new version. It needs the development packages, so do not leave them out when installing.

`db:migrate` and `db:owner` do not read `.env` files. Set the variable in the shell before running them:

```
# PowerShell
$env:DATABASE_URL = "postgres://user:password@host:5432/academy"

# bash
export DATABASE_URL="postgres://user:password@host:5432/academy"
```

If the database is on another machine, end the address with `?sslmode=verify-full` (or `require`), so nobody on the way can read the records.

Make the live owner's account with `DATABASE_URL` set, after `db:migrate`. Without it, `db:owner` writes to the local `.data` folder instead.

### On Vercel

Each push to `main` makes a new release. `vercel.json` holds the build command and the region (Singapore).

**Without a database** a release shows the made-up academy. Everything can be tried, but nothing saved there is kept, and anyone with the address can sign in to it. Its dates count from the day of the release, so release again when it looks old.

**For the real academy**, connect a database:

1. In the Vercel project, open **Storage** and create a **Neon** Postgres database in Singapore. Connect it to **Production** only, so that trial releases never touch real records. This sets `DATABASE_URL`.
2. Release again. Each release brings the tables up to date before it starts.
3. Copy the database address from Vercel, set it in the shell as shown above, and make the owner's account with `db:owner`.

Vercel's free plan is for personal, non-commercial use, and it can't release from a private repository that belongs to an organization. A paying academy needs the Pro plan.

### On any host

The website is prepared ahead and refreshed every five minutes, or at once when the office saves something. Set `SITE_URL` to the public address (`https://...`), so links shared on WhatsApp show the right picture. Vercel fills this in by itself.

**https is required.** In production the sign-in cookie is marked secure, so sign-in does not stick over plain http on a network address.

**A single computer without a Postgres server.** Set `LOCAL_DATABASE=1` instead of `DATABASE_URL` and the program uses `.data`. Do this only where the disk is your own and is kept. Many hosts wipe the disk on every release, and that would erase every record. This is why a production start without either setting refuses to open a database. Stop the program before running `db:owner`.

**A demo beside the live system** needs its own database. Point `DATABASE_URL` at an empty one, run `npm run db:migrate`, then `npm run db:sample`. Anyone who can reach a demo can sign in as its owner with one button, so put nothing real in it.

**Backups.** The system does not make them. Decide who does, how often, and test that a backup can be restored.

```
# Postgres server, PowerShell
pg_dump -Fc -f academy.dump $env:DATABASE_URL

# Postgres server, bash
pg_dump -Fc -f academy.dump "$DATABASE_URL"
```

For the local database, stop the program and copy the whole `.data` folder somewhere off that computer.

**Fee reminders need no timer.** They are written the first time each day that someone opens an office page. If nobody opens it, nothing is written that day. A later visit catches up, up to 7 days after the last reminder day.

### Decisions and accounts the academy needs

- **UPI ID.** Parents pay into it from their own UPI app and type in the reference. The accountant checks the money arrived and confirms it, which makes the receipt. The system does not check with any bank.
- **WhatsApp number.** The system writes messages. A person opens each one in WhatsApp and presses send. Parents get them only if they agreed to WhatsApp at admission.
- **Legal points.** `docs/initial-plan.md`, "Rules that change the design", lists them: age limits for enrolment, what a coaching website must publish, refunds within 10 days, no public rank lists, written consent before using a student's name or photo, no false "limited seats" or rank promises, and consent for children's data. State rules differ. The list is not legal advice; have someone who knows the academy's state confirm it.
- **Photographs.** The system has no file uploads. A developer has to add any photograph to the code, and the people in it must have agreed.

## How the code is laid out

```
src/app/          pages; (app) is the signed-in system, (site) the website
src/features/     one folder per area: service.ts holds rules, actions.ts form handling
  website/        the public website: public.ts is all it may read, words.ts its sentences
  website/scene/  the 3D of the first two screens (three.js), and stage.tsx starts it
  website/tour.tsx  moves the parents' phone; parents.tsx and pictures.tsx hold its pages
  website/brick.tsx  the solid tiles of the teachers and the last screen
src/lib/          money, dates, phones, sign-in, permissions, form reading
src/server/       session and form action helpers
src/db/           schema.ts and the database connection
src/ui/           shared components
public/           the website's styles (site.css, site-pictures.css), scripts and icons
drizzle/          database migrations
scripts/          sample data, owner account, migrate, check
tests/            tests, run against a throwaway database
docs/             the plan and the design
```

**Change the database.** Edit `src/db/schema.ts`.

Before going live there is one migration, `drizzle/0000_start.sql`, and it is remade to match the schema. Delete the `drizzle` folder, run the command below, then move `.data` away and load the sample again.

```
npm run db:generate -- --name start
```

After going live, never delete, edit or remake a migration that has run. Each change is a new file:

```
npm run db:generate -- --name what_changed
```

Commit the new files in `drizzle`, and run `db:migrate` on the server before starting that version.

**Add a page.** This Next.js version differs from older ones, so read the guide in `node_modules/next/dist/docs/` first.

1. Put the rule in `src/features/<name>/service.ts`. Check permission and branch there, with `requirePermission` and `requireBranch`. Add a test.
2. For forms, wrap the rule with `action` from `src/server/action.ts` in `actions.ts`.
3. Add `page.tsx` under `src/app/(app)/office/<name>/` and start it with `staffPage("permission")`.
4. Add the menu link in `src/app/(app)/office/layout.tsx`. A new permission goes in `src/lib/permissions.ts`.

## Tests and checks

`npm run check` runs the tests, type check and style check. `npm test fees` runs only matching test files. On a fresh copy, run `npx next typegen` first so the page types exist.

The tests use the built-in database, which runs one transaction at a time. They can't prove what happens when two people save at the same moment on a real Postgres server. Try that once on the real server before going live: two payments for one student, and two admissions into the last seat.

## Known limits

- The features listed under [What is not built](#what-is-not-built) are left for later.
- The live address has no database, so nothing saved there is kept.
- The system makes no backups.
- It has no offline mode.
- WhatsApp messages are sent by a person, one at a time.
- UPI payments are checked against the bank by a person.
- Late fees are not added automatically.
