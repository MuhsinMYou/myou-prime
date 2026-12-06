# MYou Prime

Personal financial dashboard for managing bank accounts, credit cards, loans, and transactions—available as a **Windows Desktop app (Electron)**, a **Mobile-Friendly Web App (PWA)**, and paired with a custom **Android Listener APK** for automatic transaction capture.

---

## Architecture

- **Web / PWA (`app/`, `components/`, `lib/`, `public/`):** Next.js 16 (App Router, static export) backed by Firebase Authentication and Cloud Firestore. Responsive layout with bottom navigation on mobile and `manifest.json` for home-screen installation.
- **Desktop App (`electron-main.js`, `preload.js`):** Electron wrapper serving the static `out/` build, with a local `dist/` watcher that pops up an in-app update prompt whenever a newer installer is built.
- **Android Listener (`android-listener/`):** Lightweight Kotlin `NotificationListenerService` app that inspects only allowlisted bank, UPI, and SMS notifications on-device, deduplicates alerts, queues offline transactions, and syncs directly to Firestore.

---

## Environment Setup

Create a `.env.local` file in the project root with your Firebase web config:

```env
NEXT_PUBLIC_FIREBASE_API_KEY=...
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=...
NEXT_PUBLIC_FIREBASE_PROJECT_ID=...
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=...
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=...
NEXT_PUBLIC_FIREBASE_APP_ID=...
NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID=...
```

---

## Scripts & Commands

### Web / PWA
```bash
npm install
npm run dev        # Start Next.js dev server at http://localhost:3000
npm run build      # Build static export into out/
```

### Desktop App (Electron)
```bash
npm run electron:dev     # Run Next.js + Electron in dev mode
npm run electron:build   # Bump version (base-10 rollover), build out/, and package NSIS installer in dist/
```
Version bumping uses `scripts/bump-version.js`, rolling over after patch `9` (`1.0.9` → `1.1.0`, `1.1.9` → `1.2.0`).

### Android Listener APK
Open `android-listener/` in Android Studio or build via Gradle:
```powershell
gradle -p android-listener assembleDebug
```
Output APK: `android-listener/app/build/outputs/apk/debug/MYou Prime Listener-debug.apk`.

---

## Deploying PWA to Vercel

1. Import this repository in [Vercel](https://vercel.com/new) using the default **Next.js** preset.
2. Add all `NEXT_PUBLIC_FIREBASE_*` environment variables from `.env.local`.
3. Deploy, then add your `*.vercel.app` domain to **Firebase Console → Authentication → Settings → Authorized domains**.
4. Open the deployed URL in Chrome on Android and tap **Add to Home screen**.
