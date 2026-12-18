# Changelog

All notable changes to MacroSnap are listed here.
Format based on Keep a Changelog; this project uses semantic versioning.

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
