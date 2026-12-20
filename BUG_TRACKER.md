# Bug Tracker — MacroSnap Final Polish Pass

Date: 2026-12-18
Branch: `production-readiness`

Status legend: **Fixed** = changed and checked; **Fixed (previous pass)** = fixed earlier in this branch; **Open / Limitation** = not fixed or not verifiable here.

## Confirmed issues and fixes

| # | Area | Confirmed issue | Cause | Fix | Status |
|---|---|---|---|---|---|
| 1 | Auth | Sign-in failed reliably / could not reach server | `.env` pointed to stale LAN IP `10.3.204.174`; current host is `192.168.0.102`. Web preview also used the LAN IP | Updated `.env`; `resolveBackendApiEndpoint()` now uses `localhost:<port>` on web when configured endpoint is a private LAN IP | **Fixed** — browser sign-in verified with real backend |
| 2 | Notes | Notes disappeared / could not be saved | `MealEntry` had no `notes` field and no screen collected notes | Added `notes` to model, Manual Entry, Camera meal note, Diary edit; shown in diary rows; edit and clear persist | **Fixed** — browser test: add note, reload, edit note, reload, clear note |
| 3 | Saving | “Saved” appeared before data was stored; writes could be lost | Mutations dispatched immediately; debounced write after 400ms swallowed errors | Mutations now write to storage first, then update state; return Promise; UI awaits before success; errors shown; data kept on failure; duplicate IDs ignored | **Fixed** — save blocked until storage resolves; browser add/edit persisted across reload |
| 4 | Diary | Editing a meal could be invisible / off-screen | Edit sheet was a `View` rendered in normal flow inside the screen instead of a `Modal` | Converted to `Modal` + keyboard avoidance + bottom safe-area padding | **Fixed** — opened edit sheet in browser and saved changes |
| 5 | Camera | “This is wrong” button did nothing | `CorrectionModal` was defined but never rendered in JSX | Replaced with `src/components/CorrectionModal.tsx` and rendered it on the result screen | **Fixed** — code-level and typechecked; camera UI not run on device |
| 6 | Camera | Editing grams of a custom item kept old calories, and custom macros could not be corrected | Custom branch copied old macros; no nutrition inputs | Custom entries now store total values for shown grams, convert to per-100g, allow editing calories/macros, and scale on later gram changes | **Fixed** |
| 7 | Camera | No way to remove wrong items or add missing foods (oil, sauce); long wait could not be cancelled; stale result could land after cancel | Result list only allowed edit; analysis had no cancel token | Added remove with confirmation, “Add Missing Food”, ±10/±50g steppers, low-confidence banner, Cancel during analysis, run-id guard | **Fixed** |
| 8 | Camera | Analysis failures left user stuck with only Retake | No manual fallback on error / non-food screens | Added “Enter Manually Instead” / “Skip Analysis — Enter Manually” | **Fixed** |
| 9 | Camera/AI | “Curry” matched “Spices (mixed)”; Raita had no entry; Masala Dosa/Veg Pulao collapsed to simpler dishes | Bad synonym (`curry`→`masala`), missing foods, synonym rewrite before exact name match | Removed bad synonym, added Raita + Mixed Vegetable Curry, raw exact-name match first, tightened composite matcher/prompt | **Fixed (previous commit)** — 9/9 photo pipeline tests |
| 10 | Vision failover | Biryani request failed with HTTP 500 | First model 503 + second model timed out twice and exhausted whole budget before third model ran | 70s per attempt, timeouts fail over immediately, 210s total budget, server error message reaches app | **Fixed (previous commit)** |
| 11 | Search | Results unordered; misspellings found nothing; no recent/favorites on search screen | Substring match in DB order; no fuzzy stage | Relevance scoring, typo tolerance, recent foods, favorites, custom-food CTA | **Fixed** — 14 new search/summary logic tests pass |
| 12 | Diary | New accounts showed `/0g` goals and no remaining calories; exercise not shown in diary summary | Diary read `state.dailyGoal` directly and had no exercise input | Default 2200 kcal goal matching Dashboard; added `getDailySummary` and Food − Exercise = Net line | **Fixed** |
| 13 | Web | Console errors every time `IconButton` rendered; invisible dev error toast intercepted bottom-of-screen taps | `iconColor` style map used key `outline`, which React Native Web rejects inside `StyleSheet.create` | Renamed key to `outlineColor` and mapped the variant lookup | **Fixed** — clean console on Diary reload; row clicks no longer intercepted |
| 14 | Web | Sign Out / Delete / Remove confirmations did nothing on web | `Alert.alert` buttons are ignored by React Native Web | Added `confirmAction` / `notify` helper (`window.confirm`/`window.alert` on web, native Alert on device) | **Fixed** — sign out verified in browser |
| 15 | Web | Modals could open off-screen / hidden | Slide/fade Modal animations stay at initial transform when animations are paused (web preview and reduced-motion cases) | Modal animation is `none` on web, `slide`/`fade` on native | **Fixed** — edit modal opened on-screen in browser |
| 16 | Manual entry | No notes, no grams field, integer-only calories, no saving state, no double-tap guard, values cleared regardless of save result | Simple form implementation | Added grams, notes, decimal input support, 0 kcal support, bounds validation, loading state, error retention | **Fixed** — manual entry with note verified in browser |
| 17 | Profile | “Profile saved” / “Weight logged” shown before storage write finished; buttons could be double-tapped | Sync dispatch + immediate success text | Async save handlers await persistence, loading/disabled state, errors shown | **Fixed** |
| 18 | Dashboard | Exercise add fired and closed immediately; no saving/error path; keyboard could cover sheet | Sync add + no keyboard wrapper | Async `addExercise`, loading/disabled, inline error, keyboard avoiding sheet with scroll | **Fixed** |
| 19 | Layout | Tab labels could sit on home indicator / Android nav bar; nested Add Food screens still showed tab bar | Fixed tab height without safe-area inset; tab bar visible on nested screens | Height `58 + insets.bottom`, min tab height 48, `tabBarHideOnKeyboard`, nested routes hide tab bar | **Fixed** — verified in web layout; native safe area not tested on device |
| 20 | Touch targets | Several controls below 44pt (small buttons 36, icon targets 36–44, preset chips, star/favorite actions, header links) | Size configuration and small hit areas | sm 44 / md 48 / lg 54; icon 48; inputs 48; chips/steppers 44; row actions 44; header links 44 | **Fixed** |
| 21 | Forms | Keyboard could cover diary edit, exercise, correction and portion sheets | Plain overlays without keyboard avoidance | `KeyboardAvoidingView`, scrollable modal content, `keyboardShouldPersistTaps="handled"` | **Fixed** (static + web); native keyboard not tested on device |
| 22 | UI copy | Photo estimates could look exact | No uncertainty treatment | Low-confidence banner explains weight, oil and hidden ingredients cannot be read from a photo; estimate/source indicators kept; correction available | **Fixed** |
| 23 | Onboarding | Invalid age/height/weight uses `Alert.alert` | Not tested on web | Single-message alert works on native; web behavior of these three alerts not verified | **Open / minor** |
| 24 | Device setup | Phone cannot reach backend on LAN | Server default bind was loopback in this environment; `.env` LAN IP was stale (`192.168.0.102` vs `192.168.0.101`) | Server reads `HOST` (default `0.0.0.0`); `.env` set to current IP; native endpoint now follows Metro dev-server host when configured host is a private LAN IP | **Fixed** — typecheck; LAN bind confirmed by log; phone reachability not tested |
| 25 | Camera | After granting camera permission in Settings and returning, screen could stay on permission prompt | Permission was only fetched on first hook load | Refresh camera permission on `AppState` active; ask for permission only once (no repeat dialog loop) | **Fixed** — typecheck only; needs phone check |
| 26 | Safe areas (camera) | Shutter and Close controls could overlap the home indicator/notch; preview did not fill the screen | Camera preview used a padded SafeAreaView and fixed bottom offset 40; absolute children can ignore padding | Full-screen camera view, controls use `insets.top` / `insets.bottom`, top Close added on photo-review and no-food screens | **Fixed** — typecheck only; needs phone check |
| 27 | Safe areas (bottom sheets/screens) | Bottom content could sit under the home indicator on Manual Entry, Search, Profile, and Correction sheet | Screens excluded the bottom edge; nested routes hide the tab bar; correction sheet had fixed bottom padding | Added bottom safe-area edge to screens and `insets.bottom` padding to Correction Modal | **Fixed** — typecheck only; needs phone check |

## Remaining limitations (not bugs fixed here)

| Item | Reason |
|---|---|
| Real phone camera, gallery permissions, Android hardware back | No physical device or emulator run in this pass |
| iOS / Android release builds | Not run; needs EAS credentials/accounts |
| Google Sign-In end-to-end | No OAuth client IDs configured; unconfigured state shows guidance; server rejects missing/invalid tokens |
| Native visual check at multiple font scales | Only web at 390×844 and system dark theme inspected |
| Password reset email delivery | Uses `devCode` in dev; production email provider still needed |
| Cloud sync across devices | Data is local per account id on the device |
| Expired session | App keeps cached profile offline; server-required actions show an error, no dedicated re-auth screen |
