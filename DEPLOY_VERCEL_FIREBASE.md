# Ever New EV Group — Vercel + Firebase (Spark Free Plan) Guide

Ready to deploy directly on **Vercel** + **Firebase Spark Plan** (zero Blaze plan / **no Firebase Storage required**).

---

## 1. Create & Configure Firebase Project (Spark Free Plan)
1. Go to [Firebase Console](https://console.firebase.google.com/) and open your project (e.g., `ever-new-ev-group`).
2. **Authentication**
   - Enable **Email/Password** sign-in provider.
   - Enable **Google** sign-in provider (select a support email and save).
   - Add your domains to *Authentication → Settings → Authorized domains*:
     - Your Vercel production domain (e.g., `ever-new-ev.vercel.app`)
     - Any custom domain (e.g., `booking.evernewev.com`)
     - `localhost` (for local development)
     - Your preview domain if testing Google Sign-In there
3. **Cloud Firestore** (Spark free tier — no Storage needed)
   - Create a Firestore database in production mode (e.g., `asia-southeast1` Singapore).
   - Collections used by the app: `cars`, `trips`, `bookings`, `users`, `admins`.
   - Deploy `firestore.rules` (see step 5 below).
   - Sign in as **`evernewev.app@gmail.com`** via the **Profile** tab → open **Admin Console** → click **Seed Initial Data** (shown automatically when `cars` and `trips` are empty) to populate initial vehicles, trips, and the owner admin record.
4. **Car Photos (No Storage Bucket)**
   - In **Admin Console → Fleet Management**, either paste an HTTPS `photoUrl` **or** upload a photo file. The app compresses uploads client-side (`max 700px`, JPEG `0.7`, under `250 KB`) and stores them safely as `photoDataUrl` inside the Firestore `cars` doc.
5. **Deploy Security Rules**
   ```bash
   npx firebase-tools login
   npx firebase-tools use --add
   npx firebase-tools deploy --only firestore:rules
   ```

---

## 2. Deploy on Vercel
1. Push this repository to GitHub / GitLab / Bitbucket.
2. In [Vercel](https://vercel.com/new): **Add New → Project** and import your repository.
   - Vercel automatically reads `vercel.json`:
     - **Framework Preset:** Vite
     - **Build Command:** `npm run build`
     - **Output Directory:** `dist`
     - SPA fallback rewrites to `/index.html` and PWA/asset cache headers are preconfigured.
     - `Cross-Origin-Opener-Policy: same-origin-allow-popups` is set so Firebase Google Sign-In popups work cleanly.
3. Go to **Project Settings → Environment Variables** and add these for *Production* (and *Preview* if needed):
   - `VITE_FIREBASE_API_KEY`
   - `VITE_FIREBASE_AUTH_DOMAIN`
   - `VITE_FIREBASE_PROJECT_ID`
   - `VITE_FIREBASE_STORAGE_BUCKET` *(optional on Spark plan)*
   - `VITE_FIREBASE_MESSAGING_SENDER_ID`
   - `VITE_FIREBASE_APP_ID`
   - *(Optional)* `VITE_FIREBASE_DATABASE_ID` (leave blank for `(default)`)
4. Click **Deploy** (redeploy after changing any `VITE_FIREBASE_*` variable because Vite embeds them at build time).

---

## 3. Troubleshooting Login Issues
- **`auth/unauthorized-domain`**: Add your Vercel domain (e.g., `your-app.vercel.app`) to *Firebase Console → Authentication → Settings → Authorized domains*.
- **`auth/operation-not-allowed`**: Enable **Google** and/or **Email/Password** under *Firebase Console → Authentication → Sign-in method*.
- **`auth/invalid-credential` / `auth/user-not-found`**: Switch to **Create Account** to register the email first, or verify the password set in *Firebase Console → Authentication → Users*.
- **`auth/popup-blocked`**: Allow popups for your Vercel site in the browser settings, then try **Continue with Google** again.
- **Data not loading from Firestore**: Run `npx firebase-tools deploy --only firestore:rules` so public reads for `cars` and `trips` are enabled.

---

## 4. Launch Checklist
- [ ] Vercel domain added to **Firebase Authorized Domains**.
- [ ] **Google** and **Email/Password** providers enabled in Firebase Auth.
- [ ] `firestore.rules` deployed via Firebase CLI.
- [ ] Replace any demo/weak passwords in Firebase Auth with strong production passwords.
- [ ] Add any additional dispatch staff emails under **Admin Console → Admins**.
- [ ] Test **Google Sign-In**, **Email/Password Sign-Up**, and concurrent seat booking on the live Vercel HTTPS URL.
- [ ] Install the PWA on Android Chrome and iPhone Safari over HTTPS.
