# Income Tracker — Specification (v0.3, draft)

## 1. Goal & users
A small local app to record and view income from two places:
her **business** (registered as *osek zair*) and her **salaried job**.

Main questions the app answers:
1. **Am I under the yearly threshold?** (₪120,000 for the business, per calendar year)
2. **Is my monthly income stable?**
3. **Who still owes me money, and how many lessons are left in each package?**

- One user, on her **MacBook**. She has no technical background:
  she clicks an icon in the Dock and the app opens. No terminal, no installing Python.
- Offline, no login. Data lives in an Excel file on the same Mac.
- Developed and tested on Windows; the code must run the same on both.

## 2. Core idea: two lenses on the same money
Money often arrives before the work is done (a lesson package, a semester paid in September).
So every business amount is tracked in two ways:

| Lens          | Question                       | When it counts                                    | Used for                  |
|---------------|--------------------------------|---------------------------------------------------|---------------------------|
| **Received**  | When did the money come in?    | Payment date                                      | Yearly threshold          |
| **Earned**    | When was the work done?        | Private: month lessons were given. Classes: semester price spread evenly over its months | Monthly stability |

Two derived balances make the gap visible:
- **Prepaid** = received but not yet earned (lessons left in packages, rest of the semester).
- **Owed** = earned or agreed, but not yet paid (class balances not paid yet).

## 3. Payment methods
Cash · Cheque · PayBox · Bit · Bank transfer.

- Every payment has: date, amount (₪), method, **receipt status**, optional note.
- A cheque counts on its **due date**: one cheque per semester, entered with the date written on it.
- **TWINT** (private lessons only) is money from abroad: typed in francs, kept as francs × 4 in shekels, and
  counted only in Personal — never in the business, the threshold or the accountant report.
- **Declared rule (v1.0, replaces the old cash setting):** a business payment is **declared**
  (counts for the accountant and the yearly threshold) unless it is cash without an issued
  receipt. Cash with "receipt pending" or "no receipt" is **not declared** until the receipt is
  issued. Every payment, declared or not, counts in the personal estimated income (section 7a).
  The school salary is never part of the business: not declared, not in the threshold.

### 3.1 Receipt status
Every business payment (package or class payment) has one of:

| Status              | Meaning                                         |
|---------------------|-------------------------------------------------|
| **Receipt issued**  | A receipt was issued — optional receipt number  |
| **Receipt pending** | A receipt should be issued but wasn't yet       |
| **No receipt**      | A deal without a receipt                        |

- New payments default to **Receipt pending**.
- Dashboard shows a counter "N payments waiting for a receipt" (click → list).
- Monthly and yearly summaries break totals down by receipt status × payment method,
  so the numbers for the accountant are ready (see screen 10).

## 4. Business source A — Private lessons

*(v0.4 — rebuilt after the user's review: a client database kept apart from lessons and
packages; lessons are recorded one by one with a date.)*

### 4.0 Three separate things
```
Clients   (the client database — only people, no money)
Packages  (a client paid up front for N lessons)
Lessons   (a lesson that happened, on a date — from a package, or paid on the spot)
```

### 4.1 Client (database)
| Field            | Notes |
|------------------|-------|
| Name             | required — the student |
| Parent name      | optional, when the student is a child |
| Phone            | optional |
| Email            | optional |
| Address          | optional |
| Price per lesson | the client's usual price; fills in automatically in lesson and package forms, can be changed there |
| Note             | optional |
| Active           | inactive clients are hidden from the pickers but keep their history |

Clients are added, edited and deactivated **only** in the client database. A client with lessons
or packages can't be deleted, only made inactive.

### 4.2 Package (paid once, up front)
Client (picked from the database), payment date, number of lessons, price per lesson (default:
the client's price), total = lessons × price, payment method, receipt status + number, note.

### 4.3 Lesson (one row per lesson, with a date)
Client, date, number of lessons (default 1, e.g. 2 for a double lesson), note, and how it is paid:
- **From a package** — taken from the client's packages, oldest first. If no lessons are left, the
  form warns and offers to add a package.
- **Paid on the spot** — price (default: the client's price), payment method, receipt status +
  number. It counts as received and earned on the lesson date.

### 4.4 Entering lessons and packages
"+" → **Private lesson** opens a pop-up with two tabs: *Lesson* and *Package*. The client is
picked from the database; a small "new client" link opens the client form in a small window,
and the new client is selected right away. Nothing else about clients is edited there.

### 4.5 Example
Dana (₪150 per lesson) buys 10 lessons on 3 Jan 2027 by Bit; lessons on 7, 14, 21, 28 Jan from
the package; on 2 Feb one extra lesson paid on the spot in cash.
- **Received:** Jan ₪1,500 (threshold). Feb ₪150 cash (cash table, not in threshold).
- **Earned:** Jan 4 × 150 = ₪600 (6 left). Feb ₪150 (still 6 left).
- **Prepaid** at end of January: 6 × ₪150 = ₪900.

## 5. Business source B — Classes (chugim)

*(v0.6 — rebuilt after the user's review: a database of schools, groups and students in separate
tabs, plus a "Class management" tab per semester.)*

### 5.1 School year and semesters
A school year has two semesters, the same for every school:
- **S1**: 1 September (previous year) – 31 January. **S2**: 1 February – 30 June.
- These are the default dates; they can be changed for each semester.
- A school year is created with its two semesters ("+ School year"), or on its own the first time
  a student is put in one of its semesters.

### 5.2 Database (separate tabs)
| Tab       | Fields |
|-----------|--------|
| Schools   | name, address, note |
| Groups    | school (chosen from the school list), grades (e.g. "1st–3rd"), level (e.g. A1), day, from–to time (24-hour, 5-minute steps; the end starts as start + 45 min), **price per semester**, note, active |
| Students  | the same details as a private client (name, parent, phone, email, address, note, active) + **group** + **semesters** (tick S1, S2, …) |

- Students are a separate list from the private-lesson clients. In the student form the school is
  chosen first, then one of that school's groups.
- Tabs: **Class management** alone on the left; the database tabs **Schools | Groups | Students** on the right.
- Ticking a semester enrolls the student in it, in their group, at the group's price.
  Unticking is refused once that semester is marked paid.
- Moving a student to another group moves their current and coming semesters; past semesters keep
  the group they were in.

### 5.3 Class management (one semester at a time)
Pick a semester → the schools that have students in it → open a school → its groups → open a group
→ its students with the semester's payment: **Paid ✓ / Not paid**, and **Edit**.
Edit (one student, one semester): start date, price, paid yes/no with date, method, receipt and
receipt number, note.

### 5.4 Money
- **Price** = the group's price per semester. A student who starts late pays pro rata by days:
  price × days from their start date to the semester end ÷ days in the semester, rounded to ₪1,
  editable. Example: ₪1,000 for 1 Sep 2026 – 31 Jan 2027 (153 days); starts 1 Nov (92 days) → ₪601.
- **Paid** = yes/no for the whole price (no partial payments). Received counts on the payment date.
- **Earned per month** = price × days of the month inside the student's period ÷ days in the period.
  Example: Sep ₪196, Oct ₪203, Nov ₪196, Dec ₪203, Jan ₪203.
- **Owed** = prices of the semesters not paid yet.

## 5a. Expenses
One row per expense: name, description, payment date, amount, category (teaching materials,
software & subscriptions, equipment, travel, phone & internet, training, marketing, other),
payment method (credit card, Bit, PayBox, transfer, cash, cheque), receipt / invoice yes/no.
**Spread over months:** an expense can be spread over N months (a yearly Zoom subscription: 12);
it then costs amount / N in each month from the month it was paid. The Expenses page shows, per
month: the month's cost (spread parts), the money paid out, and the cost so far this year.
Expenses don't change the income threshold.

## 6. Salary
One entry per month: month, net amount (₪), note.
Not part of the business threshold; included in the overall total.

## 7. Screens
Every screen: header with navigation and an **EN / FR** toggle.

1. **Dashboard (home)**
   - Threshold gauge: received this year (non-cash) / ₪120,000, with %.
     Colors: green < 80%, orange 80–95%, red > 95%.
   - **Room left** = ₪120,000 − received so far, and **safe monthly average**
     = room left ÷ months left in the year.
   - This month: earned vs received (business), salary, total.
   - Prepaid balance and owed balance.
   - "N payments waiting for a receipt".
   - Quick actions: log lessons, add payment, add package, add salary.
2. **Private lessons**
   - Clients list with lessons left in their current package.
   - **Monthly lessons grid**: pick a month → one row per active client → type the number
     of lessons → save. (Fast monthly entry.)
   - Client page: packages, lessons history, remaining.
3. **Classes** (v0.6) — see section 5: tabs **Schools | Groups | Students | Class management**.
   The "+" menu: **Class enrollment** (a new student) and **Class payment** (mark a semester paid).
4. **Salary** — list of months + add/edit.
5. **Monthly summary** — month picker:
   - Private lessons table (client, lessons, price, earned, left in package).
   - Classes table per school/group (children, earned this month, received this month).
   - Payments received this month, by method.
   - Totals: business earned, business received, cash, salary, overall.
6. **Yearly summary** — 12-month table (earned, received, cash, salary, total)
   + year totals + comparison with previous year.
7. **Charts**
   - **Stability chart:** bars = earned per month (stacked: private / classes),
     line = received per month, dashed line = average earned. Shows at a glance
     that income is stable even when payments arrive in lumps.
   - **Threshold chart:** cumulative received during the year vs the ₪120,000 line.
8. **Cash** — all cash payments with monthly and yearly totals.
9. **Settings** — threshold amount, include-cash-in-threshold, language, payment methods list.
10. **Accountant report** — pick a period (month / quarter / year):
    - Table of totals: rows = payment method, columns = Receipt issued / Receipt pending /
      No receipt, plus totals.
    - Full list of payments in the period (date, payer, source, amount, method,
      receipt status, receipt number).
    - "Export to Excel" button → a separate file ready to send.

All records (clients, packages, lessons, groups, children, payments, salary)
can be added, edited and deleted from the app.

## 7a. Summaries tab (v1.0 — replaces screens 5–8)
One page, one **period picker: month or year** (no quarter). Every number on the page is for that
period. Two parts, each answering one question, then the charts.

**Part 1 — The business** ("where does the business stand for the accountant and the threshold?")
- **Money in** (by payment date, business only), two lines: **declared** and **not declared**
  (cash without an issued receipt). Months can jump — e.g. semester payments in September.
- **Yearly threshold** — declared only.
- **Work done** (earned): private lessons by client (lessons given), classes by group (semester
  price spread over its days). Includes all cash.
- **Expenses** — spread expenses count their monthly part.
- **Business profit** = work done − expenses (no school salary).
- **Owed and prepaid** — who hasn't paid yet, and money paid for work not done yet.

**Part 2 — Overall** (Johanna's own picture: "what do I make a month?")
- **Estimated monthly income** = business work done (all cash included) + school salary.
- **Money in** — the business, plus the school salary on its own line.
- **After expenses** = estimated income − expenses.

**Charts** — the trend over the year, and the threshold (declared only).

## 8. Data storage
One Excel file `income.xlsx` in `Documents/Income Tracker/` of the user
(Mac: `~/Documents/Income Tracker/`). It is kept **outside** the app itself, so updating
the app never touches the data. One sheet per entity, first row = column headers:
`Clients`, `Packages`, `Lessons`, `Schools`, `Groups`, `Semesters`, `Students`, `Enrollments`
(student × semester, with the payment), `Salary`, `Settings`. Class data from an older version is
not converted (there was none to keep); a file with an older classes layout opens with empty classes.
Each row has an `id` column so sheets can reference each other.
All totals are calculated by the app — not stored.

Constraints:
- The app must not write while the file is open in Excel → clear message
  "Close income.xlsx in Excel and try again."
  (Windows: the file is locked. Mac: Excel does not lock it, so the app checks for
  Excel's `~$income.xlsx` marker file next to it.)
- Backup copy before every write, in a `backups` folder (keep the last 30).

## 9. Language
- Default English; one click to French; choice saved in `Settings`.
- All UI text in two dictionaries (`en`, `fr`).
- Dates and numbers formatted per language (EN `1,234.50` — FR `1 234,50`). Currency always ₪.

## 10. Tech stack & delivery
- Python + Flask (local server, `127.0.0.1` only), openpyxl (Excel), HTML/CSS pages,
  Chart.js bundled locally.
- **pywebview** shows the pages in the app's own window (no browser tab).
  Closing the window quits the app.
- **Mac app:** packaged with PyInstaller into `Income Tracker.app`, built automatically on a
  GitHub Actions Mac machine, downloaded as a zip from the repo's Releases page.
- **Install (once, done by the husband):** drag the app to Applications, approve it once in
  System Settings → Privacy & Security → "Open Anyway" (the app is not signed by Apple),
  pin it to the Dock.
- **Updates:** download the new zip, replace the app. Data is untouched.
- Exports (accountant report) are saved to `Documents/Income Tracker/exports/`
  and the folder opens in Finder.

## 11. Out of scope (v1)
Expenses, multiple currencies, multiple users, phone/cloud access, issuing receipts.

## 12. Open questions
None at the moment.

## 12a. Starting year: 2027
- **2027 is the first year the app tracks.** Home, summaries, charts and the accountant report
  start at January 2027; the year pickers never go before 2027.
- **2026 entries are background only.** Payments and packages from 2026 may be entered so that
  money paid in advance (a semester paid in September 2026, a package bought in December 2026)
  shows up correctly in the *earned* and *prepaid* numbers of 2027 months. They never count
  toward the 2027 threshold, and 2026 is not shown as a year of its own anywhere.
- **The home screen shows the current month** (changed 1 Dec 2026, on every device), as do the
  other screens' month pickers; the threshold card is for the current month's year.

## 13. Decisions log
- Cheques count on their due date (19 Dec 2026; before: the date received).
- Second semester (Feb–Jun) uses the same structure; number of lessons per group can vary.
- Mid-semester join → proportional price by **days** (v0.4), editable.
- Runs on her MacBook (Apple M2 chip) as a real Mac app; she has Excel for Mac.
- `income.xlsx` lives in `Documents/Income Tracker/` (moved out of the app folder for the Mac).
- Every business payment has a receipt status (issued / pending / no receipt) + accountant report.
- v0.5: classes rebuilt — semesters belong to each group, children enroll per semester with one-click
  carry-over, payments entered separately ("Class payment" in the + menu), earned spread by days.
- v0.6: classes as a database (Schools / Groups / Students tabs) + Class management per semester;
  global S1/S2 semesters per school year; price per group; paid yes/no with payment details.
- v0.7: the + button removed; one-screen dashboard; pink La Maitresse Decolle logo; Expenses.
- v1.0 (web app): Summaries rebuilt as one page — period picker (month / year), Part 1 the business
  (money in declared / not declared, threshold, work done, expenses, business profit, owed and
  prepaid), Part 2 overall (estimated monthly income with the school salary, money in, after
  expenses), then charts. "Declared" = every business payment except cash without an issued
  receipt; it drives the threshold and the accountant. The include-cash setting goes away.
- 1 Dec 2026: the dashboard (and the expenses page) open on the current month, no longer on January 2027.
- 19 Dec 2026, with Johanna: class work stays spread by days; "Trial only" turns an enrollment into ₪65,
  removes the later semesters and deactivates the student; TWINT added as above.
