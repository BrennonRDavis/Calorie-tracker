# Calorie Tracker (Android)

A private calorie and macro tracker for Android. No accounts, no social features —
everything stays on your phone.

## Features

- **Food logging** – search two free databases at once:
  - [USDA FoodData Central](https://fdc.nal.usda.gov/) (whole foods, restaurant & branded items)
  - [Open Food Facts](https://world.openfoodfacts.org/) (packaged foods, barcode lookup)
- **Full breakdown** – calories, protein, carbs, fat, plus fiber, sugar, saturated/trans fat,
  cholesterol, sodium, potassium, calcium, iron and vitamin C when the database has them.
- **Ask AI** – type something like “4 chicken tacos from Del Taco”, tap Ask Claude or Ask Gemini,
  copy the reply and paste it back. The app reads the numbers and logs them (optionally saving
  the result to My foods). Nothing is sent anywhere unless you tap one of those buttons.
- **Custom foods** – save your own items (e.g. “turkey burger – 320 kcal, 28 g protein”) and
  reuse them. Private to you; stored only on the device.
- **History** – 7 / 30 / 90 day and all-time charts for calories (columns vs. goal) and
  protein / carbs / fat (line or columns), daily table, and weight tracking.
- **Goals** – BMR (Mifflin-St Jeor) and maintenance calculator. Enter your weight and goal
  weight to get a table of daily calorie targets by pace. Loss is capped at **2 lbs/week**, with
  warnings when a target goes below a safe minimum.
- **Notifications** – a 7:00 AM weigh-in reminder and an 8:00 PM “log food and exercise”
  reminder by default, plus customizable meal reminders (times, messages, which meal), skip if
  already logged, a daily check-in that warns if you're under or over your goal (thresholds
  adjustable), and an instant alert when a meal puts you over.
- **Full report** – every recorded day in column charts, line graphs and tables, exported as a
  PDF you can print or save. CSV export and full backup/restore too.

## Install on your phone

1. On your Android phone, open this repo's **Releases** page on GitHub.
2. Download the latest `CalorieTracker-1.0.N.apk`.
3. Open it. If Android asks, allow your browser to **install unknown apps**, then tap Install.
4. Open the app → Settings → turn on notifications (and allow “Alarms & reminders” if prompted).

New builds install over the old one and keep your data (they're signed with the same key).

> Tip: the USDA search uses a shared demo key with a low hourly limit. Grab a free personal
> key at <https://api.data.gov/signup/> and paste it in Settings.

## Development

```bash
npm install
npm run dev          # run in a browser
npm test             # unit tests
npm run android:sync # build web app and copy into the Android project
cd android && ./gradlew assembleRelease   # needs Android SDK + JDK 21
```

Every push builds an APK in GitHub Actions (`.github/workflows/android.yml`) and attaches it to
a release.

Stack: React + TypeScript + Vite, Chart.js, jsPDF, Capacitor 7 (local notifications,
filesystem, share).
