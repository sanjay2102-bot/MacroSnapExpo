# MacroSnap

**Live Demo:** https://macrostrackingapp.netlify.app

MacroSnap is a calorie and macro tracker built with React Native and Expo. It can scan a meal photo, look up foods in a database, or take a manual entry. It tracks meals, notes, exercise, weight, and daily goals.

Photo scans run through a separate Python machine-learning service. It detects each food, estimates a weight **range** with a confidence label, looks up per-100 g nutrition from a cited database, and reports fibre and a calorie range for hidden oil and sauces. It does not pretend that a photo gives an exact weight.

## Features

- **AI food photo analysis:** three scan modes. **Quick** uses one photo. **Precision** uses up to three angles. **Exact** uses a kitchen-scale weight. Review each item, adjust the weight with small/medium/large portions or a slider, correct the food, ingredients and cooking method, add missing items, or enter it manually. Low-confidence results ask for confirmation before saving.
- **Portion uncertainty:** every scan shows an estimated weight range and portion confidence instead of a false exact number.
- **Food search:** search a built-in food database with typo tolerance, scale macros by grams, and save favorites.
- **Manual entry:** add a custom food with name, serving, grams, calories, protein, carbs, fat, and a note.
- **Food diary:** browse by day, edit or delete meals, add notes, and see calories and macros per meal (breakfast, lunch, dinner, snacks).
- **Exercise and net calories:** log exercise, see Food − Exercise = Net, and track remaining or over-budget calories.
- **Dashboard and progress:** daily calorie ring, macro breakdown, 7-day chart, weight log, and trends.
- **Accounts:** email/password sign-up and sign-in, optional Google sign-in, password reset with a server code, display name, and password change. A guest profile also works on the device, and its data moves to the first account that signs in.
- **Offline diary:** diary data is saved on the device for the active profile. A dark mode option is included.

## Tech Stack

- **App:** React Native 0.88, Expo SDK 58, Expo Router, TypeScript, Expo Camera, Expo Image Picker, Expo Secure Store, AsyncStorage, React Native SVG, Expo Auth Session.
- **Server:** Node.js, Express, TypeScript, `tsx`, Google Generative AI (Gemini vision), JWT, bcryptjs, lowdb JSON storage, helmet, CORS, rate limiting.
- **ML service:** Python, FastAPI, ONNX Runtime, Depth Anything V2 Small (relative depth), scikit-learn portion regressor trained on Nutrition5k, USDA/IFCT nutrition database.
- **AI key safety:** the AI API key and the ML service key stay on the server in `server/.env` and `ml-service/.env`. The app only calls the backend.

## Setup

### Prerequisites

- Node.js and npm
- The Expo Go app (SDK 58) on a phone, or an emulator/browser for web
- A Gemini API key for photo analysis

### 1. Install the app

```bash
npm install
```

### 2. Set up the backend

```bash
cd server
npm install
cp .env.example .env
```

Edit `server/.env`:

- Set `AI_API_KEY` to your Gemini API key.
- Set `JWT_SECRET` to a long random string.
- Set `PORT` if you do not want the default `3001`.
- Set `CORS_ORIGIN` to your web origin in production.

Start the server:

```bash
npm start
```

### 3. Set up the app environment

From the project root:

```bash
cp .env.example .env
```

Set `EXPO_PUBLIC_BACKEND_ENDPOINT`:

- Web on this computer: `http://localhost:3001`
- Phone in Expo Go: `http://YOUR_COMPUTER_LAN_IP:3001` (the phone and computer must be on the same Wi-Fi)

Change the port in the URL if you changed `PORT` on the server.

### 4. Set up the ML service (optional but recommended)

The app still works without it: the Node server falls back to its built-in Gemini pipeline. The ML service adds real depth, calibrated weight ranges, fibre, feedback and the trained portion model.

```bash
cd ml-service
python -m venv .venv
.venv/Scripts/python.exe -m pip install -r requirements.txt   # Windows
# .venv/bin/python -m pip install -r requirements.txt         # Linux/macOS
.venv/Scripts/python.exe tools/download_models.py             # 26 MB depth model
cp .env.example .env
```

Set `ML_SERVICE_API_KEY` and `AI_API_KEY` in `ml-service/.env`. Then add to `server/.env`:

```
ML_SERVICE_URL=http://127.0.0.1:8010
ML_SERVICE_API_KEY=<same secret as ml-service/.env>
```

Start the ML service in a second terminal:

```bash
cd ml-service
.venv/Scripts/python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8010
```

Full details, model evaluation and training commands are in [`ml-service/README.md`](ml-service/README.md). Progress and current limits are in [`PROGRESS.md`](PROGRESS.md).

### 5. Run the app

```bash
npm start
```

Scan the QR code with Expo Go, or press `w` to open the web preview. You can also run:

```bash
npm run web
npm run android
npm run ios
```

### Checks

```bash
npm run typecheck
npm run test:logic
npm run test:api

# ML service tests and real-image smoke test
cd ml-service
.venv/Scripts/python.exe -m unittest discover -s tests -v
.venv/Scripts/python.exe tools/smoke_test.py --key dev-ml-secret

# Node -> ML integration (both services running)
node server/test-ml-integration.mjs
```

## Notes

- Never commit `.env` files. Only `.env.example` templates are tracked.
- Model files, datasets and user feedback images are not committed. The depth model downloads with one script.
- Password reset email is not set up yet. In development, the server returns the reset code in the response and logs it on the server.
- Diary data is stored locally per profile on the device. It is not synced across devices.
