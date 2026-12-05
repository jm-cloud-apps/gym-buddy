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
//   machine   true for a machine (leg press, leg curl, chest press)
//   each      true when you hold two dumbbells: the weight is per hand
//
// Step fields: name (optional heading, used for the superset), sets, minSets (for "2–3 sets"), rest (seconds), est (minutes).
//
// The same exercise can appear on more than one day (Leg Press is a Day 1
// swap and the Day 3 main lift): define it once below so both share one
// history and one target.

// Days in the rotation per week. The home screen counts toward it.
export const PER_WEEK = 3

const LEG_PRESS = { ex: 'leg-press', name: 'Leg Press', short: 'Leg press', reps: [8, 10], machine: true }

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
          LEG_PRESS,
        ],
        tip: 'Hold one heavy dumbbell at chest height; slow 3-second lowering phase.',
      },
      {
        id: 'd1-bench', step: '2', sets: 3, rest: 120, est: 8,
        options: [
          { ex: 'db-bench', name: 'Flat Dumbbell Bench Press', short: 'DB bench', reps: [8, 10], each: true },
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
          { ex: 'bulgarian-split-squat', name: 'Dumbbell Bulgarian Split Squat', short: 'Split squat', reps: [8, 10], per: 'leg', each: true },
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
          { ex: 'db-rdl', name: 'Dumbbell Romanian Deadlift (RDL)', short: 'RDL', reps: [8, 10], each: true },
        ],
        tip: 'Push hips back with a flat back until you feel a deep hamstring stretch; drive hips forward.',
      },
      {
        id: 'd2-ohp', step: '2', sets: 3, rest: 120, est: 8,
        options: [
          { ex: 'seated-db-ohp', name: 'Seated Dumbbell Overhead Press', short: 'Overhead press', reps: [8, 10], each: true },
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
          { ex: 'incline-db-press', name: 'Incline Dumbbell Press', short: 'Incline press', reps: [8, 10], each: true },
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
  {
    id: 'day3',
    name: 'Day 3',
    focus: 'Leg Press · Leg Curl · Row',
    steps: [
      {
        id: 'd3-warmup', step: '0', kind: 'warmup',
        name: 'Dynamic Warm-Up + Ramp-Up', sets: 2, rest: 45, est: 6,
        drills: ['Glute bridges', 'Walking lunges', 'Band/cable pull-aparts'],
        tip: 'Then 2 light warm-up sets on the leg press.',
      },
      {
        id: 'd3-legs', step: '1', sets: 3, rest: 120, est: 8,
        options: [
          LEG_PRESS,
          { ex: 'db-reverse-lunge', name: 'Dumbbell Reverse Lunge', short: 'Reverse lunge', reps: [8, 10], per: 'leg', each: true },
        ],
        tip: 'Feet shoulder-width in the middle of the platform; lower until your knees reach about 90° without your lower back lifting off the pad.',
      },
      {
        id: 'd3-curl', step: '2', sets: 3, rest: 90, est: 7,
        options: [
          { ex: 'seated-leg-curl', name: 'Seated Leg Curl', short: 'Leg curl', reps: [10, 12], machine: true },
          { ex: 'cable-pull-through', name: 'Cable Pull-Through', short: 'Pull-through', reps: [10, 12], cable: true },
        ],
        tip: 'Line your knees up with the machine’s pivot; curl hard, pause, then take 3 seconds to let the pad back up.',
      },
      {
        id: 'd3-row', step: '3', sets: 3, rest: 90, est: 8,
        options: [
          { ex: 'db-row', name: 'Single-Arm Dumbbell Row', short: 'DB row', reps: [8, 10], per: 'arm' },
          { ex: 'chest-supported-row', name: 'Chest-Supported Dumbbell Row', short: 'Chest-supported row', reps: [8, 10], each: true },
        ],
        tip: 'One knee and hand on a flat bench; pull the dumbbell to your hip, pause, and lower slowly.',
      },
      {
        id: 'd3-chest', step: '4', sets: 3, rest: 90, est: 7,
        options: [
          { ex: 'machine-chest-press', name: 'Machine Chest Press', short: 'Chest press', reps: [10, 12], machine: true },
          { ex: 'push-up', name: 'Push-Ups', short: 'Push-ups', reps: [8, 15], weighted: false },
        ],
        tip: 'Handles level with mid-chest; press without locking your elbows, and take 2 seconds on the way back.',
      },
      {
        id: 'd3-lateral', step: '5', sets: 3, rest: 45, est: 6,
        options: [
          { ex: 'db-lateral-raise', name: 'Dumbbell Lateral Raise', short: 'DB lateral raise', reps: [12, 15], each: true },
        ],
        tip: 'Lean forward slightly and lead with your elbows to shoulder height; lower over 3 seconds.',
      },
      {
        id: 'd3-arms', step: '6', name: 'Hammer Curl + Overhead Extension', sets: 3, rest: 60, est: 9,
        superset: [
          { ex: 'hammer-curl', name: 'Dumbbell Hammer Curl', short: 'Hammer curl', reps: [10, 12], each: true },
          { ex: 'overhead-cable-extension', name: 'Overhead Cable Tricep Extension', short: 'Overhead ext.', reps: [10, 12], cable: true },
        ],
        tip: 'Hammer curls first (palms facing in), then turn away from a low pulley, rope behind your head, and extend overhead. Rest after the extensions.',
      },
    ],
  },
]

export const dayById = id => PROGRAM.find(d => d.id === id) || PROGRAM[0]

// An exercise's definition by its history id (the first place it appears).
export function optionByEx(ex) {
  for (const day of PROGRAM) {
    for (const step of day.steps) {
      for (const o of step.options || step.superset || []) if (o.ex === ex) return o
    }
  }
  return null
}
