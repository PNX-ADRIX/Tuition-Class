# Ingenious Academy

This is the public website and management system of Ingenious Academy, a coaching academy. The office uses it for enquiries, admissions, batches, the timetable, attendance, fees, tests and notices. Parents and students see their classes, marks and fees on a phone.

| Person | What is in it for them |
|---|---|
| Owner | Everything, in every branch. Only the owner has staff accounts, branches, courses, settings and the website. |
| Manager | The daily work of one branch, including discounts, refunds and cancelled receipts. Rooms and subjects. |
| Counsellor | Enquiries, admissions, students, notices, messages and questions from families. No fees. |
| Accountant | Fees: collect money and confirm UPI payments. Student contacts and messages. |
| Teacher | Their own batches: attendance, tests, marks and notices. No fees or phone numbers. |
| Parent | Their children's timetable, attendance, marks, notices, fees and receipts. Pay by UPI, ask the office. |
| Student | The same family screens, for themselves. |

## Start it

You need Node 22.12 or newer (24 is fine). Run everything from the project folder.

```
npm install
npm run db:sample
npm run dev
```

Open http://localhost:3000/login. `db:sample` loads a made-up academy. Under the sign-in form, the "Look around as" buttons sign you in as the owner, counsellor, accountant, teacher, parent or student. The sample password is `SAMPLE_PASSWORD` in `scripts/sample-data.ts`. WhatsApp and UPI links are off in the sample.

**Where the data is.** With no `DATABASE_URL` set, a Postgres that runs inside the program keeps its files in `.data` in the project folder. Git ignores it. It updates its own tables when it opens.

**Only one program at a time can open it.** So `db:sample` and `db:owner` will not run while `npm run dev` is running. You then see:

> The local database is already open in process 1234. Stop that program (often "npm run dev") and try again.

The number is the process ID of the program that has it open. Stop that program. The number is kept in `.data/in-use-by`, and is ignored once that process has ended. If the message stays and that number belongs to some unrelated program, delete the file.

## First sign-in

This starts the real academy. The sample and real records cannot share a database.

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

## The public website

The website is fed from the system, so the office never edits code to change it.

- **Set-up, Academy:** the name, first line, about text, phone, WhatsApp number, email, office hours, and fee and refund policy.
- **Courses and fees:** a course appears when "Show on the website" is ticked.
- **Teachers:** under Set-up, Website, tick "Show on the website" for each person. Phone numbers are never shown.
- **Results:** added by the owner under Set-up, Website. A result appears only when ticked, and ticking needs the date the student agreed. That date cannot be before the result date.

`docs/website.md` lists the sentences the academy should confirm, the photographs to ask for, and how the page is built.

While the sample data is loaded, the website shows a Demo mark and asks search engines to stay away.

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

### Anywhere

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

## Decisions and accounts the academy needs

- **UPI ID.** Parents pay into it from their own UPI app and type in the reference. The accountant checks the money arrived and confirms it, which makes the receipt. The system does not check with any bank.
- **WhatsApp number.** The system writes messages. A person opens each one in WhatsApp and presses send. Parents get them only if they agreed to WhatsApp at admission.
- **Legal points.** `docs/initial-plan.md`, "Rules that change the design", lists them: age limits for enrolment, what a coaching website must publish, refunds within 10 days, no public rank lists, written consent before using a student's name or photo, no false "limited seats" or rank promises, and consent for children's data. State rules differ. The list is not legal advice; have someone who knows the academy's state confirm it.
- **Photographs.** The system has no file uploads. A developer has to add any photograph to the code, and the people in it must have agreed.

## For developers

```
src/app/          pages; (app) is the signed-in system, (site) the website
src/features/     one folder per area: service.ts holds rules, actions.ts form handling
src/lib/          money, dates, phones, sign-in, permissions, form reading
src/server/       session and form action helpers
src/db/           schema.ts and the database connection
src/ui/           shared components
drizzle/          database migrations
scripts/          sample data, owner account, migrate, check
tests/            tests, run against a throwaway database
docs/             the plan and the design
```

**Check your work.** `npm run check` runs the tests, type check and style check. `npm test fees` runs only matching test files. On a fresh copy, run `npx next typegen` first so the page types exist.

The tests use the built-in database, which runs one transaction at a time. They can't prove what happens when two people save at the same moment on a real Postgres server. Try that once on the real server before going live: two payments for one student, and two admissions into the last seat.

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

## Not in it yet

The plan and design leave these for later:

- Homework, notes and videos.
- Online tests that mark themselves, and monthly progress reports.
- Two-way chat between parents and staff (families can send questions to the office).
- Expenses and teacher pay.
- QR or biometric attendance.
- Live classes, a course shop, completion certificates and an Android app.
- File uploads.
- Automatic WhatsApp sending, which needs the academy's own Meta account.
- Card payments, which need the academy's own Razorpay account.
