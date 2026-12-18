# MacroSnap Privacy Policy

Last updated: 2026-12-18

MacroSnap is a calorie and macro tracking app. This policy describes the data the app handles.

## Data stored on your device
- Profile details you enter: age, sex, height, weight, target weight, activity level and goal.
- Food diary entries, exercise entries, favorites, weight history and daily goals.
- App settings (theme).
- An account session token (stored with the device secure storage: Keychain on iOS, Keystore on Android).

Diary and profile data are stored locally on your device, keyed to your account or to the local guest profile. Signing out keeps this local data; deleting your account or local profile removes it.

## Data sent to the MacroSnap server
- **Meal photos:** when you scan or choose a meal photo, the image is sent to the MacroSnap backend. The backend sends it to a vision AI provider (Google Gemini) to identify foods and portions. Nutrition values come from the app's food database.
- **Account details:** email, name and password when you create an account or sign in. Passwords are stored only as bcrypt hashes on the server. The server stores your account id, email, name and creation date.
- **Password reset:** your email is used to create a short-lived reset code. Email delivery is not configured yet; until it is, reset codes are written to the server log.

## What is not collected
- No advertising identifiers.
- No location data.
- No contacts, messages or health-platform data.
- The AI API key stays on the server and is never sent to the app.

## Third parties
- **Google Gemini** (via the MacroSnap backend) processes meal photos to identify foods. Photos are not stored by MacroSnap after the response is returned.
- **Google Sign-In**, if enabled, verifies your Google identity. MacroSnap receives your email and name from the verified Google token.

## Your choices
- Use the app without an account (guest device profile).
- Sign out without deleting your diary.
- Delete your account and local data from Profile & Settings.
- Clear app data from your device settings.

## Children
MacroSnap is not directed to children under 13.

## Contact
Before publishing, replace this section with the developer's support email address.
