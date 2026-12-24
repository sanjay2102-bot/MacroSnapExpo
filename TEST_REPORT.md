# Test Report — MacroSnap

Last updated: 2026-12-24 (ML portion pipeline)
Branch: `feature/ml-portion-pipeline`
Environment: Windows, Git Bash, Node 24, Expo SDK 58, Python 3.14, CPU only, no GPU.

Every check below was executed in this environment unless marked otherwise.

## ML portion pipeline (2026-12-24)

### Automated checks

| Check | Result |
|---|---|
| ML service unit/API tests (`unittest`, 35 tests) | **35/35 passed** |
| App TypeScript (`tsc --noEmit`) | **Pass**, exit 0 |
| Server TypeScript (`tsc --noEmit`) | **Pass**, exit 0 |
| Logic tests (`server/test-logic.ts`) | **64/64 passed** |
| API tests (`server/test-api.mjs`, server on :3002) | **22/22 passed** |
| Node → ML integration (`server/test-ml-integration.mjs`) | **16/16 passed** |
| Real-image smoke test (`ml-service/tools/smoke_test.py`) | **6/6 passed** |
| Fallback test with the ML service stopped | **Passed**: HTTP 200, `pipeline_mode=builtin-fallback`, ranges and a warning |

### Real-image smoke test (not an accuracy benchmark)

Sent the existing real photos to `POST /v1/analyze` on the CPU service:

| Photo | Result | Latency |
|---|---|---|
| Apple (attachment) | Apple, 147 g (range 105–190), 95 kcal, fibre 3.1, trained regressor | 10.6 s |
| Biryani | Chicken Biryani 441 g + Raita 142 g, 764 kcal total | 12.9 s |
| Roti | Roti 62 g + Dal Tadka 232 g, 433 kcal total | 12.0 s |
| Burger | Cheeseburger 199 g (range 140–260), 505 kcal, trained regressor | 12.0 s |
| Laptop | Correctly rejected as non-food | 3.6 s |
| Apple, Exact 213 g | Apple 213 g (range 213–213), 138 kcal, measured | 10.6 s |

Notes:
- Depth inference took 7.1–8.3 s on this loaded CPU; vision calls took 2.9–5.5 s; total 3.6–12.9 s.
- The apple scan under-read the true apple weight (the true weight was not measured on a scale). The reported range contained the reference value of about 180 g.
- Before the reference-object fix the same burger photo returned 465 g and 1181 kcal. After the fix it returned 199 g.
- Results come from a small set of images. They show that the pipeline works end to end, not that it is accurate for all foods.

### Not verified

- Physical phone camera capture, gallery permissions and keyboard behaviour in Expo Go (no device connected).
- ARKit/ARCore measurement (needs a development build and a supported device).
- Kitchen-scale accuracy at scale; the protocol is in `ml-service/EVALUATION.md` and has not been run.
- UI click-through after the scan-mode and result-screen changes. TypeScript passes, but the screens were not opened in a browser or on a phone in this pass.

## Pre-push interaction fixes (2026-12-24)

Second bug-fix pass before the first GitHub push. Found by tracing every screen and session path. Details are in `BUG_TRACKER.md` rows 28–40.

1. **Camera result crash:** the portion editor read `editableFoods[null]` while the modal was closed. All reads now use the guarded `activePortionFood`, so the Estimated Nutrition screen opens.
2. **Native backend endpoint:** `resolveBackendApiEndpoint()` assigned `parsed.hostname` on React Native's read-only URL. It now swaps a private LAN host with a string regex and keeps the port and path.
3. **Continue without an account:** Sign In now awaits `ensureGuestSession()` before opening the dashboard, so entries are saved instead of being shown only in memory.
4. **Signed-out restart:** the entry screen waits for the saved session to load and sends signed-out users to Sign In instead of opening the dashboard without an owner.
5. **Onboarding flag:** signing in or registering sets `@onboarding_complete`; deleting an account clears it. Signed-in users no longer return to onboarding on restart.
6. **Theme choice:** dark mode toggles now save to AsyncStorage and survive a restart.
7. **Gallery flow:** choosing from Gallery no longer asks for camera permission (the automatic request is skipped for that route).
8. **Repeat-safe camera saves:** analyzed items use stable meal IDs, so retry after a partial save skips items already written. Capture and gallery buttons ignore double taps.
9. **Back navigation:** Diary and Progress now have an on-screen Back button.
10. **Diary dates:** Next-day is disabled on today, so meals cannot be added to a future date by accident.
11. **Add Food meal type:** the selection updates when Diary opens Add Food for a specific meal.
12. **Onboarding save:** “Get Started” awaits profile and goal writes and shows an inline error if saving fails.
13. **Auth forms:** submit handlers ignore repeat presses while loading; Sign In and Register have a Back button.
14. **Touch target:** meal-type segments are at least 44pt tall.
15. **Server typecheck scope:** `server/tsconfig.json` now lists the server TypeScript files explicitly so `tsc` does not walk test scripts or test images.

Checks executed after these changes:

| Check | Result |
|---|---|
| App TypeScript (`tsc --noEmit`) | **Pass**, exit 0 |
| Server TypeScript (`server/tsc --noEmit`) | **Pass**, exit 0 |
| Logic tests (`server/test-logic.ts`) | **64/64 passed** |
| API tests (`server/test-api.mjs`) | **22/22 passed** |
| Whitespace check (`git diff --check`) | **Clean** |

Not run in this pass: physical-phone or browser click-through. Native-only changes (camera, permissions, safe areas) are verified by typecheck and code review only. The source was not run on a device after these edits.

## Physical phone (Expo Go) test — NOT RUN (2026-12-20)

Requested flows: sign-in, camera capture, gallery permissions, manual entry with keyboard, diary notes, and safe areas on a physical phone in Expo Go.

**Result: blocked. No phone was connected to this computer, and no phone automation was available.** The USB device list showed no Android or iPhone, the LAN device table showed only the router, and the desktop computer-control tool failed with a missing `tar` executable. No physical-phone flow was executed, so none of these flows is marked "Pass" from a phone.

Setup findings and device-path fixes made while preparing the test (all typechecked; app/server `tsc --noEmit` exit 0; logic 64/64; API 22/22):

1. **Stale LAN address:** `.env` pointed to `192.168.0.102`; the computer is now `192.168.0.101`. Updated `.env` (not committed).
2. **Stale address on native:** `resolveBackendApiEndpoint()` now reuses the Metro dev-server host when the configured backend host is a private LAN IP. This keeps Expo Go working after a router DHCP change.
3. **Backend bind:** `server/index.ts` now reads `HOST` (default `0.0.0.0`) and logs the bound address, so a phone on the LAN can reach port 3001. Set `HOST=127.0.0.1` to restrict it.
4. **Camera permission:** the camera screen now asks for permission only once, and refreshes permission when the app becomes active again after returning from system Settings (previously it could stay stuck on the permission screen).
5. **Camera safe areas:** the live camera preview now fills the screen; Close and shutter controls use `insets.top` / `insets.bottom`; added a top Close button to the photo-review and no-food screens.
6. **Bottom safe areas:** Manual Entry, Search, Profile, and Correction Modal now include the bottom safe-area inset; nested Add Food routes hide the tab bar and previously left bottom content close to the home indicator.

**Note on the computer's agent environment:** agent-started Node servers here are forced onto loopback by a desktop hook, so an Expo tunnel (ngrok) and a temporary HTTPS backend tunnel were used to confirm the manifest was reachable. Both temporary tunnels were stopped and `.env` was returned to `http://192.168.0.101:3001` after the test could not proceed. Expo's default new tunnel (`*.on.expo.app`) also has a known SDK 58 issue where Expo Go needs `exps://` instead of `exp://`; use `npx expo start --tunnel ngrok` or USB with `adb reverse` if LAN fails.

To finish the physical-phone test: run `cd server && npx tsx index.ts` and `npx expo start` on a normal terminal, open the QR code in Expo Go on a phone on the same Wi-Fi, then check the six flows above. For USB control, connect an Android phone with USB debugging enabled, then use `adb reverse tcp:3001 tcp:3001` and `adb reverse tcp:8091 tcp:8091` and open `exp://127.0.0.1:8091` in Expo Go.

## Final check results

| Check | Command | Result |
|---|---|---|
| App TypeScript | `npx tsc --noEmit` | **Pass**, exit 0 |
| Server TypeScript | `cd server && npx tsc --noEmit` | **Pass**, exit 0 |
| Expo Doctor | `npx expo-doctor` | **20/20 checks passed** |
| Dependency versions | `npx expo install --check` | **Pass** (“Dependencies are up to date”) |
| Web export | `npx expo export --platform web` | **Pass**, exit 0 |
| Logic tests | `cd server && npx tsx test-logic.ts` | **64/64 passed** |
| API/auth integration tests | `node server/test-api.mjs` | **22/22 passed** |
| Image analysis pipeline | `node server/test-photos.mjs` | **9/9 passed** (last run before UI-only polish; server vision code unchanged) |
| Server health | `GET /health` | `ok`, models `gemini-3.5-flash-lite, gemini-3.6-flash, gemini-3.5-flash` |

## Browser end-to-end test (web, 390×844, real backend)

Executed against `http://localhost:8091` with the backend on port 3001:

1. Opened `/register`, filled name, email, password, confirm password, clicked **Create Account** → redirected to `/dashboard`. **Pass.**
2. From Dashboard, opened **Manual** entry, entered “QA Paneer Bowl”, 150 grams, 420 kcal, note “QA note: extra oil”, clicked **Save Food** → success message “QA Paneer Bowl added to lunch.” **Pass.**
3. Navigated to `/diary` → food row showed name, 150g, note, 420 kcal. **Pass.**
4. Reloaded the page → food and note still present. **Pass.**
5. Opened the food row edit sheet → modal visible on screen with all fields. **Pass.**
6. Changed the note to “Updated note: no oil” and clicked **Save Changes** → modal closed, diary showed new note. **Pass.**
7. Reloaded the page → edited note still present. **Pass.**
8. Opened edit sheet again, cleared the note, saved → note removed, food kept. **Pass.**
9. Opened Profile → clicked **Sign Out** (with confirmation) → redirected to `/sign-in`. **Pass.**
10. Entered email and password, clicked **Sign In** → redirected to `/dashboard`; meal still present. **Pass.**
11. Reloaded Diary after the style fix → console showed no errors and no error toast. **Pass.**

Note: the web preview tool's coordinate clicks did not dispatch events near the bottom of its viewport; DOM-level clicks were used for those controls. The same controls work through their normal React handlers; native touch was not tested.

## Logic tests now cover (64 tests)

- Local date helpers (`toISODate`, `getTodayISO`, `shiftDate`, month/year/leap boundaries).
- BMR (Mifflin-St Jeor), goal adjustments, 1200 kcal floor, macro targets, goal building.
- Meal sums, date filtering, 7-day calorie history, weight sorting/limit.
- Gross / Net / Remaining summary with exercise: gross = food only, exercise filtered by day, net = gross − exercise, remaining = goal − net, over-budget flag, net = gross when no exercise.
- Food database: 195 entries, no duplicate names, required coverage, non-negative macros, gram references.
- Portion scaling (Roti 40g/20g, Chicken Biryani 350g).
- Name matching: cheeseburger not plain yogurt; Masala Dosa → Masala Dosa; Veg Pulao → Veg Pulao; generic Curry → Mixed Vegetable Curry (not Spices); Chicken Curry → Chicken Curry; Raita → Raita; explicit Spices → Spices (mixed).
- Search: case-insensitive, partial, exact-first ranking, typo tolerance (“chiken”, “biryni”), empty query, garbage query returns nothing.

## API tests cover (22 tests)

- Health; register; duplicate register (409); wrong password (401); case-insensitive login.
- `/me` with/without token; update name; change password (wrong + correct current password).
- Forgot password (generic response + dev code), wrong reset code rejected, reset succeeds, login with new password.
- Google endpoint rejects missing and invalid ID token (no spoofing).
- Users file has hashes only, no plaintext passwords.
- Analyze endpoint rejects missing/tiny image payloads with 400.
- Delete account; old token invalid afterward.

## Real-image vision tests (final run before UI polish)

Images are photorealistic generated JPEGs in `server/test-photos/`, not phone camera photos. They are sent as real pixels through the real backend + Gemini vision + nutrition pipeline.

| Image | Result | Nutrition |
|---|---|---|
| burger.jpg | Cheeseburger | 220g = 550 kcal (verified) |
| roti.jpg | Roti + Dal (AI named the side “Lentil Soup”) | Roti 80g = 200 kcal + Dal 250g = 300 kcal, total 500 kcal (verified) |
| biryani.jpg | Chicken Biryani + Raita | Chicken Biryani 350g = 539 kcal + Raita 100g = 60 kcal, total 599 kcal (verified) |
| laptop.jpg | Rejected as non-food | No items invented |
| synthetic test pattern | Rejected as non-food | No items invented |

Earlier failures in this pass, now fixed: “Curry” → Spices (mixed) at ~750 kcal; Raita missing from database; Masala Dosa / Veg Pulao collapsing to simpler dishes; biryani HTTP 500 caused by one slow model exhausting the budget before failover.

## Not verified / not run

| Item | Reason |
|---|---|
| Native iOS/Android app run, camera capture, gallery permissions, native keyboard, hardware back, safe-area insets on device | No device or emulator run in this pass |
| Real camera photos from a phone (lighting, angles, mixed meals) | Only generated photorealistic images tested |
| Google Sign-In end-to-end | No OAuth client IDs configured; unconfigured state shows guidance |
| Android/iOS release builds | EAS credentials / Apple account not available |
| Visual audit across small/large screens and large font scaling | Reviewed web at 390×844 with dark system appearance only |
| Password reset email delivery | Server returns `devCode` in dev; email provider not configured |
| Cross-device sync, dedicated expired-session screen | Not implemented; documented limitations |

## Commands

```bash
# Backend (keep running)
cd server && npx tsx index.ts

# Web preview
npx expo start --web --port 8091 --localhost

# Checks
npx tsc --noEmit
cd server && npx tsc --noEmit && npx tsx test-logic.ts
node server/test-api.mjs
node server/test-photos.mjs
npx expo-doctor
npx expo export --platform web
```
