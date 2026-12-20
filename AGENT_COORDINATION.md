# Agent Coordination — MacroSnap

Date: 2026-12-18

## Agents named by the user
- **FCC Client Proxy** — client/UI work
- **Hans** — backend/feature work
- **Freebuff (this agent)** — audit, stabilization, integration, release readiness
- **Buffy (Freebuff coding agent)** — executing the work in this session

## Repository state checked before edits
- Branches: only `master` (`3f36676 Initial commit`). No other branches or worktrees existed.
- Worktree: large untracked app (`app/`, `src/`, `server/`) plus modified config files from earlier work. No separate agent worktrees were found.
- File timestamps showed last changes on 2026-12-07/2026-12-18 (previous Freebuff work + server restart script). No conflicting in-progress edits were observed.
- No force-push, reset, or deletion of user data was done.

## Ownership recorded for this session

| Area | Owner | Files |
|---|---|---|
| Navigation / tabs / routes | Freebuff | `app/_layout.tsx`, `app/index.tsx`, `app/(tabs)/_layout.tsx`, moved `app/(tabs)/add-food/*`, `app/diary/*`, `app/progress/*`, `app/profile/*`, `app/(auth)/*`, `app/(onboarding)/welcome.tsx`, `app/(onboarding)/completed.tsx` |
| App state / persistence / auth client | Freebuff | `src/context/AppContext.tsx`, `src/utils/authStorage.ts`, `src/components/GoogleSignInButton.tsx`, `src/models/index.ts` |
| Backend auth | Freebuff | `server/auth.ts`, `server/index.ts` (auth block replaced by `registerAuthRoutes`) |
| Food database / UI screens | Freebuff | `src/data/foods.ts`, `app/(tabs)/dashboard/index.tsx`, `app/(tabs)/add-food/*` |
| Config / release | Freebuff | `app.json`, `eas.json`, `package.json`, `.gitignore`, `.env.example`, `server/.env.example` |
| Docs / tests | Freebuff | `PROJECT_AUDIT.md`, `AGENT_COORDINATION.md`, `CHANGELOG.md`, `TEST_REPORT.md`, `RELEASE_CHECKLIST.md`, `PRIVACY_POLICY.md`, `server/test-logic.ts`, `server/test-api.mjs` |

Not touched: `server/index.ts` vision pipeline (model chain, prompt, failover), `src/utils/foodAnalysis.ts`, `src/utils/nutrition.ts`, `src/theme/*`, `src/components/ui/*`, onboarding step screens (except welcome/completed). Other agents' uncommitted files were left in place.

## Rules for the next agent
1. Run `git status` and `git diff` before editing shared files (`AppContext.tsx`, `camera.tsx`, `foods.ts`, `server/index.ts`, `package.json`).
2. Do not commit `server/.env`, `.env`, `server/data/`, or logs. They are now gitignored — keep it that way.
3. Server auth routes live in `server/auth.ts`; add new auth endpoints there, not in `index.ts`.
4. Data is stored per user id under AsyncStorage keys `user:<id>:<profile|dailyGoal|meals|weightProgress|exercises|favorites>`.
5. Auth API base URL uses `resolveBackendApiEndpoint()` from `src/utils/foodAnalysis.ts`.
6. After changing the food database, run `cd server && npx tsx test-logic.ts` (checks duplicates and coverage).
7. After changing server code, restart the server on port 3001 and run `node server/test-api.mjs`.
8. Keep primary navigation to two tabs: Dashboard and Add Food.

## Branch / commit plan
- Commit work on a separate branch `production-readiness` created from the current worktree; `master` is left untouched.
- Do not push without the user's approval.

## Final polish & QA pass (2026-12-18)

### Files changed in this pass
| Area | Owner | Files |
|---|---|---|
| Auth endpoint + web routing | Freebuff | `.env` (not committed), `src/utils/foodAnalysis.ts` (`resolveBackendApiEndpoint` web fallback) |
| Persistence + notes | Freebuff | `src/context/AppContext.tsx`, `src/models/index.ts`, `src/utils/nutrition.ts` |
| Diary + notes + summary | Freebuff | `app/diary/index.tsx` |
| Manual entry | Freebuff | `app/(tabs)/add-food/manual-entry.tsx` |
| Search + recent/favorites | Freebuff | `app/(tabs)/add-food/search-food.tsx`, `src/data/foods.ts` (search ranking/typo) |
| Camera corrections + review flow | Freebuff | `app/(tabs)/add-food/camera.tsx`, `src/components/CorrectionModal.tsx` (new) |
| Add Food tab | Freebuff | `app/(tabs)/add-food/index.tsx` |
| Dashboard + exercise sheet | Freebuff | `app/(tabs)/dashboard/index.tsx` |
| Profile saves + sign out/delete | Freebuff | `app/profile/index.tsx` |
| Design system / web fixes | Freebuff | `app/(tabs)/_layout.tsx`, `src/components/ui/Button.tsx`, `src/components/ui/Input.tsx` |
| Confirm helper | Freebuff | `src/utils/confirm.ts` (new) |
| Tests | Freebuff | `server/test-logic.ts` |
| Docs | Freebuff | `UX_AUDIT.md`, `BUG_TRACKER.md`, `QA_TEST_MATRIX.md`, `TEST_REPORT.md`, `CHANGELOG.md`, `AGENT_COORDINATION.md`, `RELEASE_CHECKLIST.md` |

### State checked before this pass
- `git status`: only pre-existing untracked files from other sessions; no uncommitted tracked changes from other agents.
- No other agent worktrees/branches were present. `FCC Client Proxy`, `Hans` and other `Freebuff` work was preserved. No force-push, reset, or production data change.

### New conventions
- State mutations in `AppContext` are async and persist BEFORE updating state. UI must `await` them before showing success.
- `MealEntry.notes?: string` stores notes; empty/whitespace means no note.
- Use `confirmAction` / `notify` from `src/utils/confirm.ts` for confirmations and simple alerts so web works.
- Do not put reserved CSS keys like `outline` inside React Native Web style objects; use long-form names (`outlineColor`).
- Camera correction lives in `src/components/CorrectionModal.tsx`; keep it rendered from the result screen.
- Web preview uses `localhost:3001`; physical devices use the current LAN IP in `.env` (`192.168.0.101:3001` right now — update it if DHCP changes). On native, a private LAN IP in `.env` is automatically replaced with the Metro dev-server host.

## Expo Go device pass (2026-12-20)
- **Status:** physical-phone tests blocked — no phone connected and no phone automation available. No phone flow is marked passed.
- Changed: `server/index.ts` (`HOST` env, default `0.0.0.0`), `src/utils/foodAnalysis.ts` (native endpoint follows Metro host for LAN), `app/(tabs)/add-food/camera.tsx` (permission refresh, single request, full-screen camera with insets, preview close buttons), `src/components/CorrectionModal.tsx` (bottom inset), `app/(tabs)/add-food/manual-entry.tsx`, `app/(tabs)/add-food/search-food.tsx`, `app/profile/index.tsx` (bottom safe-area edge).
- Agent terminal note: `NODE_OPTIONS` in this desktop forces Node servers to 127.0.0.1. Temporary Expo ngrok + Cloudflare tunnels were used only to check reachability and were stopped afterward. `.env` is back to `http://192.168.0.101:3001`.
- To test over USB on Android: start server and Expo, run `adb reverse tcp:3001 tcp:3001` and `adb reverse tcp:8091 tcp:8091`, open `exp://127.0.0.1:8091` in Expo Go.
