const ex = (id, name, sets, repRange, swapOrNote) => ({ id, name, sets, repRange, swapOrNote });

const WEEK_META = [
  { focus: 'Zero-machine camp starter', effort: 'Use 0 lb for bodyweight lifts. Keep 3–4 clean reps left in the tank.' },
  { focus: 'Build calm control anywhere', effort: 'Slow the lowering phase a touch for extra feel without rushing.' },
  { focus: 'Optional mobility trail opens', effort: 'Short 3-lift sessions count equally while traveling or busy.' },
  { focus: 'Steady reps in living room or park', effort: 'Add a rep or try a slightly lower push-up angle when ready.' },
  { focus: 'Keep movements that energize you', effort: 'Swap any tricky balance move for a supported version.' },
  { focus: 'Travel-ready habit locked in', effort: 'No tests needed — enjoy moving strong with zero machines.' }
];

const BADGES = [
  { week: 1, id: 'moss', name: 'Moss Badge', island: 'Trailhead Clearing', master: 'Scout Fern' },
  { week: 2, id: 'birch', name: 'Birch Badge', island: 'Silver Grove', master: 'Guide Alder' },
  { week: 3, id: 'brook', name: 'Brook Badge', island: 'Stepping Stones', master: 'Guide Reed' },
  { week: 4, id: 'pinecone', name: 'Pinecone Badge', island: 'Needle Bend', master: 'Master Cedar' },
  { week: 5, id: 'hollow', name: 'Hollow Badge', island: 'Owl Hollow', master: 'Master Sage' },
  { week: 6, id: 'ridge', name: 'Ridge Badge', island: 'Timber Overlook', master: 'Champion Willow' }
];

export const timberTrail = {
  schemaVersion: 1,
  id: 'timber-trail-bw-v1',
  title: 'Timber Trail',
  regionName: 'Timber Trail',
  kind: 'region',
  theme: 'timber',
  tagline: 'Bodyweight / Travel · zero machines required',
  weightUnit: 'lb',
  defaultStart: '2026-12-28',
  weeklyGoal: ['A', 'B'],
  shortVersion: {
    workouts: ['A', 'B'],
    exerciseCount: 3,
    setsPerExercise: 1
  },
  badges: BADGES,
  weeks: WEEK_META.map((m, i) => {
    const mainSets = i < 2 ? 2 : 3;
    const accSets = i < 2 ? 1 : 2;
    const sessions = [
      {
        id: 'A',
        name: 'Travel full body A',
        optional: false,
        exercises: [
          ex('elevated-push-up', 'Elevated push-up', mainSets, [10, 15], 'Try wall push-ups or floor push-ups.'),
          ex('band-row', 'Band row', mainSets, [10, 15], 'No band? Try towel door-frame row.'),
          ex('chair-squat', 'Chair squat', mainSets, [10, 15], 'Or bodyweight split squat.'),
          ex('glute-bridge', 'Bodyweight glute bridge', accSets, [12, 20], 'Or single-leg glute bridge.'),
          ex('plank', 'Forearm plank', accSets, [20, 45], 'Count calm seconds while breathing steadily.')
        ]
      },
      {
        id: 'B',
        name: 'Travel full body B',
        optional: false,
        exercises: [
          ex('towel-isometric-row', 'Towel door-frame row', mainSets, [8, 12], 'Or inverted row / band row.'),
          ex('push-up', 'Push-up', mainSets, [8, 15], 'Or elevated push-up for a gentler angle.'),
          ex('split-squat', 'Bodyweight split squat', mainSets, [8, 12], 'Hold a wall for balance if helpful.'),
          ex('single-leg-glute-bridge', 'Single-leg glute bridge', accSets, [8, 12], 'Or standard glute bridge.'),
          ex('dead-bug', 'Dead bug', accSets, [8, 12], 'Or band Pallof press.')
        ]
      }
    ];
    if (i >= 2) {
      sessions.push({
        id: 'C',
        name: 'Optional flow & posture',
        optional: true,
        exercises: [
          ex('cat-cow-flow', 'Cat-cow spinal flow', 1, [8, 12], 'Move gently with each breath.'),
          ex('thoracic-open-book', 'Thoracic open-book stretch', 1, [6, 10], 'Alternate sides calmly.'),
          ex('hip-90-90-switch', '90/90 hip switches', 1, [6, 10], 'Use hands on the floor for support.'),
          ex('band-pull-apart', 'Band pull-apart', 2, [12, 20], 'Or gentle shoulder circles.')
        ]
      });
    }
    return {
      week: i + 1,
      tab: `W${i + 1}`,
      year: '',
      focus: m.focus,
      effort: m.effort,
      warmup: 'Spend 5 minutes marching lightly, rolling shoulders, and doing easy half-depth squats.',
      reflection: i === 5 ? 'Where was your favorite spot to train?' : 'What felt easiest to fit into your day?',
      notes: [['Bodyweight logging', 'Enter 0 in the weight field for bodyweight movements, then log your reps or seconds.']],
      sessions
    };
  })
};
