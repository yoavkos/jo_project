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
- A cheque counts on the date it was received (no due-date tracking).
- **Cash rule:** cash payments are shown in a separate **Cash** table and are
  **excluded from the threshold total**, but **included in the overall income total**.
  This is a setting (`include cash in threshold`, default: off) so it can be changed later.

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

### 4.1 Client
Name, phone (optional), note (optional), active yes/no.

### 4.2 Package (paid once, up front)
| Field             | Notes                                          |
|-------------------|------------------------------------------------|
| Client            |                                                |
| Purchase date     | = payment date                                 |
| Number of lessons | e.g. 10                                        |
| Price per lesson  | ₪                                              |
| Total             | calculated = lessons × price                   |
| Payment method    | see section 3                                  |
| Receipt status    | see section 3.1, + optional receipt number     |

A single lesson paid on the spot = a package of 1.

### 4.3 Lessons given
Entered **per client per month**: month + number of lessons.
The app takes them from the client's open package (oldest first) and shows how many remain.
If a client has no lessons left, the app warns and offers to add a new package.

### 4.4 Example
Client "Dana" buys 10 lessons × ₪150 on 3 Jan, paid by Bit.
- **Received** in January: ₪1,500 (counts toward the threshold in January).
- January: 4 lessons given → **Earned** ₪600, 6 left.
- February: 3 lessons → **Earned** ₪450, 3 left.
- Prepaid balance at end of February: 3 × ₪150 = ₪450.

Monthly row shown: `Dana | 4 lessons | ₪150 | ₪600 | 6 left in package`.

## 5. Business source B — Classes (chugim)

### 5.1 Structure
```
Semester  (e.g. "Sep 2026 – Jan 2027")
  └─ School
       └─ Group   (day + time, hours per week, price per child)
            └─ Child (enrollment)
                 └─ Payments (one or many, any method)
```

| Entity     | Fields                                                                 |
|------------|------------------------------------------------------------------------|
| Semester   | name, start month, end month (two per school year: Sep–Jan, Feb–Jun)   |
| School     | name, note                                                             |
| Group      | semester, school, group name, day, start time, hours per week, number of lessons in the semester, price per child for the semester |
| Enrollment | group, child name, parent name, parent phone (optional), start month (default = semester start), price (default = proportional, editable), note |
| Payment    | enrollment, date, amount, method, receipt status, receipt number, note |

- Both semesters use the same structure; number of lessons, hours and price can differ
  between groups, schools and semesters.
- New semester: "copy groups from previous semester" — then adjust lessons / hours / prices.

### 5.2 Joining mid-semester — proportional price
Default price = group price × months left (from start month to semester end) ÷ semester months.
Rounded to the nearest ₪1 and can be edited by hand.
Example: ₪1,000 for Sep–Jan (5 months), child joins in November → 3/5 → ₪600.

### 5.3 Calculations per child
- **Paid so far** = sum of payments.
- **Balance** = child's price − paid so far → status: Paid ✓ / Partial / Not paid.
- **Earned per month** = child's price ÷ number of months from start month to semester end.

### 5.4 Example
Group "Sunday 16:00, School A", ₪1,000 per child, Sep–Jan (5 months).
Parent pays ₪600 in September (Bit) and ₪400 in November (cash).
- **Received:** Sep ₪600 (threshold), Nov ₪400 (cash table, not in threshold).
- **Earned:** ₪200 in each month Sep–Jan.
- In October: prepaid ₪200, balance ₪400.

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
3. **Classes**
   - Semester picker → schools → groups → children.
   - Each child row: paid / balance / status color, and an "Add payment" button.
   - Filter: show only children who still owe money.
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

## 8. Data storage
One Excel file `income.xlsx` in `Documents/Income Tracker/` of the user
(Mac: `~/Documents/Income Tracker/`). It is kept **outside** the app itself, so updating
the app never touches the data. One sheet per entity, first row = column headers:
`Clients`, `Packages`, `Lessons`, `Semesters`, `Schools`, `Groups`, `Enrollments`,
`ClassPayments`, `Salary`, `Settings`.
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

## 13. Decisions log
- Cheques count on the date received; no due-date tracking.
- Second semester (Feb–Jun) uses the same structure; number of lessons per group can vary.
- Mid-semester join → proportional price by months, editable.
- Runs on her MacBook (Apple M2 chip) as a real Mac app; she has Excel for Mac.
- `income.xlsx` lives in `Documents/Income Tracker/` (moved out of the app folder for the Mac).
- Every business payment has a receipt status (issued / pending / no receipt) + accountant report.
