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
| Logic unit tests | `cd server && npx tsx test-logic.ts` | **47/47 passed** |
| API/auth integration tests | `node server/test-api.mjs` | **22/22 passed** (server on :3001) |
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

## Not verified / not run

| Item | Reason |
|---|---|
| Real food-photo identification (burger, roti, biryani, dosa, mixed meal, non-food photo) | No real photos available in this environment. Earlier synthetic non-food test passed in a prior session; run with `TEST_IMAGE_*` env vars. |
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
