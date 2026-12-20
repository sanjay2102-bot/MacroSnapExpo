# QA Test Matrix — MacroSnap Final Polish Pass

Date: 2026-12-18
Environment: Windows, Git Bash, Node, Expo SDK 58, backend on `http://localhost:3001`, web dev server on `http://localhost:8091`.

Status values:
- **Pass** — executed and observed.
- **Pass (logic)** — covered by unit/logic tests.
- **Pass (API)** — covered by HTTP integration tests.
- **Not tested** — not executable in this environment; listed for device QA.

## Automated checks

| Check | Command | Result |
|---|---|---|
| App TypeScript | `npx tsc --noEmit` | **Pass** (exit 0) |
| Server TypeScript | `cd server && npx tsc --noEmit` | **Pass** (exit 0) |
| Logic tests | `cd server && npx tsx test-logic.ts` | **Pass — 64/64** |
| API/auth integration tests | `node server/test-api.mjs` | **Pass — 22/22** (server running) |
| Image analysis pipeline | `node server/test-photos.mjs` | **Pass — 9/9** (last run before UI-only polish; server vision code unchanged) |
| Expo Doctor | `npx expo-doctor` | **Pass — 20/20** |
| Expo dependency check | `npx expo install --check` | **Pass** |
| Web production export | `npx expo export --platform web` | **Pass** (exit 0) |

## Feature matrix

| Area | Journey / case | Status | Evidence / notes |
|---|---|---|---|
| Auth | Register new account | **Pass** | Browser: filled form, Create Account → Dashboard, account persisted |
| Auth | Sign in with email/password | **Pass** | Browser: signed out, signed in again → Dashboard; POST `/api/auth/login` 200 |
| Auth | Wrong password / duplicate email / reset code / Google bad token | **Pass (API)** | `test-api.mjs` 22/22 |
| Auth | Sign out | **Pass** | Browser with confirmation override → `/sign-in` |
| Auth | Session restore after reload | **Pass** | Browser reload restored signed-in account and data |
| Auth | Delete account | **Pass (API)** | Account deleted and old token rejected |
| Auth | Google Sign-In real flow | **Not tested** | Needs configured OAuth client IDs |
| Auth | Expired token guidance | **Not tested** | Cached offline session kept; no dedicated re-auth screen |
| Auth | Sign in on physical phone (Expo Go) | **Not tested** | No phone connected; endpoint/LAN fixes typechecked only |
| Persistence | Save manual food | **Pass** | Added “QA Paneer Bowl” 150g 420 kcal with note |
| Persistence | Note saved and shown | **Pass** | Diary row showed note immediately |
| Persistence | Note survives page reload | **Pass** | Reloaded diary; note still present |
| Persistence | Edit note | **Pass** | Opened edit sheet, changed note, saved; UI updated |
| Persistence | Edited note survives reload | **Pass** | Reloaded; updated note present |
| Persistence | Clear/delete note | **Pass** | Cleared note in edit sheet; note removed, food kept |
| Persistence | Data stays after sign out and sign in | **Pass** | Signed in again; meal still on Dashboard/Diary |
| Persistence | Storage write failure keeps data and shows error | **Pass (code path)** | Write-first mutations throw before state change; not fault-injected in UI |
| Persistence | Double-tap save protection | **Pass (code path)** | `isSaving`/`savingKey` guards and duplicate meal-id guard |
| Diary | Food list, macros, totals | **Pass** | 420 kcal item shown, totals updated |
| Diary | Calorie summary gross/net/remaining | **Pass (logic + UI)** | Logic tests pass; Diary shows “Food 420 − Exercise 0 = Net 420 kcal”, remaining 1780 |
| Diary | Open edit modal / keyboard-safe sheet | **Pass (web)** | Modal opens on-screen; native keyboard not tested |
| Diary | Day navigation / history | **Pass (logic)** | Date helpers and per-day filtering tested; not clicked through for many days |
| Search | Exact/partial search, ranked results | **Pass (logic)** | Roti first; “chick” finds chicken |
| Search | Typo search | **Pass (logic)** | “chiken” → chicken entries; “biryni” → biryani |
| Search | Empty query / no results / garbage | **Pass (logic + code)** | Empty returns []; “zzzzqqq” returns 0; UI shows custom-food CTA |
| Search | Recent foods / favorites | **Pass (code)** | Shown on empty query; repeat/add handlers await persistence |
| Manual entry | Name, grams/serving, calories, macros, meal, note | **Pass (UI)** | Tested name + grams + calories + note + save |
| Manual entry | Zero calories, decimals, negative/NaN rejection | **Pass (logic + code)** | Validator allows 0 and decimals, rejects invalid/out-of-range values |
| Camera | Identify burger / roti / biryani / non-food | **Pass (API pipeline)** | 9/9 photo tests (photorealistic generated images) |
| Camera | Low-confidence notice, edit portion, correct food, add/remove item, cancel, manual fallback | **Pass (code + typecheck)** | Not exercised on a device camera |
| Camera | Physical phone camera capture (Expo Go) | **Not tested** | No phone connected |
| Camera | Camera permission deny / Settings return | **Not tested on device** | Permission refresh on app active and single-request guard added; typechecked only |
| Camera | Gallery permission and pick on phone | **Not tested** | No phone connected; iOS PHPicker/Android photo picker do not need full library permission |
| Nutrition | BMR/TDEE/macro targets, portion scaling | **Pass (logic)** | Included in 64/64 tests |
| Nutrition | Gross/Net/Remaining and exercise day isolation | **Pass (logic)** | New `getDailySummary` tests |
| Exercise | Add exercise and net calculation | **Pass (logic + API)**, UI not re-run | Dashboard code updated to await persistence; modal not clicked in browser |
| Profile | Save profile / log weight | **Pass (code + typecheck)** | Not clicked in browser after change |
| Navigation | Two tabs Dashboard / Add Food | **Pass** | Observed in browser; tab bar respects safe-area inset in code |
| Navigation | Nested screens hide tab bar | **Pass (code)** | `tabBarStyle: display none` on nested Add Food routes |
| Navigation | Android hardware back / gestures | **Not tested** | Requires device/emulator |
| Web | No console errors on Diary load | **Pass** | Console clean after style fix |
| Web | Destructive confirmations work | **Pass** | Sign out confirmed via web confirm helper; native Alert unchanged |
| Layout | 390×844 mobile viewport | **Pass** | Reviewed register, dashboard, manual entry, diary, profile flows |
| Layout | Small/large screens, large font scaling, dark/light | **Not tested exhaustively** | Dark appearance observed on web only; no multi-size or phone screenshot audit |
| Device | Safe areas on phone (notch/home indicator) | **Not tested** | Camera, Manual Entry, Search, Profile, Correction Modal, and tab bar now use safe-area insets; no phone screenshot check |
| Platform | Expo Go on phone | **Not tested** | No phone connected. Expo Dev Server manifest and backend HTTPS tunnel were confirmed reachable by HTTP, but no device loaded the app. Expo Doctor 20/20 |
| Device | Manual entry keyboard + safe areas on phone | **Not tested** | Keyboard avoidance, `KeyboardAvoidingView`, and bottom safe areas present; only typechecked/web checked |
| Device | Diary notes on phone | **Not tested** | Notes flow passed in web browser only |
| Platform | Android/iOS production builds | **Not tested** | Requires EAS credentials/Apple account |

## Edge cases checked in code

- Duplicate save taps blocked (`isSaving`, `savingKey`, duplicate meal ID).
- Save error leaves form data intact (manual entry, diary modal, camera result, exercise modal, profile).
- Long names/notes truncated visually (`numberOfLines`) and capped on input (`maxLength`).
- Grams and calories bounded (manual entry 0–100000 kcal; grams 1–5000 in camera/search).
- Empty camera result list shows guidance and allows adding a missing food or retaking.
- Analysis cancellation / unmount cannot apply stale results.
- Favorites toggle failures surface an error message.
- Exercise entries on other dates never reduce today's net calories.

## Commands to run the app

```bash
# 1. Backend (must stay running on port 3001)
cd server
npx tsx index.ts

# 2. App (web preview)
npx expo start --web --port 8091 --localhost
# open http://localhost:8091

# 2b. App on phone via Expo Go (same Wi-Fi)
npx expo start
# EXPO_PUBLIC_BACKEND_ENDPOINT in .env must be this machine's current LAN IP:3001

# Tests
npx tsc --noEmit
cd server && npx tsc --noEmit && npx tsx test-logic.ts
node server/test-api.mjs
node server/test-photos.mjs      # calls Gemini; can take 1-3 minutes
npx expo-doctor
npx expo export --platform web
```
