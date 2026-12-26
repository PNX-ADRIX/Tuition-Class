# Classroom-first system: build plan

> Run in one session, task by task. Tick a step when its test has passed. Commit and push to `main` after every task.

**Goal:** a working public website and management system for one coaching academy.

**Architecture:** one Next.js app. Rules live in plain functions under `src/features/*/`, tested against an in-memory Postgres. Pages and form actions call those functions after checking the person's role and branch.

**Tech stack:** Next.js 16, React 19, TypeScript, Tailwind 4, Drizzle, Postgres (PGlite locally), Vitest, Zod.

**Spec:** `docs/superpowers/specs/2026-12-25-classroom-first-design.md`

## Global constraints

- Money is whole paise. Dates are `YYYY-MM-DD` strings in India time. Times are `HH:MM`.
- Service functions take `db` first, then `actor`, then the input. They throw `UserError` with a plain sentence when the person can fix the problem.
- No page or action trusts an id from the browser without checking it belongs to the actor's branch, batch or child.
- Commits are authored by `ayshrosine <ayushsatyawanbisen@gmail.com>`, with no assistant attribution lines.
- No sample fact in the code of the public website.

## Review focus

1. Two people take a payment for the same student at the same moment: the balance and receipt numbers must stay right.
2. A parent edits the address bar to another child's id: they get "not found".
3. An absence is corrected to present after the message was written: the parent must not be told the child was absent.
4. A phone number typed as `+91 98765-43210` must match the same parent stored as `9876543210`.
5. An Excel sheet with a blank row, a date typed as text, or a duplicate student must not be half-imported.

Each line has its test in the task that owns the code (5, 2, 5, 1, 9).

## Tasks

### 1. Foundation
- [x] `src/lib/money.ts`: `formatRupees(paise)`, `parseRupees(text): number | null`, `splitEvenly(paise, parts): number[]`
- [x] `src/lib/dates.ts`: `todayInIndia(now?)`, `addDays`, `addMonths`, `weekdayOf` (1 = Monday), `financialYear`, `formatDate`, `daysBetween`, `overlaps`
- [x] `src/lib/phone.ts`: `normalisePhone(text): string | null` (review focus 4)
- [x] `src/db/schema.ts`, `src/db/client.ts` (`getDb()`), `drizzle/` migrations, `tests/helpers/db.ts` (`testDb()`)
- [x] `src/lib/auth/*`: `hashPassword`, `verifyPassword`, `signIn`, `readSession`, `endSession`, `changePassword`
- [x] `src/lib/permissions.ts`: `can(role, permission)`
- [x] Sign-in page, change-password page, staff shell

### 2. Enquiries
- [x] `createEnquiry`, `updateEnquiry`, `addNote`, `listEnquiries`, `followUpsDue`
- [x] Public booking form with a spam trap and a limit per phone number (a server action, so no `POST /api/enquiries` was needed)
- [x] Screens: list, one enquiry with its history, new enquiry

### 3. Courses, batches, timetable
- [x] `findClashes(candidate, existing)` for teacher, room and batch
- [x] `addSlot`, `removeSlot`, `classesOn(db, filter)`, `cancelClass`, `addExtraClass`
- [x] Screens: courses, batches, one batch, weekly timetable, rooms

### 4. Admissions and students
- [x] `admitStudent` in one transaction: student, parent login (reused for brothers and sisters), consent, enrolment, fee plan, enquiry marked joined
- [x] `moveToBatch`, `markLeft`, `studentsFor(actor)`
- [x] Screens: admission form, student list, student page

### 5. Attendance and messages
- [x] `saveAttendance`, `attendanceSummary`, message written on absence and withdrawn on correction (review focus 3)
- [x] `queueMessage`, `markSent`, `whatsappLink`
- [x] Screens: today's classes, mark attendance, messages waiting

### 6. Fees
- [x] `buildLedger`, `refundOnLeaving`, `gstInside`, `remindersFor`
- [x] `recordPayment` with a locked plan and ordered receipt numbers (review focus 1), `cancelPayment`, `addCharge`, `giveDiscount`, `recordRefund`
- [x] UPI claims: `claimPayment`, `confirmClaim`, `rejectClaim`
- [x] Screens: fees due, student fees, receipt for printing, claims to confirm

### 7. Tests and marks
- [x] `createExam`, `saveMarks`, `publishExam`, `resultsFor(student)`
- [x] Screens: tests, marks entry

### 8. Notices, questions, family screens
- [x] `childrenOf(actor)` and the not-found rule (review focus 2)
- [x] Screens: home, timetable, attendance, marks, fees, notices, ask the office

### 9. Owner, reports, set-up
- [x] `ownerNumbers(db, filter)`; dashboard
- [x] Excel import with a preview (review focus 5) and exports
- [x] Staff accounts, settings, rooms and branches, website details

### 10. Public website
- [ ] Design skill run: copy, plan, deal, build, checks, `GATE: PASS`

### 11. Finish
- [x] Browser walk-through as each role, on a computer and a phone width
- [ ] Self-review of the whole change, README, final push
