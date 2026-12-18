# Test Report — MacroSnap

Last updated: 2026-12-18 (final polish & QA pass)
Branch: `production-readiness`
Environment: Windows, Git Bash, Node, Expo SDK 58, backend on `http://localhost:3001`.

Every check below was executed in this environment unless marked otherwise.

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
