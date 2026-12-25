# Ingenious Academy: initial plan

Draft 1, 25 December 2026. This draft is for you, not for your client. It covers competitors and prices, so trim it before you share it.

## The plan in short

Build one system for the academy: a public website, plus logins for the office, teachers, students, parents and the owner.

Start with what a classroom academy uses every day: enquiries, admissions, attendance, fees, marks and parent updates. That is what Classpro does. Then add online teaching and course selling, which is what Classplus does.

Nothing is built yet. The first decision is where to start (see "Three ways to start").

## What the two products do

This comes from their public pages. "Not listed" means I didn't find it on their feature pages. The product may still have it.

| Area | Classpro | Classplus |
|---|---|---|
| Enquiries and follow-up | Yes | Not listed |
| Batches | Yes | Yes |
| Timetable with clash check | Yes | Not listed |
| Attendance | By hand or biometric | Yes, with a minimum attendance rule |
| Fees | Instalments, discounts, late fees, GST receipts, online payment | Dues screen, reminders, part payment |
| Homework | Yes | Yes |
| Tests | Marks entry and results | Online tests that mark themselves, test series |
| Notes and videos | Sharing only | Study material, recorded courses, offline viewing |
| Live classes | Not listed | Yes, with recording |
| Selling courses | Not listed | Yes, with coupons and part payment |
| Messages to parents | One way | Two-way chat and groups |
| WhatsApp | Paid add-on | Listed in the ₹29,999 plan |
| Expenses and teacher pay | Yes | Not listed |
| Website for the academy | Enquiry form to add to your own site | Yes |
| Price | Not public; 7-day free trial | ₹29,999 for 1 year, ₹39,999 for 2 years |

### How each one is put together

- **Classpro** has a web panel for staff, one app for staff and one for students and parents. Fees go to the institute's own payment account. Biometric machines connect through a second program called Attendpro.
- **Classplus** is one shared system for many institutes. The login page asks for an organisation code first, then a mobile number. Its public code names these screens: batches, messages, online class, study material, tests, store and student linking. Payments go through Razorpay.
- **Ours** serves one academy, so there is no organisation code. It supports more than one branch.

### Gaps we can fix

Classpro says these on its own pages:

- Parents can't reply to messages.
- Only fee reminders, absence alerts and homework notices go out automatically. Staff send everything else by hand, including follow-up on overdue fees.
- Notes can't be changed once they are shared.
- Marks and rank only, with no custom grading.
- Message history is kept for six months.

For Classplus:

- Enquiry follow-up, timetable, expenses and teacher pay aren't on its feature pages.
- Its own guides tell buyers to ask in the demo about automatic absence alerts, attendance downloads and tests in several languages.
- Some recent Play Store reviews complain about sales calls after sign-up, slow support and extra charges. These are individual reviews, not a measured pattern.

## Three ways to start

| | What gets built first | Good when | The catch |
|---|---|---|---|
| **Classroom first** (my pick) | Website, enquiries, admissions, attendance, fees, marks, parent app | Most teaching happens in classrooms | Online course selling comes last |
| **Online courses first** | Course shop, live classes, recordings, tests | The client wants students from other cities | Video hosting and copy protection cost money from day one, and the office stays on registers |
| **Website only first** | Public site and an enquiry list | The client wants something small and quick | No attendance, fees or parent login |

I'd pick classroom first because the online features need the same student, batch and fee records. Building those first means nothing gets rebuilt later.

## What I'd build

### Stage 1: run the academy

**Public website**
- Home, courses (timings, duration, fees), teachers with qualifications, results, about, contact
- "Book a demo class" form that goes straight into the office's follow-up list, plus a WhatsApp button
- Fee, exit and refund policy pages

**Office**
- Enquiries: where each one came from, class wanted, who is following up, next call date, status (new, contacted, demo booked, joined, lost)
- Admission: turn an enquiry into a student without typing it again, with parent details, documents and consent
- Courses, batches, rooms and timetable, with a warning when a teacher, room or batch is booked twice
- Fees: instalments, discounts, late fees, cash, cheque, UPI and online payment, receipts (with GST if the academy is registered)
- Reminders before and after the due date
- Notices to one batch, one class or everyone
- Staff roles, so a counsellor or accountant sees only their own part
- Excel import for old records, and export at any time

**Teachers**
- Today's classes, attendance in a few taps, marks entry, topic covered
- Each teacher sees only their own batches

**Students and parents**
- Timetable, attendance, marks, notices, fees due with a Pay button, receipts
- One parent login for all their children
- Opens in the phone browser and can be added to the home screen, so there is no Play Store app to maintain yet

**Owner**
- One screen per branch: fees collected, fees overdue, new enquiries, admissions, attendance, seats filled

**WhatsApp alerts**
- Absent today, fee due, payment received

### Stage 2: teach better

- Homework with photo upload and teacher remarks
- Notes and videos that teachers can update after sharing
- Online tests that mark themselves, with a question bank
- Monthly progress report
- Two-way messages between parents and staff
- Expenses, and teacher pay based on lectures taken
- QR or biometric attendance

### Stage 3: sell online

- Live classes with recordings
- Shop for courses and test series, with coupons and part payment
- Protection against copying videos
- Completion certificates
- Android app in the academy's name

## What you can suggest to your client

| Suggestion | What the academy gets | Why it's a good pitch | Stage |
|---|---|---|---|
| Automatic follow-up on overdue fees and results | Staff stop chasing by hand | Classpro automates only the reminder before the due date | 1 |
| Rules pack | Refund calculator, parent consent, consent before using a student's photo or result, complaint box | Government guidelines ask for these (see below) | 1 |
| Full ownership | Own domain, own payment account, Excel export any time | No yearly contract holding their data | 1 |
| Hindi and English switch | Parents read it in their own language | Classplus treats language support in tests as a demo question | 1 |
| Parents can reply | Questions come to one inbox, with set reply hours for staff | Classpro is one way | 2 |
| Early warning | A flag when a student misses two classes, skips a test, drops in marks or pays late | Classpro shows trends in reports; here the system tells staff | 2 |
| Monthly progress report | One PDF per child on WhatsApp: attendance, marks, homework, teacher's remark | Parents see what they are paying for | 2 |
| Scholarship test | An online test on the website; everyone who registers joins the follow-up list | Brings in new enquiries | 2 |
| Parent-teacher meeting booking | Parents pick a time slot | Not listed by either product | 2 |
| Doubt desk | A student sends a photo of a question and a teacher answers; answers stay searchable | Not listed by either product | 2 |
| QR ID cards | Attendance at the gate with a phone, no biometric machine | Avoids the extra program Classpro needs | 2 |
| Referral tracking | Shows which family sent which admission, with a discount rule | Not listed by either product | 2 |
| Paper to online test | Upload a printed paper, the system drafts the test, a teacher checks it | Classplus has this and Classpro doesn't list it | 2 |

## Rules that change the design

Use this as a checklist for your client to confirm in their state. It isn't legal advice.

The Ministry of Education sent model coaching guidelines to the states in January 2024. Each state makes its own version. In August 2026 the ministry named 11 states and territories that have rules, as examples: Andhra Pradesh, Himachal Pradesh, Puducherry, Tamil Nadu, Andaman and Nicobar, Rajasthan, Jharkhand, Tripura, Assam, Nagaland and Haryana.

| Rule | What it means for us |
|---|---|
| No enrolment under 16 in the central model | **Ask about this first.** If the academy teaches up to class 10, the client must check their state's rule |
| Website shows teacher qualifications, courses, duration, fees, exit and refund policy, student numbers and admissions achieved | These become fixed parts of the website |
| Unused fees go back within 10 days when a student leaves | Refund calculator in the fees screen |
| Batches aren't split by marks, and test results aren't made public | Each student sees only their own result, and there is no public rank list |
| Written consent, taken after the student succeeds, before using a name, photo or testimonial in an advert | Consent record linked to the results page |
| No false "limited seats" pressure and no rank guarantees | No fake countdowns; seat numbers come only from real batches |
| A child's data needs a parent's verifiable consent, with some room for education. The rules were notified on 14 November 2025 with 18 months to comply, which ends in mid-May 2027 | Parent consent step at admission, plus data export and delete |

## Costs your client pays to other companies

| Item | Price | Checked where |
|---|---|---|
| Online payments (Razorpay as the example) | 2% + GST per payment, so ₹236 on a ₹10,000 fee | Razorpay's pricing page |
| WhatsApp alerts | ₹0.115 + GST per fee or attendance message, so about ₹690 + GST for 6,000 messages. A WhatsApp provider may add its own fee | Two Indian pricing guides from November and December 2026. Meta's page confirms it charges per delivered message |
| WhatsApp replies to parents | First 1,000 a month free, then the same ₹0.115 + GST | Meta's page for the free limit, the two guides for the rate |
| WhatsApp promotions | ₹0.86 + GST per message | The same two guides |
| Hosting, SMS, video storage, Play Store | Not checked yet | Depends on where we start |

Your client may ask why they shouldn't just buy Classplus at ₹29,999 a year. A good answer is that they get their own website and data, the enquiry and office tools Classplus doesn't list, and the suggestions above.

## What I couldn't check

- Nothing behind either login. Everything here is from public pages, help-centre titles, app listings and reviews. Classpro's help articles are videos, which I didn't watch.
- The ministry's guideline document itself. Its site refused my reader, so the age, refund, batch and results rules come from a Careers360 report and government press releases.
- Meta's own rate card for India. The WhatsApp rates come from third-party guides that agree with each other.
- Your Chrome "UI/UX" tabs. The Claude extension isn't connected, so I could only confirm GSAP.

I'll use these products for ideas only. The design, wording and code will be our own.

## What to ask your client

1. Which classes, boards or exams do you teach, and are any students under 16?
2. Which city and state are you in, and how many branches do you have?
3. How many students and teachers?
4. Classroom only, online only, or both?
5. What do you use today: registers, Excel, Classpro or something else?

## Classpro's full staff task list

Taken from its help centre. We can use it as a checklist when we design the screens.

1. Branch details
2. Settings: academic year, standards, subjects, topics, fee receipts
3. Automatic message settings
4. Users and roles
5. Teachers: login, schedule, salary
6. Courses and extra fees
7. Batches: ID cards, transfers
8. Students: admission, instalments, payments, profile
9. Leads and enquiries: assign, follow up, convert
10. Lectures and attendance
11. Assignments: create, submit, review
12. Exams: single subject and multiple subjects
13. Expenses: vouchers, categories, vendors
14. Reports
15. Messages: SMS, email, app
16. Documents and videos
17. Bulk import and export
18. Biometric attendance (Attendpro)
19. Website enquiry form
20. Billing and SMS balance
21. Payment gateway
22. Troubleshooting

## Sources

**Classpro**
- [Notifications: automatic and manual messages, replies, WhatsApp](https://www.classpro.in/features/notification.html)
- [Fee management](https://www.classpro.in/features/fee-management.html)
- [Sharing notes](https://www.classpro.in/features/share-notes.html)
- [Student performance and grading](https://www.classpro.in/features/student-performance.html)
- [Biometric attendance](https://www.classpro.in/features/biometric-attendance.html)
- [FAQ](https://www.classpro.in/faq.html)
- [Help centre](https://zohodesk.classpro.in/portal/en/kb/classpro)

**Classplus**
- [Login page](https://web.classplusapp.com/login)
- [App features](https://classplusapp.com/app-features.html)
- [Feature guide](https://classplusapp.com/growth/must-know-classplus-app-features/)
- [Prices, in its Graphy comparison](https://classplusapp.com/growth/classplus-vs-graphy/)
- [Attendance guide for multi-branch coaching](https://classplusapp.com/growth/student-attendance-software-multi-branch-coaching/)
- [Multilingual test guide](https://classplusapp.com/growth/multilingual-online-test-portal/)
- [Student retention guide, with the early warning signs](https://classplusapp.com/growth/student-retention-strategies-coaching/)
- [Play Store listing and reviews](https://play.google.com/store/apps/details?id=my.classroom.app)

**Rules**
- [Ministry of Education reply on coaching rules, 12 August 2026](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2298513)
- [Coaching advertising guidelines, 13 November 2024](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2073013)
- [Data protection rules, 17 November 2025](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2190655)
- [Careers360 report on the coaching guidelines](https://news.careers360.com/no-student-below-16-rank-guarantee-performance-based-batches-public-results-norms-for-coaching-centres-moe)

**Costs**
- [Razorpay pricing](https://razorpay.com/pricing/)
- [Meta's WhatsApp pricing page](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing)
- [India WhatsApp rates, December 2026](https://productgrowth.in/tools/engagement/whatsapp-business-platform/)
- [India WhatsApp rates, second guide](https://amomic.in/blog/whatsapp-business-api-pricing-india)
