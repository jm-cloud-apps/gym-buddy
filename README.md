# Gym Buddy

A simple workout tracker for a two-day dumbbell and cable program, made for the iPhone home screen.

**Live:** https://jm-cloud-apps.github.io/gym-buddy/

## Put it on your iPhone

1. Open the link above in **Safari**.
2. Tap **Share**, then **Add to Home Screen**.
3. Always open it from that icon. The icon and a Safari tab keep separate logs.

## What it does

- **Alternates Day 1 and Day 2.** The home screen shows which day is next and what you did this week.
- **One card per exercise**, with sets × reps, rest time and the setup tip from the plan.
- **Shows last time's numbers** in the boxes. Tick ✓ with the boxes empty to log last time's weight and reps in one tap.
- **"Go heavier" hint** once you hit the top of the rep range on every set (+5 lb or 2.5 kg for dumbbells, one plate on the cable stack).
- **Rest timer** starts when you tick a set, and shows what's next. There's no rest between the two halves of the Day 2 superset.
- **Swaps** (Leg Press, Plank, Cable Fly, Reverse Crunches) keep their own history.
- **Works offline** after the first visit. Keeps the screen on during a workout (Settings).
- **History**, by workout or by exercise.

Your log is stored on the phone only (localStorage). Use **Settings → Save a backup file** now and then.

## Change the program

Everything about the plan (names, sets, reps, rest, tips) is in [`program.js`](program.js). Don't rename an exercise's `ex` id once you've logged it: history is keyed on it.

## Develop

Plain HTML, CSS and JavaScript modules. No build step and no dependencies.

```sh
npm test          # unit tests for logic.js (node --test)
npm run serve     # http://localhost:8080
npm run icons     # redraw icons/ (python3, standard library only)
```

GitHub Pages serves the `main` branch as is, so a push to `main` is a deploy.
