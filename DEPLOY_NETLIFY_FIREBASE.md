# Ever New EV Group — Netlify + Firebase Production Launch Guide

Prepared from a **Chief Product Owner** checklist so you can connect your own Firebase project and deploy to Netlify cleanly with zero code rewrites.

---

## 1. Create & Configure Firebase Project
1. Go to [Firebase Console](https://console.firebase.google.com/) and create a project (e.g., `ever-new-ev-prod`).
2. **Authentication**
   - Enable **Email/Password** sign-in provider.
   - Add your staff accounts (e.g., `evernewev.app@gmail.com`) under *Authentication → Users*.
   - Record each staff user's **UID**.
3. **Cloud Firestore**
   - Create a Firestore database in production mode (pick a region close to Myanmar such as `asia-southeast1` Singapore).
   - Add your owner profile document so RBAC rules grant admin access:
     - Path: `/staffUsers/{YOUR_AUTH_UID}`
     - Fields:
       ```json
       {
         "email": "evernewev.app@gmail.com",
         "displayName": "Ever New Owner",
         "role": "owner",
         "active": true
       }
       ```
4. **Firebase Storage**
   - Enable Storage so car images uploaded in **Fleet Management** are saved as public URLs (keeping Firestore docs tiny and fast).
5. **Deploy Security Rules**
   ```bash
   npx firebase-tools login
   npx firebase-tools use --add
   npx firebase-tools deploy --only firestore:rules,storage
   ```
   *(Review `firestore.rules` and `storage.rules` before launching broadly. For strict race-free seat double-booking protection under heavy traffic, move booking creation to a Firebase Cloud Function transaction.)*

---

## 2. Connect to Netlify
1. Push this repository to GitHub / GitLab.
2. In Netlify: **Add new site → Import an existing project**.
   - Netlify automatically detects `netlify.toml` (`npm run build` → `dist`, SPA redirect, PWA headers).
3. Go to **Site configuration → Environment variables** and add:
   - `VITE_FIREBASE_API_KEY`
   - `VITE_FIREBASE_AUTH_DOMAIN`
   - `VITE_FIREBASE_PROJECT_ID`
   - `VITE_FIREBASE_STORAGE_BUCKET`
   - `VITE_FIREBASE_MESSAGING_SENDER_ID`
   - `VITE_FIREBASE_APP_ID`
   - *(Optional)* `VITE_FIREBASE_DATABASE_ID` (leave blank to use `(default)`)
4. Add your Netlify domain (e.g., `evernewev.netlify.app`) to **Firebase Console → Authentication → Settings → Authorized domains**.
5. Trigger a deploy. Once those variables are present, the app automatically switches from **Local Demo Mode** to **Firebase Cloud Mode** (`src/services/firebase.ts` + `src/services/cloudRepository.ts`).

---

## 3. Product Owner Launch Checklist
- [ ] Replace seeded vehicles in **Fleet Management** with real car photos, plates, and drivers.
- [ ] Verify `firestore.rules` denies unauthenticated edits to `/vehicles`, `/trips`, and `/bookings`.
- [ ] Install the PWA on an **Android Chrome** device and an **iPhone Safari** device over HTTPS to confirm the gold/crimson Ever New EV home-screen icon and offline timetable caching.
- [ ] Configure daily Firestore backups (Google Cloud Console → Firestore → Backups).
- [ ] Add KBZPay / WavePay merchant verification workflow inside the Dispatch desk before auto-confirming online payments.
