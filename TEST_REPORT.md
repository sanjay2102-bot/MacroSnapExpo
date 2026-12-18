# Test Report — 2026-12-18

Every check below was actually executed in this environment (Windows, Git Bash, Node, Expo SDK 58).

## Passed

| Check | Command | Result |
|---|---|---|
| App TypeScript | `npx tsc --noEmit` | Pass, exit 0 |
| Server TypeScript | `cd server && npx tsc --noEmit` | Pass, exit 0 |
| Expo Doctor | `npx expo-doctor` | **20/20 checks passed** |
| Dependency versions | `npx expo install --check` | Pass ("Dependencies are up to date") |
| Web bundle export | `npx expo export --platform web` | Pass, exit 0 (routes bundle: dashboard, add-food, diary, progress, profile, auth, onboarding) |
| Logic unit tests | `cd server && npx tsx test-logic.ts` | **52/52 passed** |
| API/auth integration tests | `node server/test-api.mjs` | **22/22 passed** (server on :3001) |
| Real-image vision test (burger, roti, biryani, laptop) | `node server/test-photos.mjs` | **9/9 passed** (server on :3001) |
| Server health | `GET /health` | `ok`, models `gemini-3.5-flash-lite, gemini-3.6-flash, gemini-3.5-flash` |

### Logic tests cover
- Local date helpers (`toISODate`, `getTodayISO`, `shiftDate`, month/year/leap boundaries).
- BMR (Mifflin-St Jeor), goal adjustments, 1200 kcal floor, macro targets, goal building.
- Meal sums, date filtering, 7-day calorie history, weight sorting/limit.
- Food database: 193 entries, no duplicate names, required coverage, non-negative macros, gram references.
- Portion scaling (Roti 40g/20g, Chicken Biryani 350g).
- Name matching guardrail: "Cheeseburger" resolves to Cheeseburger, not Plain Yogurt; "Masala Dosa" resolves to a dosa entry.

### API tests cover
- Health check; register; duplicate register (409); wrong password (401); case-insensitive login.
- `/me` with and without token; update name; change password (wrong + correct current password).
- Forgot-password (generic response, dev code), wrong reset code rejected, reset succeeds, login with new password.
- Google endpoint rejects missing and invalid ID token (no spoofing).
- Users file contains hashes only, no plaintext passwords.
- Analyze endpoint rejects missing/tiny image payloads with controlled 400.
- Delete account; old token invalid afterward.

## Real-image vision test results (2026-12-18, final run)

Test images are **photorealistic generated images** in `server/test-photos/` (burger, roti with a side bowl, chicken biryani with raita, laptop). They are real JPEG pixels sent through the real app pipeline, not camera photos from a phone.

| Image | Result | Nutrition |
|---|---|---|
| burger.jpg | Cheeseburger | 220g = 550 kcal (verified) |
| roti.jpg | Roti + Dal (AI named the side "Lentil Soup") | Roti 80g = 200 kcal + Dal 250g = 300 kcal, total 500 kcal (verified) |
| biryani.jpg | Chicken Biryani + Raita | Chicken Biryani 350g = 539 kcal + Raita 100g = 60 kcal, total 599 kcal (verified) |
| laptop.jpg | Rejected as non-food | No items invented |
| synthetic test pattern | Rejected as non-food | No items invented |

Earlier findings in this test pass and fixes made:
- "Curry" matched **Spices (mixed)** at 250g (275 kcal for a bowl of spices). Fixed: removed the `curry` → `masala` synonym, added Mixed Vegetable Curry and Raita entries, tightened the composite-food matcher and prompt, and added raw exact-name matching so Masala Dosa / Veg Pulao no longer collapse into simpler dishes.
- **Raita** had no database entry, so the app blocked Add to Diary. Added Raita (150g = 90 kcal).
- Biryani failed once with HTTP 500 because one model timed out twice and used the whole time budget. Fixed: 70s per attempt, timeouts fail over to the next model immediately, 210s total budget, and the server error message is passed to the app.

Re-run with: `npm run test:photos` (server on :3001).

## Not verified / not run

| Item | Reason |
|---|---|
| Real camera photos from a phone (dosa, mixed meal, poor lighting) | The test set uses photorealistic generated images; test with your own camera photos for final QA. |
| Mobile UI on iPhone 13 / Android device (Expo Go) | Not viewed or clicked through on a device in this session. |
| Native Android/iOS builds (EAS) | No EAS credentials / build service login in this environment. |
| ESLint | No ESLint config or dependency in the project. |
| Cross-device cloud sync | Not implemented; data is local per account id. |
| Password reset email delivery | No email provider configured; codes are logged server-side. |

## How to rerun

```bash
# 1. Start server (port 3001)
cd server && npx tsx index.ts

# 2. In another terminal
cd server && npx tsx test-logic.ts
node server/test-api.mjs

# 3. App checks
npx tsc --noEmit
npx expo-doctor
npx expo export --platform web

# 4. Real photo test (with your own photos)
TEST_IMAGE_BURGER=./burger.jpg TEST_IMAGE_ROTI=./roti.jpg \
TEST_IMAGE_BIRYANI=./biryani.jpg TEST_IMAGE_NONFOOD=./laptop.jpg \
node server/test-analyze.mjs
```
