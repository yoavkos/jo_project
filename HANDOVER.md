# Handing the app over to Johanna

A one-time checklist, done together at her computer and phone. Nothing here costs money.

The app stays at the same address and keeps working from your GitHub and Google Cloud project. She
only signs in with her own Google account, and her data lives in her own Drive.

```
https://yoavkos.github.io/jo_project/
```

## 1. Her devices (about 10 minutes)
1. **iPhone:**
   - In **Safari**, open the address above and tap **Share → Add to Home Screen → Add**.
   - Open the pink icon and tap **Sign in with Google**, with **her** account.
   - The app creates the sheet **Income Tracker** in her Drive.
2. **Mac:** open the same address.
   - In Safari (macOS 14 or later): **File → Add to Dock**.
   - In Chrome: the **⋮** menu → **Cast, save and share → Install page as app**.
   - Sign in with her account. It finds the same sheet.
3. **Settings** in the app:
   - Language: **Français**.
   - Check the yearly threshold (₪120,000).
4. Quick check:
   - Add an expense on the phone, then open the app on the Mac: it is there.
   - Delete that test expense.

## 2. Her starting data
5. **Classes → Schools:** her schools (Meron, Arbel, …).
6. **Classes → Groups:** each group with its school, day, hours and price per semester.
   - Choose the group's **module** (1 to 6): the app finds a registration's group by school + module.
   - A year price of ₪2,200 is ₪1,100 per semester.
7. **Students:** her current class students, with their semesters (and **Classes → Class management** to mark who paid).
8. **Private lessons → Client database:** her private clients.
   - Add packages and lessons from today on.
9. **School salary:** the months so far, if she wants them.

## 3. The registration form, in her account (about 10 minutes)
10. Sign in to Google as **her** in Chrome, open https://script.google.com and create a **New project**.
11. Paste `forms/registration-form.gs`.
    - Leave `form: ""` empty.
    - Paste her app sheet's address (app **Settings → Open it in Google Sheets**) into `appSheet: ""`.
    - Save.
12. Run `createForm`, then `connectToApp`, allowing the permissions each time. The log shows the form's links.
13. Open **Edit the form**.
    - The **École** question already lists her schools, taken from the app (those with an active group). It updates by itself every hour.
    - If you like, add her school's price and schedule texts.
    - Set its look: "Make it pink" in `forms/README.md`.
14. Send a test answer. It appears in the app under **Registrations** within seconds.
    - Dismiss it.
15. Give parents the new form's link (**Form for parents**) instead of the three old forms.
    - Close the old forms: in each, **Responses → Accepting responses: off**.

## 4. Tidy up (on your side)
16. In **your** Drive, delete the test files:
    - **Income Tracker** (your test data);
    - **Income Tracker (spike test)**;
    - the test form **Inscription — Cours de français** and its **(réponses)** sheet.
17. In **your** https://script.google.com, delete the test script project.
18. Remove the script's access to your account at https://myaccount.google.com/permissions.
19. Optional, so she doesn't depend on your account:
    - **Google Cloud:** in the "Income Tracker" project, open **IAM** and add her as **Owner**.
    - **GitHub:** add her as a collaborator on the repository.
20. The old Mac app (Python) is no longer needed. Its saved files stay in `Documents/Income Tracker Saved`.

## If something goes wrong
- **Signed out or nothing loads:** open the app again and sign in. Her data is safe in her Drive.
- **"Changed on another device":** the app reloads the latest data. Do the change again.
- **A registration has no group:** create the group with the same school and module, then press **Add** again.
