# Gym Logger

Offline-first personal gym log for the iPhone Home Screen. No backend, accounts or analytics: the log lives in IndexedDB on the phone.

```bash
npm install
npm run dev      # development
npm test         # progression, backup and statistics tests
npm run build    # production build in dist/
npm run preview  # serve the build (the service worker only runs here, not in dev)
```

## Where things are

| File | What it holds |
|---|---|
| `src/progression.ts` | All progression rules, as pure functions. Tests are in `progression.test.ts` |
| `src/liftPlan.ts` | The 12-week weights plan: weeks, sets, light and heavier weeks. Tests are in `liftPlan.test.ts` |
| `src/cardioPlan.ts` | The 12-week cardio plan and its rules. Tests are in `cardioPlan.test.ts` |
| `src/awards.ts` | Streak and medal rules, as pure functions. Tests are in `awards.test.ts` |
| `src/week.ts` | Week overview, next session and next exercise. Tests are in `week.test.ts` |
| `src/seed.ts` | Starting exercises, ranges, load steps and weekly plan (first launch only; afterwards edit in the app) |
| `src/model.ts`, `src/db.ts` | Data model and every write |
| `src/backup.ts` | JSON backup and restore, CSV export |
| `src/screens/` | The screens |

When the data model changes, add a new `this.version(n)` in `src/db.ts`. Never edit an existing version.

## Hosting

Live at https://gmft8.github.io/gym-logger/. Every push to `main` is tested, built and published by GitHub Actions.
**Pick the address once.** The phone ties the log to the web address; to move, back up at the old address and restore at the new one.

## Install on the iPhone

1. Open the address in Safari while online.
2. Tap Share, then **Add to Home Screen**. If there is an "Open as Web App" switch, leave it on.
3. Open **Gym** from the Home Screen, once, while online. Do this before logging: Safari and the installed app keep separate data.
4. Turn on Airplane Mode, close the app fully and open it again. It should load, and a set you log should still be there after another restart.
5. In **Data**, tap **Back up now** and save to iCloud Drive. Repeat weekly.

Deleting the Home Screen app deletes the log.
