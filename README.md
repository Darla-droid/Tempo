# Tempo — Music Practice Tracker

Tempo is a MERN expo project that helps musicians set a daily goal, log practice, and see how consistently they show up. React and Vite power the dashboard. Express runs the API on Node.js, and MongoDB stores accounts, login sessions, and practice records.

## Project plan

**Problem.** Music learners often struggle to practice consistently and remember what they worked on or how long they spent.

**Target users.** Students, beginners, and self-taught musicians who want to build a regular practice routine.

**Requirements.** Users can create an account, sign in, choose an instrument, set a daily time goal and reminder, check off practice with actual minutes, undo their check-off, and review weekly activity, streaks, and history. Each signed-in account has its own practice data.

**Workflow.** Sign in → choose an instrument and goal → set a reminder → check off practice → review progress.

**Song library.** Under Instruments, choose a tune to see an arrangement for the selected instrument. Beginner songs are available immediately. Intermediate unlocks after 3 completed practice days and Advanced after 7. Days count separately for each instrument and do not need to be consecutive. Each song includes bar-by-bar melody notes and an audio preview, with instrument-specific chords, fingerings, or a drum accompaniment pattern.

**Data flow.** The React dashboard calls the Express API. Express validates requests, checks the login session, and reads or updates MongoDB. The `accounts` collection keeps user preferences and practice entries keyed by local calendar date. The `sessions` collection holds hashed login tokens with expiration times. A practice check-off creates an entry, Progress reads it, goal and reminder changes update preferences, and Undo removes the entry.

## Run the project on Windows

For a local walkthrough with real accounts, use Node.js 22.9 or newer and run:

```powershell
npm install
npm run expo
```

Open [Tempo with local MongoDB](http://127.0.0.1:3001). The first run downloads MongoDB and can take several minutes. The command starts the app and a loopback-only MongoDB instance and keeps your data in `.tempo-data` between runs. Press Ctrl+C to stop it.

### Run in browser-only demo mode

To start the dashboard with browser-local demo data:

```powershell
npm install
npm run build
npm start
```

Open [Tempo](http://localhost:3001). The dashboard opens in demo mode and saves demo practice to this browser. You can try every tracker feature in demo mode.

### Use an existing MongoDB database

Start a local MongoDB instance or use a MongoDB Atlas connection string.

```powershell
Copy-Item .env.example .env
```

The example connects to local MongoDB on port 27017. For Atlas, set `MONGODB_URI` in `.env` to your database user's connection string and allow your machine to connect in Atlas. Restart `npm start`, click **Sign in**, and choose **Create an account**. MongoDB creates the `tempo` database and its collections when used. Keep `.env` private.

For frontend development, run `npm run api` and `npm run dev` in separate terminals and open the URL Vite prints. The dev proxy uses port 3001 for the API.

### Expo walkthrough

1. Create an account and open **Instruments**. Pick an instrument and save a daily goal.
2. Open **Overview**, enter your actual practice minutes, and select **Mark as practiced**.
3. Open **Progress** to show the weekly check-off and practice history. Log out and sign in again to show that MongoDB saved the session.
4. Set a reminder for the next minute under **Reminders**. Undo today's check-off first so the reminder can fire. Keep Tempo open for the in-app alert. Desktop notifications also require permission and browser support.

Tempo tracks one check-off per local calendar day. You can undo today's check-off and log it again. Practice history keeps the instrument used for each session. Demo data stays in the browser and account data is saved per user in MongoDB.

## Local end-to-end test

Install dependencies, then run `npx playwright install chromium` and `npm test`. The test starts a temporary MongoDB instance and downloads its MongoDB binary on the first run. It creates its own test account and does not use your `.env` or practice data. To use an installed Microsoft Edge instead of downloading Chromium, set `$env:TEMPO_BROWSER = 'msedge'` before running `npm test`.
