// Gym programs. Each day lists exercises with sets, rep target and rest time.
// Duration is estimated from sets × (work time + rest) + warm-up/cool-down.

import { EX_BY_ID } from './exercises.js';

const x = (ex, sets, reps, rest) => ({ ex, sets, reps, rest });

const WARM = x('warmup-dynamic', 1, '6 min');
const COOL = x('cooldown-stretch', 1, '6 min');

export const PROGRAMS = [
  {
    id: 'beginner-full',
    name: 'Beginner Full Body',
    emoji: '🌱',
    level: 'Beginner',
    goal: 'Build the habit + learn the lifts',
    perWeek: 3,
    description: 'Three full-body days per week on machines and dumbbells. Perfect if you are new to the gym. Alternate Day A and Day B with a rest day in between.',
    days: [
      { name: 'Full Body A', focus: 'Legs · Push · Pull', items: [WARM, x('goblet-squat', 3, '10-12', 90), x('machine-chest-press', 3, '10-12', 75), x('lat-pulldown', 3, '10-12', 75), x('db-rdl', 3, '10-12', 90), x('lateral-raise', 2, '12-15', 45), x('plank', 3, '30s', 45), x('treadmill-incline', 1, '10 min'), COOL] },
      { name: 'Full Body B', focus: 'Legs · Push · Pull', items: [WARM, x('leg-press', 3, '10-15', 90), x('db-shoulder-press', 3, '10-12', 75), x('seated-cable-row', 3, '10-12', 75), x('leg-curl', 3, '12', 60), x('db-curl', 2, '12', 45), x('tricep-pushdown', 2, '12', 45), x('dead-bug', 3, '10 each', 30), COOL] },
    ],
  },
  {
    id: 'ppl',
    name: 'Push / Pull / Legs',
    emoji: '💪',
    level: 'Beginner–Intermediate',
    goal: 'Build muscle while losing fat',
    perWeek: 6,
    description: 'The classic split. Run it 3 days a week (once through) or 6 days a week (twice through). Each muscle group gets a focused session.',
    days: [
      { name: 'Push', focus: 'Chest · Shoulders · Triceps', items: [WARM, x('bench-press', 4, '6-8', 120), x('incline-db-press', 3, '8-10', 90), x('db-shoulder-press', 3, '8-12', 90), x('lateral-raise', 3, '12-15', 60), x('cable-fly', 3, '12-15', 60), x('tricep-pushdown', 3, '10-12', 60), x('overhead-tricep', 2, '10-12', 60), COOL] },
      { name: 'Pull', focus: 'Back · Biceps · Rear delts', items: [WARM, x('deadlift', 3, '5', 180), x('lat-pulldown', 3, '8-12', 90), x('seated-cable-row', 3, '10-12', 75), x('face-pull', 3, '15', 60), x('barbell-curl', 3, '8-12', 60), x('hammer-curl', 2, '10-12', 60), COOL] },
      { name: 'Legs', focus: 'Quads · Hamstrings · Glutes · Calves', items: [WARM, x('back-squat', 4, '6-8', 150), x('rdl', 3, '8-10', 120), x('leg-press', 3, '10-12', 90), x('leg-curl', 3, '12', 60), x('walking-lunge', 2, '10 each', 75), x('calf-raise', 4, '15', 45), x('hanging-leg-raise', 3, '10', 60), COOL] },
    ],
  },
  {
    id: 'upper-lower',
    name: 'Upper / Lower',
    emoji: '⚖️',
    level: 'Intermediate',
    goal: 'Strength + muscle, 4 days',
    perWeek: 4,
    description: 'Four days a week: two upper body days and two lower body days. A strength-focused day and a volume-focused day for each.',
    days: [
      { name: 'Upper Strength', focus: 'Heavy pressing & rowing', items: [WARM, x('bench-press', 4, '5', 150), x('barbell-row', 4, '6', 120), x('ohp', 3, '6-8', 120), x('pull-up', 3, 'max', 120), x('barbell-curl', 2, '10', 60), x('skull-crusher', 2, '10', 60), COOL] },
      { name: 'Lower Strength', focus: 'Heavy squat & hinge', items: [WARM, x('back-squat', 4, '5', 180), x('rdl', 3, '6-8', 150), x('bulgarian-split-squat', 3, '8 each', 90), x('leg-curl', 3, '10', 60), x('calf-raise', 4, '12', 45), x('ab-wheel', 3, '8', 60), COOL] },
      { name: 'Upper Volume', focus: 'Pump & hypertrophy', items: [WARM, x('incline-db-press', 4, '10', 90), x('chest-supported-row', 4, '10', 75), x('db-shoulder-press', 3, '10-12', 75), x('lat-pulldown', 3, '12', 75), x('lateral-raise', 3, '15', 45), x('rear-delt-fly', 3, '15', 45), x('hammer-curl', 3, '12', 45), x('tricep-pushdown', 3, '12', 45), COOL] },
      { name: 'Lower Volume', focus: 'Glutes & quads pump', items: [WARM, x('leg-press', 4, '12', 90), x('hip-thrust', 4, '10', 90), x('walking-lunge', 3, '12 each', 75), x('leg-extension', 3, '15', 60), x('leg-curl', 3, '15', 60), x('seated-calf-raise', 3, '20', 45), x('cable-crunch', 3, '15', 45), COOL] },
    ],
  },
  {
    id: 'fat-burn',
    name: 'Fat Burn Circuits',
    emoji: '🔥',
    level: 'All levels',
    goal: 'Max calorie burn, keep muscle',
    perWeek: 4,
    description: 'Fast-paced sessions with short rest and cardio finishers. Keeps your heart rate up the whole time. Great when weight loss is the #1 goal.',
    days: [
      { name: 'Circuit A — Lower + HIIT', focus: 'Legs · Conditioning', items: [WARM, x('goblet-squat', 3, '15', 45), x('kb-swing', 3, '20', 45), x('walking-lunge', 3, '10 each', 45), x('glute-bridge', 3, '20', 30), x('mountain-climber', 3, '40s', 30), x('hiit-sprints', 1, '16 min'), COOL] },
      { name: 'Circuit B — Upper + Incline', focus: 'Upper body · Steady cardio', items: [WARM, x('push-up', 3, '12-15', 45), x('db-row', 3, '12 each', 45), x('db-shoulder-press', 3, '12', 45), x('lat-pulldown', 3, '12', 45), x('bench-dip', 3, '12', 30), x('russian-twist', 3, '20', 30), x('treadmill-incline', 1, '25 min'), COOL] },
      { name: 'Circuit C — Full Body Burner', focus: 'Everything', items: [WARM, x('burpee', 3, '10', 45), x('leg-press', 3, '15', 45), x('machine-chest-press', 3, '15', 45), x('seated-cable-row', 3, '15', 45), x('bicycle-crunch', 3, '20', 30), x('rower', 1, '12 min'), COOL] },
      { name: 'Cardio + Core', focus: 'Active recovery', items: [x('stairmaster', 1, '15 min'), x('plank', 3, '45s', 30), x('side-plank', 2, '30s each', 30), x('dead-bug', 3, '10 each', 30), x('elliptical', 1, '20 min'), x('foam-roll', 1, '6 min')] },
    ],
  },
  {
    id: 'home-db',
    name: 'Dumbbells Only',
    emoji: '🏠',
    level: 'Beginner',
    goal: 'Train at home or a small gym',
    perWeek: 3,
    description: 'Only needs a pair of dumbbells and a bench (or the floor). Full-body, three times a week.',
    days: [
      { name: 'DB Day 1', focus: 'Full body', items: [WARM, x('goblet-squat', 4, '12', 75), x('db-bench', 3, '10-12', 75), x('db-row', 3, '10 each', 60), x('db-rdl', 3, '12', 75), x('lateral-raise', 3, '15', 45), x('plank', 3, '45s', 45), COOL] },
      { name: 'DB Day 2', focus: 'Full body', items: [WARM, x('bulgarian-split-squat', 3, '10 each', 75), x('db-shoulder-press', 3, '10', 75), x('incline-db-press', 3, '12', 75), x('rear-delt-fly', 3, '15', 45), x('db-curl', 3, '12', 45), x('overhead-tricep', 3, '12', 45), x('dead-bug', 3, '10 each', 30), COOL] },
      { name: 'DB Day 3', focus: 'Full body + conditioning', items: [WARM, x('walking-lunge', 3, '12 each', 60), x('push-up', 3, 'max', 60), x('db-row', 3, '12 each', 60), x('glute-bridge', 3, '20', 45), x('hammer-curl', 3, '12', 45), x('burpee', 3, '10', 60), x('jump-rope', 1, '8 min'), COOL] },
    ],
  },
];

export const PROGRAM_BY_ID = Object.fromEntries(PROGRAMS.map(p => [p.id, p]));

/** Resolve an item to the effective prescription (falls back to the exercise defaults). */
export function resolveItem(item) {
  const ex = EX_BY_ID[item.ex];
  if (!ex) return null;
  return {
    ex,
    sets: item.sets ?? ex.sets,
    reps: item.reps ?? ex.reps,
    rest: item.rest ?? ex.rest,
    duration: ex.track === 'cardio' ? (parseInt(item.reps) || ex.duration || 10) : null,
  };
}

/** Estimated duration of one item in seconds. */
export function itemSeconds(item) {
  const r = resolveItem(item);
  if (!r) return 0;
  if (r.ex.track === 'cardio') return r.duration * 60;
  const work = r.ex.track === 'time' ? 45 : 40; // ~40s per working set
  return r.sets * work + Math.max(0, r.sets - 1) * r.rest + 60; // + 60s setup / transition
}

export function dayMinutes(day) {
  return Math.round(day.items.reduce((a, it) => a + itemSeconds(it), 0) / 60);
}

export function dayMuscles(day) {
  const set = new Set();
  day.items.forEach(it => { const e = EX_BY_ID[it.ex]; if (e && e.type !== 'mobility') set.add(e.muscle); });
  return [...set];
}
