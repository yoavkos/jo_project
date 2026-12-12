# Registration form

`registration-form.gs` builds one Google Form for all the registrations: classes at each school,
and private lessons. It also builds the form's responses sheet. Its questions match the app's data,
so the app can later turn each answer into a student or a client (see SPEC, the Forms inbox).

It is free. It runs in the Google account that should own the form: yours for now, and hers at the
handover.

## Run it (about 5 minutes)
1. Open https://script.google.com and click **New project**.
2. Delete the little `function myFunction() {}` that is already there.
3. Paste the whole content of `registration-form.gs`.
4. Optional: change the schools, groups or texts in `CONFIG` at the top.
5. Click **Save** (the disk icon).
6. In the function list next to **Run**, choose `createForm`, then click **Run**.
7. The first time, Google asks for permission:
   - Click **Review permissions** and choose the account.
   - You may see "Google hasn't verified this app". That is your own script: click **Advanced**, then **Go to … (unsafe)**.
   - Click **Allow**.
8. When it finishes, the **Execution log** at the bottom shows three links:
   - **Form for parents**: send this one to parents.
   - **Edit the form**: to look at it or change texts.
   - **Responses sheet**: answers arrive here.

Every run of `createForm` makes a **new** form. To start over, delete the old form and sheet from Drive.

## Make it pink
A script can't set a form's look, so do this once in the form editor (`updateForm` doesn't touch it):
1. Click **Customize theme** (the palette icon at the top).
2. **Header → Choose image → Upload**: `forms/form-header.png`.
3. **Color → +** (custom): `8C3D58`. **Background**: the lightest pink.

## Change the form you already have
After a change in the script, run `updateForm` instead. It rebuilds the questions in the same form:
the link for parents and the connection to the app stay, and the schools come from the app. Other changes made
by hand in the Forms editor are replaced by what the script says.

If you paste a newer copy of the script, fill in `appSheet` again before running.

## Connect it to the app (once, after the form exists)
The app can see only its own sheet, so the script copies each answer into the app sheet's
**Registrations** tab.
1. In the app, open **Settings** and click **Open it in Google Sheets**. Copy that page's address.
2. In the script, paste the address between the quotes of `appSheet: ""`.
   - If the form was made with an older copy of the script, also paste the form's edit address into `form: ""`.
3. Save. Choose `connectToApp` in the function list next to **Run**, then click **Run**, and allow the new permission (form triggers).

Earlier answers are copied at once. From then on, every new answer appears in the app's
**Registrations** screen by itself.

The form and the app's sheet must be in the same Google account: yours for now, and hers at the handover.

## Rules once parents use it
- **Don't rename questions.** Each question becomes a column the app reads.
- **Schools come from the app.** The **École** list shows every school that has an active group, and updates by itself once an hour. Don't edit it by hand.
  - To update at once, run `syncSchools` in the script.
  - To hide a school from parents, untick **Active** on its groups.
- **The modules** are `Module 1` to `Module 6`, as in the app. The explanation next to each one is its `about` in `CONFIG`; after changing it, run `updateForm`.
- **The app finds the group** by school + module. When a school has two groups with the same module, she chooses. The day, the hours and the price come from the group in the app, not from the form.
