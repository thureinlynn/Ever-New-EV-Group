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

## 3. Connect a Custom Subdomain from Squarespace (Keep Root Nameservers)
Do **not** change Squarespace root nameservers or root `@` / `www` records. Only add DNS records for your chosen subdomain (example below uses `app.<domain>`):

### Option A — Vercel (Active target with `vercel.json`)
1. In **Vercel → Project Settings → Domains**, add `app.<domain>`.
2. In **Squarespace → Domains → DNS Settings → Custom Records**, add the **exact** record Vercel displays (no trailing dot):
   - **Type:** `CNAME` · **Host:** `app` · **Data:** value shown by Vercel (typically `cname.vercel-dns.com` or project-specific `*.vercel-dns-*.com`)
   - *(If Vercel requests ownership verification)* **Type:** `TXT` · **Host:** `_vercel` · **Data:** `vc-domain-verify=...` exactly as shown in Vercel.
3. Optional: set `VITE_APP_URL=https://app.<domain>` in **Vercel → Project Settings → Environment Variables** and redeploy so `<link rel="canonical">`, `og:url`, `og:image`, `robots.txt`, and `sitemap.xml` use your subdomain.
4. Keep `VITE_FIREBASE_AUTH_DOMAIN=<project-id>.firebaseapp.com` (default recommended for `signInWithPopup` on Vercel).
   - *Only* switch `VITE_FIREBASE_AUTH_DOMAIN` to `app.<domain>` if you also add Vercel reverse-proxy rewrites for `/__/auth/*` and `/__/firebase/*` to `https://<project-id>.firebaseapp.com` and add `https://app.<domain>/__/auth/handler` to Google Cloud OAuth redirect URIs.

### Option B — Firebase Hosting (Active target with `firebase.json`)
1. Build and deploy hosting:
   ```bash
   VITE_APP_URL=https://app.<domain> npm run build
   npx firebase-tools deploy --only hosting,firestore:rules
   ```
2. In **Firebase Console → Hosting → Add custom domain**, enter `app.<domain>`.
3. In **Squarespace → Domains → DNS Settings → Custom Records**, add the **exact** records Firebase Hosting displays (typically `A` / `TXT` verification records for `app`, leaving root `@` and `www` untouched).
4. Wait for SSL certificate status to show **Connected** (typically 15–60 min after DNS propagation). Firebase Hosting serves `/__/auth/*` automatically on your subdomain.

### Firebase Console → Authentication → Settings → Authorized Domains
Ensure **all** applicable hostnames are listed:
- `app.<domain>` (your custom Squarespace subdomain)
- `<project-id>.firebaseapp.com` (default Firebase authDomain)
- `<project-id>.web.app` (if using Firebase Hosting)
- `<your-project>.vercel.app` (if using Vercel)
- `localhost` (local dev)

---

## 4. Troubleshooting Login Issues
- **`auth/unauthorized-domain`**: Add your exact subdomain (e.g., `app.<domain>`) to *Firebase Console → Authentication → Settings → Authorized domains*.
- **`auth/operation-not-allowed`**: Enable **Google** and/or **Email/Password** under *Firebase Console → Authentication → Sign-in method*.
- **`auth/invalid-credential` / `auth/user-not-found`**: Switch to **Create Account** to register the email first, or verify the password set in *Firebase Console → Authentication → Users*.
- **`auth/popup-blocked`**: Allow popups for your subdomain in the browser settings, then try **Continue with Google** again.
- **Data not loading from Firestore**: Run `npx firebase-tools deploy --only firestore:rules` so public reads for `cars` and `trips` are enabled.

---

## 5. Post-Deploy Verification Checklist
- [ ] `https://app.<domain>` loads over HTTPS with a valid SSL certificate (root Squarespace site untouched).
- [ ] `https://app.<domain>/version.json` returns JSON (`buildId`, `builtAt`) with `Cache-Control: no-cache, no-store, must-revalidate`.
- [ ] `https://app.<domain>/robots.txt` returns plain text (not SPA HTML); `sitemap.xml` present if `VITE_APP_URL` was set.
- [ ] `https://app.<domain>/default-avatar.svg` and `/manifest.webmanifest` load directly with correct MIME types.
- [ ] Response headers include `Cross-Origin-Opener-Policy: same-origin-allow-popups` and `X-Content-Type-Options: nosniff`.
- [ ] Test **Google Sign-In**, **Email/Password Sign-Up**, **Password Reset**, and concurrent seat booking on `https://app.<domain>`.
- [ ] Confirm **Admin Console → Admins** staff creation works and new staff can sign in.
- [ ] Install the PWA on Android Chrome and iPhone Safari over HTTPS.
