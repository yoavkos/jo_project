# One-time setup for the web app

This setup is done once, by the developer, on the developer's own accounts. She never sees any of it: she only signs in with her Google account.

Everything here is free, and no credit card is needed.

The app will live at:

```
https://yoavkos.github.io/jo_project/
```

## A. GitHub (about 2 minutes)
1. Open https://github.com/yoavkos/jo_project, then **Settings → General**. At the bottom, under **Danger Zone**, use **Change visibility** to make the repository **Public**.
   - GitHub Pages is free only for public repositories.
   - The repository holds code only. There's no data and no passwords, and the demo names are made up.
   - Note: the author name and email on each commit become visible too.
2. Go to **Settings → Pages**. Under **Build and deployment → Source**, choose **GitHub Actions**.

## B. Google Cloud (about 15 minutes, on your Google account)
1. Open https://console.cloud.google.com and accept the terms if asked.
2. In the project picker at the top, choose **New project**. Name it `Income Tracker` and click **Create**, then make sure it's the selected project.
   - Skip any billing offer; it isn't needed.
3. Go to **APIs & Services → Library** and enable both of these:
   - **Google Sheets API**
   - **Google Drive API**
4. Go to **Google Auth Platform** (it may be called **OAuth consent screen**) and click **Get started**:
   - **App name:** `Income Tracker`. **Support email:** yours.
   - **Audience:** **External**.
   - **Contact email:** yours.
   - Agree to the policy and click **Create**.
5. Go to **Data access → Add or remove scopes**. Find and tick:
   ```
   https://www.googleapis.com/auth/drive.file
   ```
   Click **Update**, then **Save**.
   - This scope lets the app see only the files it creates, and nothing else in Drive.
6. Go to **Audience → Publish app** and confirm, so the status becomes **In production**.
   - With only the drive.file scope, Google needs no review.
   - In "Testing" mode, sign-ins would expire every 7 days, and only listed users could sign in.
7. Go to **Clients → Create client**:
   - **Application type:** **Web application**. **Name:** `Income Tracker web`.
   - **Authorized JavaScript origins:** add both of these:
     ```
     http://localhost:5173
     https://yoavkos.github.io
     ```
   - **Authorized redirect URIs:** add both of these, including the trailing slash:
     ```
     http://localhost:5173/
     https://yoavkos.github.io/jo_project/
     ```
   - Click **Create**.
8. Copy the **Client ID**. It ends with `.apps.googleusercontent.com`. The client secret isn't used, so don't share it.
   - The Client ID goes into `web/.env`.

## C. Testing on the iPhone (after it is published)
1. In **Safari**, open the app address above.
2. Tap **Share → Add to Home Screen → Add**.
3. Open the new icon and tap **Sign in with Google**. Allow access, then add a row.
4. On the computer, open the same address and sign in. The row is there, and it also appears in **Google Drive → Income Tracker (spike test)**.

## Handing it over to her later
She opens the same address and signs in with her own Google account. The app creates its sheet in **her** Drive. Your test sheet stays in yours.
