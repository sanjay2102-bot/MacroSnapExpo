# UX Audit — MacroSnap (Final Polish Pass)

Date: 2026-12-18
Scope: final polish and QA pass on branch `production-readiness`.

## Overall state

MacroSnap now has a complete, working core journey:

**Open app → Onboard or create account / sign in → Dashboard → Scan / Search / Manual food → Review and correct estimate → Add to Diary → Edit meal and note → Reload / restart → Sign out and sign in → Data is still there.**

Visual language is consistent (light/dark tokens, white cards, 4pt spacing scale, rounded corners, compact header). The main remaining uncertainty is native device behavior and camera handling, which were not exercised on a phone in this pass.

## What was inspected

- Navigation structure: 2 tabs (Dashboard | Add Food), stack screens (Diary, Progress, Profile), auth routes, onboarding routes.
- Every interactive control in: Dashboard, Add Food tab, Camera flow, Search Food, Manual Entry, Diary + edit modal, Profile, Auth screens.
- Storage layer (`AppContext.tsx`), auth API (`server/auth.ts`), vision/nutrition utilities.
- Layout rules: touch target sizes, safe areas, keyboard avoidance, modal behavior, scrolling, empty states, errors.
- Web UI at a 390×844 viewport with the real backend on port 3001 and dark system appearance.

## What was fixed in this pass

### Priority 1 — Sign-in, saving, notes, data loss
- Sign-in root cause: `.env` pointed to the old LAN IP `10.3.204.174`; the machine is now `192.168.0.102`. Updated `.env`, and web preview now uses `localhost:<port>` when the configured endpoint is a LAN IP.
- Notes were not part of the data model or UI. Added `notes` to `MealEntry`, to Manual Entry, to the camera result (“Meal note”), and to the Diary edit sheet. Notes show in the food row and can be edited or cleared.
- Saves used to show success immediately while a debounced background write ran and swallowed errors. Now every mutation writes to storage first, then updates state. UI handlers `await` the write before showing success, show errors on failure, keep entered data, and block double taps.
- Diary edit sheet was rendered inline (not as an overlay) and could be invisible or off-screen. It now uses a real `Modal` with keyboard avoidance and bottom safe-area padding.
- Web confirmations used `Alert.alert`, which ignores buttons on web, so Sign Out / Delete / Remove did nothing on web. Replaced with a cross-platform `confirmAction` helper (`window.confirm` on web, native alert on device).

### Priority 2 — Navigation, safe areas, touch targets
- Tab bar height now includes the bottom safe-area inset; icons/labels have room; labels are 12pt; tab bar hides when the keyboard opens; nested Add Food screens hide the tab bar and are full-screen.
- Minimum touch sizes raised: small buttons 44, medium 48, large 54; icon buttons 48; inputs 48; preset/stepper/chip buttons 44; favorite star, row actions and month/nav links have 44–48pt targets.
- Tab screens use top/side safe-area edges (avoid double bottom padding above the tab bar); camera result, diary sheet, exercise sheet and correction sheet respect the bottom inset.
- Keyboard avoidance added to diary edit sheet, exercise sheet, correction sheet, and portion sheet; forms scroll with `keyboardShouldPersistTaps="handled"`.

### Priority 3 — Camera, portions, manual entry
- **Dead button fixed:** the camera “This is wrong” button set state, but the correction modal was never rendered. It now opens a working correction sheet.
- Correction sheet supports: search the food database, pick a database food, rename, change grams, and enter custom calories/protein/carbs/fat. Custom values are totals for the shown weight and are converted to per-100g so later gram edits scale correctly.
- Camera result now supports: remove an incorrectly identified food (with confirmation), add a missing food (oil, sauce, etc.), quick ±10/±50g steppers and presets, low-confidence warning, and a meal note. Analysis can be cancelled; a cancelled or superseded request cannot overwrite the screen.
- Analysis failure and “no food detected” screens offer Retake, Try Again, or Manual Entry fallback.
- Manual entry now has optional grams, notes, decimal-friendly numeric inputs, sensible min/max validation, 0 kcal support, loading state, and keeps the form on save error.

### Priority 4 — Search, nutrition, daily tracking
- Search results are now ranked by relevance (exact name, exact keyword, prefix, token, substring) instead of database order.
- Added typo tolerance (e.g. “chiken” → Chicken, “biryni” → Biryani) while keeping garbage queries empty.
- Search screen shows Recent foods and Favorites when the query is empty, lets you repeat a recent entry, and offers “Create … manually” when there are no results.
- Added `getDailySummary(meals, exercises, date, goal)`: Gross = food calories, Net = Gross − Exercise, Remaining = Goal − Net. Dashboard and Diary use the same math; Diary now shows remaining and the Food − Exercise = Net line, and uses the same 2200 kcal default goal as the Dashboard for new accounts.
- Exercise entries are filtered to the selected day; macros are never reduced by exercise.

### Priority 5 — Interaction states and consistency
- Success messages appear only after storage confirmation.
- Errors appear inline for save failures; forms stay open with typed data intact.
- Buttons show loading and are disabled during submit.
- Empty states exist for no meals, no recent foods, no favorites, no search results, no search query, and no foods left in a camera result.
- Removed a React Native Web style bug in `IconButton` (`outline` inside a stylesheet caused console errors and a dev error toast that intercepted bottom-area clicks on web).
- Modal animations use `none` on web (avoids hidden/translated modals when animations are paused) and `slide` on native.

## Screen-by-screen summary

| Screen | State |
|---|---|
| Welcome / Onboarding | Working; kept existing layout; buttons meet touch size. Not deeply reworked. |
| Sign In / Register / Forgot / Reset | Working against real backend; verified register, sign out, sign in through the running app. |
| Dashboard | Working; net/gross/remaining clear; exercise sheet async + keyboard safe; touch targets raised. |
| Add Food tab | Working; recent/favorite adds persist first, show errors, block double taps; tab bar spacing fixed. |
| Camera / Scan / Gallery | UI and logic improved; cannot run native camera in this environment. |
| Search Food | Ranked, typo-tolerant, recent/favorites, custom fallback; double-tap safe. |
| Manual Entry | Full form with grams, notes, validation, saving state, persistence confirmation. |
| Diary | Food rows show notes; edit sheet works as a real modal; note edit and clear persist across reload. |
| Progress | Existing screen kept; not redesigned. |
| Profile & Settings | Save profile / log weight wait for persistence; sign out / delete confirmations work on web and native. |

## Known UX limitations

- Camera-based weight and oil estimates remain approximate. The UI now says so and provides correction controls.
- Real phone camera/gallery permission flows and hardware back behavior were not exercised in this pass.
- Native iOS/Android visual layout was not inspected on device or emulator.
- Google Sign-In requires OAuth client configuration and a development build; the unconfigured state shows guidance instead of a fake login.
