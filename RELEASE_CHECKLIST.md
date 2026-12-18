# Release Checklist — MacroSnap

## Done in code
- [x] Expo SDK aligned (`expo ~58.1.4`), `expo install --check` passes
- [x] Expo Doctor 20/20
- [x] TypeScript passes (app + server)
- [x] Web bundle exports
- [x] App name `MacroSnap`, slug `macrosnapexpo`, scheme `macrosnapexpo`
- [x] Android package `com.macrosnap.app`, `versionCode` 1
- [x] iOS bundle identifier `com.macrosnap.app`, `buildNumber` 1
- [x] App icon, adaptive icon, favicon, splash (via `expo-splash-screen` plugin)
- [x] Camera + photo-library permission text
- [x] Android permissions trimmed to `CAMERA`
- [x] Dark/light mode supported (`userInterfaceStyle: automatic`)
- [x] `.env` files and server data ignored by git
- [x] AI key stays server-side
- [x] Auth: hashed passwords, JWT in secure storage, rate limits, account deletion
- [x] `eas.json` with development / preview / production profiles
- [x] `PRIVACY_POLICY.md` draft
- [x] `CHANGELOG.md`, `TEST_REPORT.md`, `PROJECT_AUDIT.md`

## Needed before store submission (not done here)
- [ ] Deploy backend over HTTPS and set production `EXPO_PUBLIC_BACKEND_ENDPOINT`
- [ ] Set strong `JWT_SECRET` and restricted `CORS_ORIGIN` on the server
- [ ] Persist server users in a real database (currently `server/data/users.json`)
- [ ] Configure email delivery for password reset (e.g. Resend/SendGrid) and remove `devCode`
- [ ] Configure Google OAuth client IDs if Google sign-in is required
- [ ] Run real-photo vision tests (burger, roti, biryani, dosa, mixed, non-food)
- [ ] Manually test on iPhone and Android in Expo Go; fix any visual issues
- [ ] Decide whether a development build is needed (Expo Go supports current libraries, but verify on target devices)
- [ ] Create EAS project (`eas init`), log in, set credentials
- [ ] Production Android build: `eas build --platform android --profile production` (produces `.aab`)
- [ ] iOS build: `eas build --platform ios --profile production` (needs Apple Developer account)
- [ ] Configure Play Console app, signing (EAS-managed or upload key), Data Safety form
- [ ] Data Safety form answers: collects email/name (account), photos (meal analysis), no ads; data encrypted in transit; users can delete account
- [ ] Fill support email in `PRIVACY_POLICY.md` and host it at a public URL
- [ ] App Store privacy nutrition labels and review notes
- [ ] Verify nutrition disclaimers ("estimates, not medical advice")
- [ ] Commit and push only to authorized branches (`production-readiness` → review → merge)

## Data Safety quick answers (Google Play)
- Data collected: Email, Name (account management); Photos (app functionality — meal analysis).
- Data shared with third parties: Photos are sent to the AI provider for analysis.
- Data deletion: Available in-app (Profile → Delete Account) and by request to support.
- Security: Data encrypted in transit (use HTTPS in production).
