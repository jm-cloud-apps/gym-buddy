// The training program. Edit this file to change the plan: the app reads
// every name, target, rest time and tip from here.
//
// A day is a list of steps (one card each). A step either has `options`
// (the exercise plus any swap, like "or Leg Press") or a `superset` (two
// exercises done back to back). History is kept per exercise `ex` id, so a
// swap keeps its own record: your leg press numbers never mix with your
// goblet squat numbers.
//
// Option fields:
//   ex        stable id for history (don't rename once you've logged it)
//   name      full name;  short: used in the rest timer and superset rows
//   reps      [min, max] target, or null for a timed hold
//   unit      'reps' (default) or 'sec'
//   weighted  false for bodyweight moves (hides the weight box)
//   per       'leg' / 'arm' for one-side-at-a-time moves
//   cable     true when it's done on the cable stack
//
// Step fields: name (optional heading, used for the superset), sets, minSets (for "2–3 sets"), rest (seconds), est (minutes).

export const PROGRAM = [
  {
    id: 'day1',
    name: 'Day 1',
    focus: 'Squat · Bench · Row',
    steps: [
      {
        id: 'd1-warmup', step: '0', kind: 'warmup',
        name: 'Dynamic Warm-Up + Ramp-Up', sets: 2, rest: 45, est: 6,
        drills: ['Arm circles', 'Leg swings', 'Bodyweight squats'],
        tip: 'Then 2 light warm-up sets on your first lift.',
      },
      {
        id: 'd1-squat', step: '1', sets: 3, rest: 120, est: 8,
        options: [
          { ex: 'goblet-squat', name: 'Dumbbell Goblet Squat', short: 'Goblet squat', reps: [8, 10] },
          { ex: 'leg-press', name: 'Leg Press', short: 'Leg press', reps: [8, 10] },
        ],
        tip: 'Hold one heavy dumbbell at chest height; slow 3-second lowering phase.',
      },
      {
        id: 'd1-bench', step: '2', sets: 3, rest: 120, est: 8,
        options: [
          { ex: 'db-bench', name: 'Flat Dumbbell Bench Press', short: 'DB bench', reps: [8, 10] },
        ],
        tip: 'Flat bench; lower dumbbells until upper arms are just below bench level.',
      },
      {
        id: 'd1-row', step: '3', sets: 3, rest: 90, est: 7,
        options: [
          { ex: 'cable-row', name: 'Seated Cable Row', short: 'Cable row', reps: [10, 12], cable: true },
        ],
        tip: 'Attach a V-bar or straight bar; pull to your lower ribs while keeping your chest tall.',
      },
      {
        id: 'd1-split', step: '4', sets: 3, minSets: 2, rest: 90, est: 9,
        options: [
          { ex: 'bulgarian-split-squat', name: 'Dumbbell Bulgarian Split Squat', short: 'Split squat', reps: [8, 10], per: 'leg' },
        ],
        tip: 'Rear foot elevated on a flat bench; takes slightly longer because you train one leg at a time.',
      },
      {
        id: 'd1-lateral', step: '5', sets: 3, rest: 45, est: 7,
        options: [
          { ex: 'cable-lateral-raise', name: 'Single-Arm Cable Lateral Raise', short: 'Lateral raise', reps: [12, 15], per: 'arm', cable: true },
        ],
        tip: 'Set pulley to wrist height; provides smooth tension at the bottom where dumbbells feel too easy.',
      },
      {
        id: 'd1-core', step: '6', sets: 3, rest: 60, est: 6,
        options: [
          { ex: 'cable-crunch', name: 'Kneeling Cable Crunch', short: 'Cable crunch', reps: [12, 15], cable: true },
          { ex: 'plank', name: 'Plank', short: 'Plank', reps: null, unit: 'sec', weighted: false },
        ],
        tip: 'Attach rope at top pulley; crunch ribs toward hips without pulling with your arms.',
      },
    ],
  },
  {
    id: 'day2',
    name: 'Day 2',
    focus: 'Hinge · Press · Pulldown',
    steps: [
      {
        id: 'd2-warmup', step: '0', kind: 'warmup',
        name: 'Dynamic Warm-Up + Ramp-Up', sets: 2, rest: 45, est: 6,
        drills: ['Hip hinges', 'Torso twists', 'Band/cable pull-aparts'],
        tip: 'Then 2 light warm-up sets of RDLs.',
      },
      {
        id: 'd2-rdl', step: '1', sets: 3, rest: 120, est: 8,
        options: [
          { ex: 'db-rdl', name: 'Dumbbell Romanian Deadlift (RDL)', short: 'RDL', reps: [8, 10] },
        ],
        tip: 'Push hips back with a flat back until you feel a deep hamstring stretch; drive hips forward.',
      },
      {
        id: 'd2-ohp', step: '2', sets: 3, rest: 120, est: 8,
        options: [
          { ex: 'seated-db-ohp', name: 'Seated Dumbbell Overhead Press', short: 'Overhead press', reps: [8, 10] },
        ],
        tip: 'Set bench backrest one notch below vertical (~75–80°).',
      },
      {
        id: 'd2-pulldown', step: '3', sets: 3, rest: 90, est: 7,
        options: [
          { ex: 'lat-pulldown', name: 'Cable Lat Pulldown', short: 'Lat pulldown', reps: [8, 10], cable: true },
        ],
        tip: 'Wide or neutral-grip attachment; pull bar smoothly to your upper chest.',
      },
      {
        id: 'd2-incline', step: '4', sets: 3, rest: 90, est: 7,
        options: [
          { ex: 'incline-db-press', name: 'Incline Dumbbell Press', short: 'Incline press', reps: [8, 10] },
          { ex: 'cable-fly', name: 'Cable Fly', short: 'Cable fly', reps: [8, 10], cable: true },
        ],
        tip: 'Set bench to ~30° incline to hit upper chest.',
      },
      {
        id: 'd2-arms', step: '5', name: 'Tricep Pushdown + Bicep Curl', sets: 3, rest: 60, est: 9,
        superset: [
          { ex: 'rope-pushdown', name: 'Cable Rope Tricep Pushdown', short: 'Pushdown', reps: [10, 12], cable: true },
          { ex: 'cable-curl', name: 'Cable Bicep Curl', short: 'Curl', reps: [10, 12], cable: true },
        ],
        tip: 'Same pulley stack: pushdowns from the top, then drop the pin to the bottom for curls immediately after. Rest after the curls.',
      },
      {
        id: 'd2-rear', step: '6', sets: 3, rest: 60, est: 6,
        options: [
          { ex: 'face-pull', name: 'Cable Face Pulls', short: 'Face pulls', reps: [12, 15], cable: true },
          { ex: 'reverse-crunch', name: 'Reverse Crunches', short: 'Reverse crunch', reps: [12, 15], weighted: false },
        ],
        tip: 'Set rope at upper-chest height; pull toward your forehead with thumbs back for posture and rear-shoulder health.',
      },
    ],
  },
]

export const dayById = id => PROGRAM.find(d => d.id === id) || PROGRAM[0]

export function optionByEx(ex) {
  for (const day of PROGRAM) {
    for (const step of day.steps) {
      for (const o of step.options || step.superset || []) if (o.ex === ex) return o
    }
  }
  return null
}
