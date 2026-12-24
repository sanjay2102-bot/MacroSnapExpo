# Changelog

All notable changes to MacroSnap are listed here.
Format based on Keep a Changelog; this project uses semantic versioning.

## [Unreleased] — 2026-12-24 (ML portion pipeline)

### Added
- **Python ML service (`ml-service/`)**: FastAPI pipeline for image validation, food detection/identification, relative depth, hybrid portion estimation, nutrition lookup with fibre, confidence and weight ranges, and consent-gated feedback.
- **Real depth model**: Depth Anything V2 Small (INT8 ONNX) runs on CPU for foreground and relative volume cues. It is not treated as metric depth.
- **Trained portion model**: HistGradientBoosting regressor trained on 273 real Nutrition5k dishes and exported to ONNX. Test MAE 81.4 g vs 129.0 g for a fixed 150 g baseline (42 held-out dishes).
- **Nutrition database**: 58 Indian and international foods with per-100 g values, fibre, density, small/medium/large servings and USDA FDC or IFCT 2017 sources.
- **Three scan modes**: Quick (default), Precision (up to 3 angles) and Exact (kitchen-scale weight).
- **Result UI**: weight range, portion confidence and basis, S/M/L portions, draggable weight slider, fibre, calorie range, ingredient and cooking-method correction, low-confidence confirmation gate, and a consent checkbox for sharing corrections.
- **Feedback and retraining**: consent-gated correction store, dataset export, and a retraining script with a validation gate. No automatic retraining.
- **Node integration**: analysis and feedback proxy with automatic fallback to the built-in Gemini pipeline when the ML service is down. New `test-ml-integration.mjs` (16 checks).

### Fixed
- **Reference-object portion overestimate**: the geometric estimate is now a small correction to the vision estimate, used only when the two agree. A burger previously inflated to 436–465 g; it now stays near the vision estimate.
- **Pipeline crash**: `item_count` was read before assignment for food photos; fixed and covered by the real-image smoke test.
- **Exact-mode range**: a measured weight now reports an exact range (213–213 g) instead of a rounded band.

## [Unreleased] — 2026-12-24 (pre-push interaction fixes)

### Fixed
- **Camera result crash:** the portion editor read `editableFoods[null]` while the modal was closed; all reads are now guarded, so the Estimated Nutrition screen opens.
- **Native backend URL:** `resolveBackendApiEndpoint()` no longer assigns `parsed.hostname` on React Native's read-only URL; it swaps the LAN host with a string regex.
- **Guest session from Sign In:** “Continue without an account” now awaits `ensureGuestSession()`, so entries are saved instead of disappearing on restart.
- **Session restore:** the entry screen waits for auth restore and sends signed-out users to Sign In instead of opening an ownerless dashboard.
- **Onboarding flag:** signing in or registering marks onboarding complete; deleting an account clears it.
- **Theme persistence:** dark mode choice is now written to AsyncStorage and survives a restart.
- **Gallery flow:** choosing from Gallery no longer requests camera permission.
- **Camera repeat safety:** stable meal IDs prevent duplicates after a partial save; capture and picker double taps are blocked.
- **Back navigation:** Diary and Progress now have an on-screen Back button.
- **Diary dates:** Next-day is disabled on today, so meals cannot be logged for a future date by accident.
- **Add Food meal type:** the selection updates when Diary opens Add Food for a specific meal.
- **Onboarding save:** “Get Started” awaits profile/goal writes and shows an inline error if saving fails.
- **Auth forms:** submit handlers ignore repeat presses while loading; Sign In and Register have a Back button.
- **Touch targets:** meal-type segments are now at least 44pt tall.

## [Unreleased] — 2026-12-20 (Expo Go device preparation)

### Fixed
- **Backend LAN access:** server now reads `HOST` (default `0.0.0.0`) so a phone on the same Wi-Fi can reach port 3001; set `HOST=127.0.0.1` to restrict.
- **Stale LAN IP on phones:** native API endpoint now uses the Metro dev-server host when `.env` points at a private LAN IP, so Expo Go keeps working after a DHCP change. `.env` updated locally to `192.168.0.101` (not committed).
- **Camera permission:** asks once, and refreshes permission on app active so returning from Settings unlocks the camera.
- **Camera safe areas:** full-screen preview; Close and shutter controls use top/bottom insets; added top Close on photo-review and no-food screens.
- **Bottom safe areas:** Manual Entry, Search, Profile, and Correction Modal include the bottom inset; tab bar handles bottom inset.

### Testing
- App/server TypeScript pass, logic 64/64, API 22/22 after the above changes.
- Physical-phone Expo Go tests were **not run**: no phone is connected to this computer. See `TEST_REPORT.md` for the exact blocked status and the steps to finish.

## [Unreleased] — 2026-12-18 (final polish & QA pass)

### Fixed
- **Sign-in:** corrected stale backend LAN IP in `.env` (`10.3.204.174` → `192.168.0.102`); web preview now auto-uses `localhost:3001` when the configured endpoint is a local LAN IP.
- **Notes:** added `notes` to meal entries. Manual Entry, Camera result (Meal note) and Diary edit now save notes; diary rows display notes; notes survive reload and can be edited or cleared.
- **Persistence:** all mutations now write to storage first and return a Promise. UI awaits confirmation before showing success, shows inline errors, keeps typed data on failure, and blocks double taps. Profile, weight, exercise, favorites, meals and notes all use this path.
- **Diary edit sheet:** now a real `Modal` with keyboard avoidance and bottom safe-area padding (previously rendered in-flow and could be invisible/off-screen).
- **Camera correction:** “This is wrong” button now works (modal was never rendered). New correction sheet supports database search, rename, grams, and custom calories/macros. Custom-item gram edits now rescale correctly.
- **Camera review:** remove wrong item, add missing food, ±10/±50g steppers, low-confidence warning, cancel analysis, stale-result guard, meal note, and manual-entry fallback on errors/non-food.
- **Search:** relevance ranking, typo tolerance (“chiken”, “biryni”), recent foods and favorites on the search screen, repeat recent entry, and custom-food fallback on no results.
- **Nutrition:** shared `getDailySummary` (Gross = food, Net = Gross − Exercise, Remaining = Goal − Net); Diary shows remaining and the net equation; new accounts get the same default goal as Dashboard.
- **Touch targets & layout:** small buttons 44, medium 48, large 54; icon buttons 48; inputs 48; chips/steppers/row actions 44; tab bar respects bottom safe area, hides on keyboard, and nested Add Food routes are full-screen.
- **Forms:** keyboard avoidance for diary edit, exercise, correction and portion sheets; decimal input support; bounds validation; empty-state and error guidance.
- **Web reliability:** removed invalid `outline` style key in IconButton that caused console errors and an error toast intercepting bottom-of-page taps; cross-platform `confirmAction` makes sign out/delete/remove confirmations work on web; web modals open without slide-offset issues.

### Added
- `src/components/CorrectionModal.tsx`, `src/utils/confirm.ts`.
- `getDailySummary` in `src/utils/nutrition.ts`.
- Search ranking/typo tests and gross/net/remaining tests (logic tests now 64/64).
- Docs: `UX_AUDIT.md`, `BUG_TRACKER.md`, `QA_TEST_MATRIX.md`; updated test report and coordination notes.

## [Unreleased] — 2026-12-18

### Added
- Exercise tracking: log exercise calories, persisted per user, shown on Dashboard.
- Net calorie intake: `Net = Food − Exercise`; remaining calories use net intake.
- Dashboard quick actions (Scan, Search, Manual, Exercise), Food/Exercise/Net cards and a 7-day calorie chart.
- Add Food tab now includes Camera, Gallery, Search, Recent Foods, Favorites and Custom Food, with meal selection.
- Search: live autocomplete, favorites (star), gram quantity with automatic macro scaling.
- Food database expanded from ~104 to 193 unique foods (Indian, international, fruits, vegetables, seafood, protein supplements, packaged foods, restaurant meals); duplicates removed.
- Real account auth against the backend: register, login, session restore, sign out, delete account, display name edit, change password, password reset code flow.
- Backend auth persisted in `server/data/users.json` with bcrypt hashes; Google ID token verification; auth rate limiting; production JWT secret requirement.
- Secure token storage with `expo-secure-store` (web fallback to AsyncStorage).
- Guest device profile on onboarding with automatic migration to the first signed-in account.
- `eas.json`, privacy policy, release checklist, test scripts, audit and coordination docs.
- Tests: `server/test-logic.ts` (47 checks), `server/test-api.mjs` (22 checks).

### Changed
- Navigation simplified to two primary tabs: **Dashboard** and **Add Food**. Diary, Progress and Profile are stack screens.
- Auth routes moved from `app/(auth)/index.tsx` to `app/(auth)/sign-in.tsx`; added `forgot-password.tsx`.
- Dates for meals/goals now use local timezone helpers instead of UTC ISO strings.
- `logout` no longer deletes diary data; `deleteAccount` does.
- `app.json`: `userInterfaceStyle: automatic`, splash via `expo-splash-screen` plugin, bundle identifier `com.macrosnap.app`, version codes, `/home` permissions trimmed to `CAMERA`.
- Expo updated to `~58.1.4`; added `expo-secure-store`, `expo-auth-session`, `expo-web-browser`, `expo-splash-screen`.
- npm scripts use Metro port 8091; added `typecheck`, `test:logic`, `test:api`, `doctor`.

### Fixed
- Data not reloading after app restart (stale state bug in `AppContext`).
- Onboarding data not saved for guest users.
- Camera double analysis / double diary submission.
- Gallery pick blocked by camera permission.
- Missing `addMeal` in camera screen (regression during auth work) and null permission guard.
- Undefined `theme.colors.info` runtime color.
- Duplicate food names and outdated "190+" claim.
- `.env` files not ignored by git (secret leak risk).
- Expo Doctor failures (splash schema, direct `@types/react-native` and `@expo/config-plugins`).

### Vision accuracy fixes (real-image test pass)
- Removed the `curry` → `masala` synonym that made "Curry" match "Spices (mixed)" and report ~750 kcal for a bowl of spices.
- Added food database entries **Raita** (150g = 90 kcal) and **Mixed Vegetable Curry** (200g = 220 kcal); "Curry" now resolves to Mixed Vegetable Curry.
- Added raw exact-name matching before synonym rewriting, so "Masala Dosa" and "Veg Pulao" keep their own nutrition instead of mapping to Dosa / Biryani.
- Tightened composite-food matching and the AI prompt to prefer dish names over generic ingredient labels.
- Improved provider failover: 70s per attempt, timeouts move straight to the next vision model, 210s total budget, and upstream error messages reach the app.
- Added `server/test-photos/` sample images and `npm run test:photos` (9/9 pass).

### Security
- Removed on-device plaintext passwords and fake Google login.
- AI API key remains server-side only; `.env` files now ignored.
