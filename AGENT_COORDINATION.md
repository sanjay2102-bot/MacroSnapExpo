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
