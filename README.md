# 🔥 FitStreak — Gym, Food & Weight Tracker

An installable app (Progressive Web App) for losing weight and staying consistent. Install it to your phone's home screen. It runs full-screen, works offline, and keeps all your data on your phone.

## Features

**🏋️ Gym workouts**
- 5 complete programs: Beginner Full Body, Push/Pull/Legs, Upper/Lower, Fat Burn Circuits, Dumbbells Only
- 65+ exercises, each with step-by-step instructions, tips, common mistakes, and a **▶ video button** that opens how-to-form videos
- Every workout shows **how long it takes** (estimated minutes) plus sets, reps, and rest time for each exercise
- Live workout mode: enter the **weight and reps for every set**, see what you did last time, check off sets, and a rest timer starts automatically (with a beep and vibration)
- Automatic **personal record (PR)** detection, an estimated 1-rep-max chart for each exercise, a plate calculator, and full workout history
- Build your own custom routines

**🍎 Food**
- **📷 Barcode scanner:** point the camera at a package and calories, protein, carbs, and fat fill in automatically (Open Food Facts database, 3M+ products)
- Online food search, 90+ built-in common foods, recents, favorites, and custom foods
- If a barcode isn't in the database, enter it once and it's saved for next time
- Calories left, protein/carbs/fat progress bars, meals, a water tracker, and 14-day trends

**📋 Body log**
- Weight (plus optional body fat % and waist), steps, resting heart rate, sleep (bed/wake times and quality), **bathroom #1 / #2 counters** (with the optional Bristol scale), mood, energy, and notes
- Charts for everything on the Progress screen

**🔥 Duolingo-style motivation**
- **Daily streak:** keep it by working out OR logging 3 things each day
- **Weekly gym streak:** weeks in a row hitting your workouts-per-week goal
- 🧊 Streak freezes (earn one every 7 days; they protect you automatically if you miss a day)
- XP, levels, daily quests, 34 achievements, confetti, and a consistency calendar

**🤝 Friends (steps only)**
- Share a link/code with friends and compete on a step leaderboard
- **Friends can only see your steps.** The share code is built from a whitelist (name, avatar, step goal, daily steps), so weight, food, workouts, sleep, heart rate, bathroom, and so on never leave your phone

**⚙️ Other**
- Auto-calculated calorie and macro targets (Mifflin-St Jeor), lb/kg, dark/light theme
- Export/import backup (JSON) and CSV export for spreadsheets

## Install it on your phone

The app needs to be served over HTTPS (needed for the camera and for installing).

1. Merge this branch into `main`.
2. On GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**. The included workflow deploys on every push to `main`.
3. Open the Pages URL on your phone:
   - **iPhone (Safari):** Share ⬆︎ → **Add to Home Screen**
   - **Android (Chrome):** ⋮ menu → **Install app**

> GitHub Pages on a private repo needs a paid GitHub plan. Otherwise, make the repo public, or drag the folder into any static host (Netlify Drop, Cloudflare Pages, Vercel).

### Run locally
```bash
python3 -m http.server 8000
# open http://localhost:8000
```

## Tech
Plain HTML/CSS/JavaScript modules: no build step and no dependencies. Data is stored in `localStorage`. The service worker (`sw.js`) provides offline support. Barcode scanning uses the browser's built-in `BarcodeDetector` when available, otherwise ZXing (loaded on first use from jsDelivr and then cached).
