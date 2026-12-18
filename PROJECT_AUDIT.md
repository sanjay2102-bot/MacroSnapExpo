# MacroSnap — Project Audit (Phase 1)

Date: 2026-12-18
Repository: `C:\Users\krish\MacroSnapExpo`
Branch inspected: `master` (only `3f36676 Initial commit`; most app code was untracked)

## 1. Stack and configuration

| Item | Found | Status |
|---|---|---|
| Expo SDK | `expo ~58.1.3` (expected `~58.1.4`) | Fixed to `~58.1.4`; `expo install --check` now passes |
| React Native | `0.88.2` | OK |
| React | `19.3.0` | OK |
| Router | `expo-router ~58.1.1` file-based routing | OK after restructure |
| TypeScript | `~6.0.3`, strict | App + server `tsc --noEmit` pass |
| Expo Doctor | 2 checks failed before | 20/20 pass now |
| AGENTS.md | Says read Expo v54 docs | Noted; SDK is 58, verified with installed packages and Expo CLI |

## 2. Confirmed bugs found

### Critical / security
1. **`.env` and `server/.env` were not in `.gitignore`.** The server `.env` holds `AI_API_KEY`; a commit could leak it. Fixed.
2. **Auth was simulated on-device with plaintext passwords** stored in AsyncStorage (`AppContext.signIn/signUp`). Replaced with real backend auth (`/api/auth/*`), bcrypt hashes, JWT in `expo-secure-store`.
3. **Server users were in memory only** (lost on restart) and **Google login trusted a client-supplied email/name**. Now persisted to `server/data/users.json` (hashes only); Google verifies a real Google ID token via Google tokeninfo.
4. **JWT secret had a hardcoded fallback.** Now `JWT_SECRET` is required in production; dev prints a warning.
5. **Server accepted unverified `googleId`** and no auth rate limiting. Added auth rate limit (`40 / 15 min`) and strict validation.
6. **AI image base64 was stored in every MealEntry** (`imageData`), which bloated AsyncStorage and memory. Removed.

### Data persistence
7. **`AppContext` load-on-mount used stale `state.currentUser`** (state is `null` right after dispatch), so saved profile/goals/meals never reloaded after app restart. Fixed by loading with the local user id and hydrating all data before enabling saves.
8. **Logout deleted all user data.** Split into `logout` (session only, keeps data) and `deleteAccount` (permanent delete with confirmation).
9. No hydration guard on the save effect (could write nulls before load). Added `isHydrated`.
10. Guest/offline profile was never created during onboarding, so onboarding data was not persisted for users who did not sign up. Added guest session; guest data migrates to the first account that signs in.

### Navigation
11. **`app/(auth)/index.tsx` collided with `app/index.tsx`** (both resolved to `/`), and auth links (`/auth`, `/auth/register`) did not match routes. Renamed to `sign-in.tsx`; links updated.
12. **Four bottom tabs** (Home, Diary, Progress, Profile) plus Add Food outside tabs. Restructured to **Dashboard | Add Food**; Diary, Progress, Profile are stack screens.
13. `app/add-food` moved under `app/(tabs)/add-food`; old route links updated.

### Camera / AI
14. Camera analysis/diary save had no double-submit lock. Added ref lock for analysis and `isSaving` guard for Add to Diary.
15. Dates used `new Date().toISOString().slice(0,10)` (UTC) in camera, manual entry, search, onboarding, profile. Replaced with local `getTodayISO()` / `toISODate()`.
16. Camera opened from Gallery still required camera permission; added `pick=gallery` auto-open and let the picked photo render without camera permission.
17. `theme.colors.info` was used but is not a theme token (undefined color at runtime). Replaced.
18. Portion editing, gram scaling, correction modal, non-food rejection, model failover chain were already implemented; kept intact.

### Nutrition / food data
19. **Food database had duplicate entries** (`Lasagna` twice, `Margherita Pizza` / `Pizza Margherita`) and only ~104 entries despite a "190+" note. Removed duplicates; expanded to **195 unique entries** (added Raita and Mixed Vegetable Curry after the image test pass; includes oats, fruits, vegetables, seafood, paneer, protein supplements, packaged foods, Indian classics, restaurant meals). Unit tests verify uniqueness, coverage and macro scaling.
20. Search screen lacked autocomplete, favorites, recent foods, gram adjustment and meal type. Rebuilt.
21. Manual entry always saved to Lunch with no feedback loop. Now uses selected meal type, local date, success message and Done action.

### Tracking / UI
22. Dashboard had no exercise calories, net intake, quick actions or chart. Added exercise log (persisted), net = food − exercise, food/exercise/net cards, quick actions, 7-day chart.
23. Add Food tab lacked Recent, Favorites, Gallery and Custom Food. Added all.
24. Profile had no account management, no sign-out without deleting data, and no password change. Added.
25. Reset flow did not exist. Added backend reset-code endpoints and `forgot-password` screen.

### Config / release
26. `app.json` had `"userInterfaceStyle": "light"` (dark mode toggle existed), no bundle/package IDs, no version codes, outdated splash config, unnecessary storage permissions, and `expo-status-bar` listed as a plugin. Fixed; added `eas.json`.
27. `@types/react-native`, `@expo/config-plugins` installed directly (Expo Doctor failure). Removed.
28. Metro port 8091 configuration restored in npm scripts.

## 3. Still open / blockers

- **Real camera-photo identification still needs final QA.** Photo-like generated test images (burger, roti, biryani, laptop) now pass 9/9 via `npm run test:photos`; test with actual camera photos on a phone for lighting/angle edge cases.
- **Mobile UI was not viewed on a device/emulator.** Web export compiles; visual QA on iPhone 13/Android is still needed.
- **Password reset email delivery is not configured.** Reset codes are logged on the server (and returned as `devCode` outside production). Needs an email provider for production.
- **Google sign-in needs OAuth client IDs** (`EXPO_PUBLIC_GOOGLE_*_CLIENT_ID`, server `GOOGLE_CLIENT_ID`). The button shows a setup message until set.
- **Cloud sync is not implemented.** Diary data is local per account id on the device; signing in protects the account and migrates guest data, but does not sync meals across devices.
- **No Android/iOS native builds were produced** (no EAS credentials in this environment).
- **ESLint is not installed** in the project; no lint run was possible.
- AI provider latency (25–65 s) and 503 load errors remain provider-side; the client waits up to 5 minutes. The server retries 503s, fails over on timeouts (70 s per attempt), and returns upstream errors to the app.
