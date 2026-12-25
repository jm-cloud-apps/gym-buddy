# Gym Buddy

A simple workout tracker for a three-day dumbbell and cable program (dumbbells up to 50 lb, an adjustable bench, one cable pulley, no machines), made for the iPhone home screen.

**Live:** https://jm-cloud-apps.github.io/gym-buddy/

## Put it on your iPhone

1. Open the link above in **Safari**.
2. Tap **Share**, then **Add to Home Screen**.
3. Always open it from that icon. The icon and a Safari tab keep separate logs.

## What it does

- **Rotates Day 1 → Day 2 → Day 3**, three sessions a week (say Mon/Wed/Fri). The home screen shows which day is next and how many of this week's 3 you've done.
- **One card per exercise**, with sets × reps, rest time and the setup tip from the plan.
- **Suggests today's numbers** in the boxes: last time's weight and reps, or, when it's time to go heavier, the next weight up at the bottom of the rep range. Tick ✓ with the boxes empty to log the suggestion in one tap.
- **+/− buttons** under the next set, so you rarely need the keyboard: weight by your jump size, reps by 1 (holds by 5 s). Tap into any row to move them there.
- **"Go heavier" hint** once you hit the top of the rep range on every set. Jumps are set in Settings → Your gym (dumbbells and the cable stack separately; 5 lb or 2.5 kg to start).
- **Never past the heaviest dumbbell** (50 lb, in Settings). At 50 lb the hint switches to adding a rep per set, then to slower lowering and pauses; the +/− buttons stop at 50.
- **"lb each"** on two-dumbbell moves, so it's clear the weight is per hand.
- **Setup notes** per exercise (seat height, pin, grip) shown on the card every time.
- **Rest timer** starts when you tick a set, and shows what's next. No rest between the two halves of a superset.
- **Swaps** (Front Squat, Plank, Single-Arm Cable Fly, Reverse Crunches, Step-Up, Cable Pull-Through, Chest-Supported Row, Single-Arm Cable Chest Press) keep their own history, and each shows its own how-to tip (with a "Watch how" video search) when picked.
- **New bests** called out when you finish, and marked in History.
- **History**, by workout (tap Edit to fix a typo) or by exercise, with a trend line (estimated one-rep max, so extra reps at 50 lb still count) and your best set.
- **Works offline** after the first visit. Keeps the screen on during a workout (Settings).

Your log is stored on the phone only (localStorage). Use **Settings → Save a backup file** now and then.

## Change the program

Everything about the plan (names, sets, reps, rest, tips, sessions per week) is in [`program.js`](program.js). Don't rename an exercise's `ex` id once you've logged it: history is keyed on it. To use the same exercise on two days, define it once as a constant and reuse it, so both days share one history.

## Develop

Plain HTML, CSS and JavaScript modules. No build step and no dependencies.

```sh
npm test          # unit tests for logic.js (node --test)
npm run serve     # http://localhost:8080
npm run icons     # redraw icons/ (python3, standard library only)
```

GitHub Pages serves the `main` branch as is, so a push to `main` is a deploy.
