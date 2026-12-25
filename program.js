// The training program. Edit this file to change the plan: the app reads
// every name, target, rest time and tip from here.
//
// Equipment: dumbbells up to 50 lb, an adjustable bench and one adjustable
// cable pulley. No machines. (The heaviest dumbbell is a setting, so the app
// never suggests a weight the rack doesn't have.)
//
// A day is a list of steps (one card each). A step either has `options`
// (the exercise plus any swap, like "or Plank") or a `superset` (two
// exercises done back to back). History is kept per exercise `ex` id, so a
// swap keeps its own record: your front squat numbers never mix with your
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
//   each      true when you hold two dumbbells: the weight is per hand
//   tip       how to do it; shown when this option is picked (falls back to
//             the step's tip). Give every swap its own, so switching the
//             exercise switches the instructions too.
//
// Step fields: name (optional heading, used for the superset), sets, minSets (for "2–3 sets"), rest (seconds), est (minutes).
//
// To use the same exercise on two days, define it once as a constant and
// put that in both, so the two share one history and one target.

// Days in the rotation per week. The home screen counts toward it.
export const PER_WEEK = 3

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
          { ex: 'goblet-squat', name: 'Dumbbell Goblet Squat', short: 'Goblet squat', reps: [8, 10],
            tip: 'Hold one heavy dumbbell at chest height, elbows tucked; sit down between your knees with a slow 3-second lowering phase.' },
          { ex: 'db-front-squat', name: 'Dumbbell Front Squat', short: 'Front squat', reps: [8, 10], each: true,
            tip: 'Rest two dumbbells on the front of your shoulders, elbows up; stay tall and lower over 3 seconds. Switch to this when one 50 lb dumbbell gets light.' },
        ],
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
          { ex: 'cable-crunch', name: 'Kneeling Cable Crunch', short: 'Cable crunch', reps: [12, 15], cable: true,
            tip: 'Attach rope at top pulley; crunch ribs toward hips without pulling with your arms.' },
          { ex: 'plank', name: 'Plank', short: 'Plank', reps: null, unit: 'sec', weighted: false,
            tip: 'Forearms under your shoulders, body in one straight line; squeeze your glutes and brace your abs. End the set when your hips start to sag.' },
        ],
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
          { ex: 'incline-db-press', name: 'Incline Dumbbell Press', short: 'Incline press', reps: [8, 10], each: true,
            tip: 'Set the bench to ~30° incline to hit your upper chest; lower the dumbbells to the sides of your chest over 2 seconds.' },
          // One pulley, so the fly is one arm at a time (id kept: history stays).
          { ex: 'cable-fly', name: 'Single-Arm Cable Fly', short: 'Cable fly', reps: [10, 12], per: 'arm', cable: true,
            tip: 'Pulley at shoulder height, stand side-on in a split stance; with a soft elbow, sweep your hand across to the middle of your chest and back slowly. Don\'t let your torso turn.' },
        ],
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
          { ex: 'face-pull', name: 'Cable Face Pulls', short: 'Face pulls', reps: [12, 15], cable: true,
            tip: 'Set rope at upper-chest height; pull toward your forehead with thumbs back for posture and rear-shoulder health.' },
          { ex: 'reverse-crunch', name: 'Reverse Crunches', short: 'Reverse crunch', reps: [12, 15], weighted: false,
            tip: 'Lie on your back, knees bent to 90°; curl your hips off the floor toward your ribs, then lower slowly without swinging your legs.' },
        ],
      },
    ],
  },
  {
    id: 'day3',
    name: 'Day 3',
    focus: 'Lunge · Hinge · Row',
    steps: [
      {
        id: 'd3-warmup', step: '0', kind: 'warmup',
        name: 'Dynamic Warm-Up + Ramp-Up', sets: 2, rest: 45, est: 6,
        drills: ['Glute bridges', 'Walking lunges', 'Band/cable pull-aparts'],
        tip: 'Then 2 light warm-up sets of reverse lunges.',
      },
      {
        id: 'd3-legs', step: '1', sets: 3, rest: 90, est: 9,
        options: [
          { ex: 'db-reverse-lunge', name: 'Dumbbell Reverse Lunge', short: 'Reverse lunge', reps: [8, 10], per: 'leg', each: true,
            tip: 'Step back into a long stride and drop your back knee toward the floor; drive up through your front heel. Do all reps on one leg, then the other.' },
          { ex: 'db-step-up', name: 'Dumbbell Step-Up', short: 'Step-up', reps: [8, 10], per: 'leg', each: true,
            tip: 'Flat bench, whole foot on it; drive up through that heel without pushing off your back foot, then lower slowly. All reps on one leg, then the other.' },
        ],
      },
      {
        id: 'd3-hinge', step: '2', sets: 3, rest: 60, est: 8,
        options: [
          { ex: 'db-single-leg-rdl', name: 'Dumbbell Single-Leg RDL', short: 'Single-leg RDL', reps: [10, 12], per: 'leg',
            tip: 'Dumbbell in the hand opposite the working leg; hinge until your torso is nearly flat, hips square, then stand tall. Touch a bench with your free hand if you wobble.' },
          { ex: 'cable-pull-through', name: 'Cable Pull-Through', short: 'Pull-through', reps: [12, 15], cable: true,
            tip: 'Rope on the low pulley; face away and straddle the cable. Push your hips back until you feel your hamstrings, then drive them forward and squeeze your glutes.' },
        ],
      },
      {
        id: 'd3-row', step: '3', sets: 3, rest: 90, est: 8,
        options: [
          { ex: 'db-row', name: 'Single-Arm Dumbbell Row', short: 'DB row', reps: [8, 10], per: 'arm',
            tip: 'One knee and hand on a flat bench; pull the dumbbell to your hip, pause, and lower slowly.' },
          { ex: 'chest-supported-row', name: 'Chest-Supported Dumbbell Row', short: 'Chest-supported row', reps: [8, 10], each: true,
            tip: 'Bench at ~30° incline, chest on the pad; row both dumbbells toward your hips and squeeze your shoulder blades together at the top.' },
        ],
      },
      {
        id: 'd3-chest', step: '4', sets: 3, rest: 90, est: 7,
        options: [
          { ex: 'db-squeeze-press', name: 'Dumbbell Squeeze Press', short: 'Squeeze press', reps: [10, 12], each: true,
            tip: 'Flat bench, palms facing each other; press the dumbbells together hard the whole time and lower them to your chest over 2 seconds.' },
          { ex: 'single-arm-cable-press', name: 'Single-Arm Cable Chest Press', short: 'Cable press', reps: [10, 12], per: 'arm', cable: true,
            tip: 'Pulley at chest height; face away in a split stance and press straight forward without letting your torso twist.' },
        ],
      },
      {
        id: 'd3-lateral', step: '5', sets: 3, rest: 45, est: 5,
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
