# SteadyFlow Setup Guide (Browser-Only — No Command Line Required)

SteadyFlow works straight out of the box on your computer if you unzip this folder and double-click `index.html`.
When you are ready to run it across your **Android phones and PCs** with **live two-person sync** and **live Google Calendar**, follow these 4 straightforward steps—everything is done in your web browser.

---

## Step 1: Put SteadyFlow Online (Free Permanent HTTPS Address)

Android PWA installation and Google Calendar sign-in require a normal `https://` web address. **Netlify** or **GitHub Pages** both host static apps for free with zero command-line tools.

### Option A: Netlify Drop (Fastest — ~2 minutes, private upload)
1. Go to [app.netlify.com](https://app.netlify.com/) and create a free account.
2. Open the **Sites** tab and drag-and-drop the unzipped `steadyflow-pwa` folder onto the upload area.
3. Click **Site configuration → Change site name** to give it a tidy permanent URL (for example, `https://steadyflow-home.netlify.app`).
4. **Bookmark that URL!** You will paste it into Google Cloud & Firebase below. *(Whenever you later edit `config.js` on your PC, just drag-and-drop the folder into Netlify's **Deploys** tab to update it in 5 seconds).*

### Option B: GitHub Pages (Easy web-based editing of `config.js`)
1. Go to [github.com](https://github.com), sign in, and click **New repository** (e.g., `steadyflow`, set to Public).
2. Click **uploading an existing file** and drag all files from inside `steadyflow-pwa` into the browser window, then click **Commit changes**.
3. Go to **Settings → Pages**, set **Branch** to `main` / `/ (root)`, and click **Save**.
4. Wait ~1 minute for your permanent URL: `https://<your-username>.github.io/steadyflow/`.
*(Note: Because Firebase security rules lock your database to only your two Gmail addresses, having the empty app shell on GitHub Pages does **not** expose any of your personal schedule or calendar data).*

---

## Step 2: Set Up Live Two-Person Sync (Free Firebase Spark Plan)

This allows both of you to open SteadyFlow on your phones and PCs simultaneously and see schedule edits, checklists, and Context Card changes sync in under a second.

1. Go to [console.firebase.google.com](https://console.firebase.google.com/) and click **Create a project** (e.g., `SteadyFlow`). You can turn off Google Analytics.
2. **Enable Google Sign-In:**
   - In the left menu, open **Build → Authentication → Get started**.
   - Click **Google**, toggle **Enable**, select your email as support email, and click **Save**.
   - Go to **Authentication → Settings → Authorized domains** and click **Add domain**. Add your site's domain from Step 1 (e.g., `steadyflow-home.netlify.app` or `yourusername.github.io` — without `https://`).
3. **Create the Cloud Database:**
   - Open **Build → Firestore Database → Create database**.
   - Choose a nearby location (e.g., `australia-southeast1` for Sydney) and start in **Production mode**.
   - Open the **Rules** tab, replace the contents with the text from `firestore.rules` in this folder, **swap in both of your Gmail addresses**, and click **Publish**.
4. **Copy your Web App Config:**
   - Click the gear icon (**Project settings**) → scroll to **Your apps** → click the **`</>` (Web)** icon.
   - Give it a nickname (`SteadyFlow Web`) and click **Register app**.
   - Copy the `firebaseConfig` values (`apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, `appId`).

---

## Step 3: Enable Live Google Calendar & Watch Pings

Because Firebase automatically creates a matching Google Cloud project for you, you can enable Google Calendar inside that exact same project:

1. Go to [console.cloud.google.com](https://console.cloud.google.com/) and select your **SteadyFlow** project from the top-left project dropdown.
2. **Enable the API:**
   - Open **APIs & Services → Library**, search for **Google Calendar API**, and click **Enable**.
3. **Configure OAuth Consent Screen:**
   - Open **Google Auth Platform → Branding / Audience** (or **APIs & Services → OAuth consent screen**).
   - Choose **External**, fill in App Name (`SteadyFlow`) and your email.
   - Under **Audience → Test users**, add **both of your Gmail addresses** and save. *(Leaving it in Testing mode avoids Google's public app review process; you just tap "Connect Google Calendar" occasionally to refresh).*
4. **Create the OAuth Client ID:**
   - Open **Google Auth Platform → Clients** (or **APIs & Services → Credentials → Create Credentials → OAuth client ID**).
   - Application type: **Web application**.
   - Under **Authorized JavaScript origins**, add your exact site origin from Step 1 (e.g., `https://steadyflow-home.netlify.app` or `https://yourusername.github.io` — **no trailing slash**).
   - Click **Create** and copy the **Client ID** (ends in `.apps.googleusercontent.com`).

---

## Step 4: Paste Your Keys into `config.js` & Install on Your Devices

1. Open `config.js` in any text editor (or directly in GitHub's web editor):
   - Set `enableCloudSync: true`
   - Add both Gmail addresses inside `authorizedEmails`
   - Paste your `firebase` values from Step 2
   - Paste your `googleClientId` from Step 3
   - Optionally customize `memberNames` (e.g., `me: "Russell"`, `partner: "Marina"`)
2. Re-upload the updated folder to Netlify (or click **Commit changes** on GitHub).
3. **Install on Android (Phone):**
   - Open your SteadyFlow URL in Firefox, Chrome, or Adblock Browser.
   - Tap the browser menu (`⋮`) → **Add to Home screen** (or **Install app**). It will appear on your home screen with its own SteadyFlow icon and run full-screen cleanly above Android's gesture bar.
4. **Sign In & Pick Calendars:**
   - Inside SteadyFlow, tap **Controls ▾ → Cloud & Sync Settings**.
   - Tap **Sign in with Google** (activates live two-person sync).
   - Tap **Connect Google Calendar**, then tick your personal and **Shared Family Calendar** so both appear in the slim 28px left rail, and pick which calendar should receive **Smartwatch Reminder Pings**.

---

### Helpful Tip for Shared Calendars
Keep your own separate Google accounts—no joint account needed! In Google Calendar on PC, share your family calendar with each other with **"Make changes to events"** permission. Both of you can then tick that shared calendar inside SteadyFlow's Calendar Settings, while your flexible daily schedules, routines, and Context Cards sync automatically in real time through Firebase.
