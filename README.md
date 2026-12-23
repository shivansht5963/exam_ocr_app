# Folio

## Railway and Android

[Open Folio](https://folio-web-production-74e63682.up.railway.app) in Chrome and use
Install app. The PWA caches only icons. It requires the server for authentication
and synced records. The web service uses `PORT=8080` and
`API_ORIGIN=https://folio-api-production-7aed2c0c.up.railway.app`. Its first
Railway deployment uses a verified source archive. To switch to automatic GitHub
deploys, connect this repository on Railway and clear the custom start command.
The root Dockerfile then builds and serves the app.

Android release builds default to the same HTTPS API. Set `EXPO_PUBLIC_API_URL`
only to override it. For a local release run `npm ci`, then
`npx expo prebuild --platform android --no-install`. Remove the debug signing
configuration from the **release** block as in `.github/workflows/android.yml`.
Run `./gradlew :app:assembleRelease` from android. Use Android Build Tools to
zipalign, sign with the existing private release keystore and verify with
`apksigner verify --verbose`. Never distribute the unsigned CI artifact.
Keep the same key and increase versionCode for updates.


An Expo SDK 58 teacher and school administration app for [exam_ocr_backend](https://github.com/shivansht5963/exam_ocr_backend). It uses the versioned FastAPI service for data, document generation, verification, marking and releases. OCR and AI jobs run on the backend's worker infrastructure.

## Start locally

Use Node 22.13+ or Node 24, npm and Python 3.12. Start a disposable development backend from a sibling checkout. These commands use the backend's local SQLite and storage defaults. Keep that server on loopback with the demo accounts.

```sh
git clone https://github.com/shivansht5963/exam_ocr_backend.git
cd exam_ocr_backend
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r backend/requirements.txt
ENABLE_QUESTION_BANKS=true ENABLE_HANDWRITING_PROFILES=true python -m uvicorn backend.app.main:app --port 8000
```

In another terminal, from the app checkout, run the following.

```sh
npm ci
npm run web
```

Open http://127.0.0.1:4173. This builds the web app and starts a loopback server that proxies API and local signed storage requests. Run `npm run build` after edits to refresh its assets. To use another API behind this local proxy, set `API_ORIGIN` before starting it. Use `npx expo start --web` for live reload with a CORS-enabled backend and an explicit `EXPO_PUBLIC_API_URL`.

For the backend's unmodified local seed, leave the school field empty. Use `teacher@demo.school` with `TeacherDemo!2026` or `admin@demo.school` with `AdminDemo!2026`. Never expose the demo configuration to real students or the public network.

## Phones and simulators

Run `npm start` with an SDK 58 compatible Expo Go client (Google Play Store / App Store current Expo Go), or use `npx expo run:android` or `npx expo run:ios` with the respective native toolchain. Android emulators default to http://10.0.2.2:8000 and iOS simulators to http://127.0.0.1:8000.

For a physical phone, put the reachable HTTPS **origin** in an untracked .env.local file. Omit the /v1 suffix and restart Metro with `npx expo start --clear`. The API and any signed storage URLs must be reachable from the phone. Public Expo variables are embedded in the client. Keep all worker, signing, cloud and database credentials on the backend.

```dotenv
EXPO_PUBLIC_API_URL=https://your-school-api.example.org
```

## Walkthrough

1. Open Classes and review the assigned roster. Preview CSV data before committing. Administrators can create teachers, subjects and classes, replace assignments, review the audit trail and trigger retention cleanup.
2. In Exams, create a draft for an assigned class and subject. Add questions, set marks and write each reference answer. Match criterion marks to the question total, save and approve each key. Publish to freeze the paper and roster.
3. Download the student PDF. Open Capture, pick a roll, take photos or choose files, check order and submit. The outbox keeps local files and upload checkpoints until processing starts. Reopen Capture after a restart to resume saved drafts. Initial authentication and roster loading require network access.
4. Open Inbox and choose **Start Processing** for the school queue when the Kaggle worker is configured. Select a script. Use **Grade manually** to take over when a worker is unavailable. Review spans, correct text, save marks and approve. Reconcile every other student before publishing results and exporting CSV.
5. Optional question banks and handwriting tools appear according to the health flags. Worker-backed operations stay queued without a suitable worker. Use the backend's worker instructions for real OCR. Its local CPU fallback cannot validate real model accuracy.

## Integration notes

The generated types include the Railway API at backend commit `ffb5880`. Run `npm run contracts` against the local API to refresh them. The app sends an explicit half-mark increment to avoid the backend default type error.

The app uses the section 7 extensions where available. With the original API, the inbox falls back to individual exams, names and rolls are joined locally, and some summary fields are absent. Bank history, writing history, the teacher directory and draft question deletion require EXT-03, EXT-04, EXT-07 and EXT-06. New banks can be opened by ID. Keep the IDs until the list endpoint is available. Web deployment needs same-origin proxying or EXT-08 and compatible signed-storage CORS.

The native refresh token uses SecureStore. Web development uses sessionStorage. Native drafts use SQLite WAL and app-private image files, web drafts use IndexedDB. Drafts are scoped to the API and teacher and survive sign-out. Use trusted devices and clear abandoned drafts before device reassignment.

## Verification

```sh
npm run check
npm test
npx playwright install chromium
npm run e2e
npx expo export --platform ios --platform android --output-dir dist/native
```

The end-to-end suite needs the running local web build and a disposable seeded backend with both feature flags enabled, local storage, and no active worker. It creates records, uploads test images and publishes results. Do not point it at a production school. Set `CHROMIUM_PATH` to use a system Chromium executable. Native bundle export checks bundling only. Verify camera permissions, SQLite recovery, secure storage and the share sheet on target devices before distribution.
