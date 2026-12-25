# Classroom-first system: design

25 December 2026. Approved approach: "Classroom first" from `docs/initial-plan.md`, chosen on the same day with the go-ahead to build.

## Why

Ingenious Academy needs what Classpro does for a classroom academy, in its own name and with its own data. The user is an agency building it for them. The academy's real details (city, classes, fees, teachers, branches) are not known yet, so every one of them is data that the office can edit, never text in the code.

## Goals

- A public website that sends demo-class requests straight into the office's follow-up list.
- One place for enquiries, admissions, batches, timetable, attendance, fees, marks and notices.
- Parents see their children's timetable, attendance, marks, fees and receipts on a phone.
- WhatsApp alerts are written by the system for absences, fees and receipts.

## Not in this version

Live classes, course shop, online tests, homework, notes and videos, teacher pay, expenses, biometric machines, a Play Store app, file uploads, automatic WhatsApp sending (needs the academy's Meta account) and card payments (need its Razorpay account).

## This would be a failure even if it worked

- A fee total that is wrong by one rupee, or a receipt number used twice.
- A parent seeing another child's record.
- Sample names, teachers or results appearing on the live website as if they were real.

## Approaches considered

1. **Classroom first** (chosen): online selling needs the same student, batch and fee records later.
2. Online courses first: video hosting costs from day one, and the office stays on registers.
3. Website only: no attendance, fees or parent login.

## Who can do what

| | Owner | Manager | Counsellor | Accountant | Teacher | Parent, student |
|---|---|---|---|---|---|---|
| Enquiries | all | own branch | own branch | | | |
| Admit students | all | own branch | own branch | | | |
| See students | all | own branch | own branch | own branch | own batches, no fees or phone numbers | own child |
| Batches, timetable | edit | edit | see | see | see own | see own |
| Attendance | mark | mark | | | own classes | see own |
| Fees | all | all | | collect | | see own, pay |
| Cancel a receipt, refund, discount | yes | yes | | | | |
| Tests and marks | all | own branch | | | own batches | own, once published |
| Notices | all | own branch | | | own batches | read |
| Staff, settings, website | yes | | | | | |

## Rules

**Fees**
- Money is stored in paise as whole numbers.
- Balance = total − discount + charges − payments + refunds. Cancelled payments and charges don't count.
- Payments fill the oldest instalment first. A payment can't be more than the balance.
- Receipt numbers run in order inside a financial year (April to March): `IA/2026-27/0001`. A receipt is cancelled with a reason, never deleted, and its number is never reused.
- When the academy has a GST number, receipts show the 18% already inside the amount, split into CGST and SGST.
- When a student leaves: refund = paid − fee used so far by days, never below zero, to be paid within 10 days.
- Money paid before the academy used this system counts as paid, but it has no receipt here and isn't in the collections.
- A second message goes out when a receipt that was already sent is cancelled. A newer reminder replaces an older one that wasn't sent.
- Reminders are written 3 days before the due date, on the day, and 3 and 7 days after. Each is written once and none after the instalment is paid. The days can be changed in settings.

**Timetable**
- The week repeats. A class on a date comes from the weekly slot unless that date was cancelled, and extra classes can be added.
- A teacher, room or batch can't be in two classes at overlapping times. The office sees which class it clashes with. Teachers are checked across all branches.
- Two batches may sit together: same teacher, room, start and end.
- Owners and managers can also teach.

**Attendance**
- Present, late, absent or on leave. Percentage = (present + late) ÷ (present + late + absent).
- A teacher can mark or correct their own class on the same day and the day after. After that only a manager or the owner can.
- Saving an absence writes a WhatsApp message to the parent. If the mark is corrected before the message is sent, the message is withdrawn.

**Students and batches**
- A student moves to another batch of the same course; they can't take the same course twice. A student who left can join again with a new fee plan.
- A student can't be marked as left while a UPI payment waits to be confirmed.
- One parent of each student gets the messages. A teacher or other staff member can also be a parent here, and sees their own children under "My children".
- Rooms and subjects are edited by the owner and managers. Branches, courses, staff, settings and the website are the owner's.
- A staff account can't be switched off while that person still has classes. Nobody can switch off their own account or change their own role.

**Excel import**
- The sheet is checked first, row by row. One wrong row means nothing is saved.
- Parents' agreement is confirmed for the whole sheet. One-time passwords are shown once and never stored.

**Marks**
- 0 to the maximum, or absent. Families see marks only after they are published. A family sees its own child's marks and the class average, never a rank list or another child's name.
- Published marks are locked until a manager hides them again.

**Consent and privacy**
- Admission records the parent's consent to keep the child's data, and WhatsApp consent separately. No WhatsApp consent means no WhatsApp message, and withdrawing it takes back the messages still waiting.
- A result appears on the website only with a consent date recorded after the result.
- The owner can export everything held on a student, and erase the personal details of a student who left. Payment records stay.
- The website never shows a countdown or "limited seats". Seat numbers come from real batches.

**Signing in**
- Staff and parents sign in with a mobile number, students with their admission number. Accounts are made by the office with a one-time password that must be changed at first sign-in.
- Five wrong passwords lock the account for 15 minutes. Sessions last 30 days and are stored hashed.

**Payments by parents**
- "Pay by UPI" opens the parent's UPI app (a QR code on a computer) with the amount filled in. The parent types the UPI reference, and the accountant confirms it, which makes the receipt. There is no gateway fee.

**Sample data**
- A sample academy can be loaded for demonstrations. While it is loaded, WhatsApp links are switched off and the office shows that the data is a sample. Loading it refuses to run on a database that holds real records.

## How it's built

- One Next.js app (App Router, TypeScript), with two separate looks: the public website and the signed-in system.
- Postgres through Drizzle. With no setup it uses an embedded Postgres in `.data/`, so `npm run dev` just works; a live site sets `DATABASE_URL`.
- Each feature lives in `src/features/<name>`: rules and database work in `service.ts` (tested), form handling in `actions.ts`, screens under `src/app`.
- Every action checks the person's role and branch on the server.
- Excel files for import and export.

## Look

- Dealt by the design skill for a service business: ground `#eef0f3`, ink `#0b0c0e`, cobalt `#1f2de6`, Figtree. It fits the trade: blue pen on an answer sheet.
- In the system, blue is for actions, green for present and paid, amber for due soon, red for absent and overdue, always with a word beside the colour.
- Staff screens are made for a computer and work on a phone. Attendance and family screens are made for a phone first.

## Left to the builder

Screen layouts, wording, component structure and test design.
