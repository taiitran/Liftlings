const ex = (id, name, sets, repRange, swapOrNote) => ({ id, name, sets, repRange, swapOrNote });

export const FRONTIER_WORKOUTS = [
  {
    schemaVersion: 1,
    id: 'frontier-full-body',
    title: 'Full Body',
    regionName: 'The Wild Frontier',
    kind: 'frontier',
    theme: 'verdant',
    stamp: 'Scout Leaf',
    summary: 'Balanced compound circuit: press, row, squat, hinge, and optional carry.',
    shortVersion: { exerciseCount: 3, setsPerExercise: 1 },
    exercises: [
      ex('incline-machine-press', 'Incline machine press', 2, [8, 12], 'Or elevated push-up.'),
      ex('chest-supported-t-bar-row', 'Chest-supported T-bar row', 2, [8, 12], 'Or seated cable row.'),
      ex('leg-press', 'Leg press', 2, [10, 15], 'Or goblet squat.'),
      ex('dumbbell-romanian-deadlift', 'Dumbbell Romanian deadlift', 2, [8, 12], 'Or cable pull-through.'),
      ex('farmers-carry', "Dumbbell farmer's carry", 1, [30, 45], 'Count steady seconds.')
    ]
  },
  {
    schemaVersion: 1,
    id: 'frontier-push',
    title: 'Push',
    regionName: 'The Wild Frontier',
    kind: 'frontier',
    theme: 'cinder',
    stamp: 'Beacon Spark',
    summary: 'Chest, shoulders, and triceps with joint-friendly machine & cable defaults.',
    shortVersion: { exerciseCount: 3, setsPerExercise: 1 },
    exercises: [
      ex('flat-machine-chest-press', 'Flat machine chest press', 2, [8, 12], 'Or dumbbell bench press.'),
      ex('incline-cable-press', 'Incline cable press', 2, [8, 12], 'Or incline dumbbell press.'),
      ex('machine-shoulder-press', 'Machine shoulder press', 2, [8, 12], 'Or band overhead press.'),
      ex('cable-lateral-raise', 'Cable lateral raise', 2, [12, 20], 'Or dumbbell lateral raise.'),
      ex('cable-triceps-pushdown', 'Cable triceps pushdown', 2, [10, 15], 'Or rope pushdown.')
    ]
  },
  {
    schemaVersion: 1,
    id: 'frontier-pull',
    title: 'Pull',
    regionName: 'The Wild Frontier',
    kind: 'frontier',
    theme: 'gale',
    stamp: 'Compass Gale',
    summary: 'Lats, upper back, rear delts, and biceps with chest-supported options.',
    shortVersion: { exerciseCount: 3, setsPerExercise: 1 },
    exercises: [
      ex('close-grip-lat-pulldown', 'Close-grip lat pulldown', 2, [8, 12], 'Or neutral-grip lat pulldown.'),
      ex('chest-supported-dumbbell-row', 'Chest-supported dumbbell row', 2, [8, 12], 'Or machine row.'),
      ex('face-pull', 'Cable face pull', 2, [12, 20], 'Or reverse pec deck.'),
      ex('hammer-curl', 'Hammer curl', 2, [10, 15], 'Or cable biceps curl.'),
      ex('dumbbell-curl', 'Dumbbell curl', 1, [10, 15], 'Or preacher curl machine.')
    ]
  },
  {
    schemaVersion: 1,
    id: 'frontier-legs-glutes',
    title: 'Legs & Glutes',
    regionName: 'The Wild Frontier',
    kind: 'frontier',
    theme: 'timber',
    stamp: 'Ridge Print',
    summary: 'Squat, hinge, knee flexion/extension, and optional calves.',
    shortVersion: { exerciseCount: 3, setsPerExercise: 1 },
    exercises: [
      ex('goblet-squat', 'Goblet squat', 2, [8, 12], 'Or leg press.'),
      ex('machine-hip-thrust', 'Machine hip thrust', 2, [8, 12], 'Or bodyweight glute bridge.'),
      ex('seated-leg-curl', 'Seated leg curl', 2, [10, 15], 'Or lying leg curl.'),
      ex('leg-extension', 'Leg extension', 2, [10, 15], 'Or bodyweight split squat.'),
      ex('standing-calf-raise', 'Standing calf raise', 2, [12, 20], 'Or bodyweight calf raise.')
    ]
  },
  {
    schemaVersion: 1,
    id: 'frontier-arms-delts',
    title: 'Arms & Delts',
    regionName: 'The Wild Frontier',
    kind: 'frontier',
    theme: 'starlit',
    stamp: 'Starburst Crest',
    summary: 'Lateral raises, curls, and triceps extensions — great low-fatigue day.',
    shortVersion: { exerciseCount: 3, setsPerExercise: 1 },
    exercises: [
      ex('cable-lateral-raise', 'Cable lateral raise', 2, [12, 20], 'Or dumbbell lateral raise.'),
      ex('hammer-curl', 'Hammer curl', 2, [10, 15], 'Or dumbbell curl.'),
      ex('rope-pushdown', 'Rope pushdown', 2, [10, 15], 'Or overhead cable triceps extension.'),
      ex('reverse-pec-deck', 'Reverse pec deck', 2, [12, 20], 'Or band pull-apart.')
    ]
  },
  {
    schemaVersion: 1,
    id: 'frontier-core-mobility',
    title: 'Core & Mobility',
    regionName: 'The Wild Frontier',
    kind: 'frontier',
    theme: 'gale',
    stamp: 'Lantern Wave',
    summary: 'Bracing, carries, anti-rotation, and gentle thoracic/hip mobility.',
    shortVersion: { exerciseCount: 3, setsPerExercise: 1 },
    exercises: [
      ex('dead-bug', 'Dead bug', 2, [8, 12], 'Move slowly with low back calm.'),
      ex('pallof-press', 'Cable Pallof press', 2, [10, 15], 'Or band Pallof press.'),
      ex('kettlebell-suitcase-carry', 'Kettlebell suitcase carry', 2, [25, 40], 'Count seconds per side.'),
      ex('thoracic-open-book', 'Thoracic open-book stretch', 1, [6, 10], 'Gentle breath per side.'),
      ex('hip-90-90-switch', '90/90 hip switches', 1, [6, 10], 'Use hands for support.')
    ]
  },
  {
    schemaVersion: 1,
    id: 'frontier-home-bodyweight',
    title: 'Home / Bodyweight',
    regionName: 'The Wild Frontier',
    kind: 'frontier',
    theme: 'timber',
    stamp: 'Camp Compass',
    summary: 'Push-up progressions, towel/band rows, split squats, bridges, and planks.',
    shortVersion: { exerciseCount: 3, setsPerExercise: 1 },
    exercises: [
      ex('elevated-push-up', 'Elevated push-up', 2, [10, 15], 'Or wall push-ups / floor push-ups.'),
      ex('towel-isometric-row', 'Towel door-frame row', 2, [8, 12], 'Or band row.'),
      ex('split-squat', 'Bodyweight split squat', 2, [8, 12], 'Or chair squat.'),
      ex('glute-bridge', 'Bodyweight glute bridge', 2, [12, 20], 'Or single-leg glute bridge.'),
      ex('plank', 'Forearm plank', 1, [20, 45], 'Count calm seconds.')
    ]
  }
];

export function findFrontierById(id) {
  return FRONTIER_WORKOUTS.find(f => f.id === id) || null;
}
