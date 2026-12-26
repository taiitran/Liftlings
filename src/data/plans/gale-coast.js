const ex = (id, name, sets, repRange, swapOrNote) => ({ id, name, sets, repRange, swapOrNote });

const WEEK_META = [
  { focus: 'Easy Upper & Lower rhythm', effort: 'Leave 3–4 clean reps in reserve. Bonus C & D days are completely optional.' },
  { focus: 'Find your favorite angles', effort: 'Leave 3 reps in reserve. Try optional C if you feel fresh.' },
  { focus: 'Steady sea breeze volume', effort: 'Leave 2–3 reps in reserve. Repeat easier set counts on busy weeks.' },
  { focus: 'Gentle rep progression', effort: 'Add one rep where form stays calm and crisp.' },
  { focus: 'Hold a comfortable tide', effort: 'Keep the lifts you enjoy most and swap anything uncomfortable.' },
  { focus: 'Clear sailing to the lighthouse', effort: 'Skip max tests. Celebrate six steady weeks along the coast.' }
];

const BADGES = [
  { week: 1, id: 'breeze', name: 'Breeze Badge', island: 'Harbor Pier', master: 'Captain Nori' },
  { week: 2, id: 'sail', name: 'Sail Badge', island: 'Gull Cove', master: 'Master Pip' },
  { week: 3, id: 'beacon', name: 'Beacon Badge', island: 'Driftwood Cape', master: 'Master Gale' },
  { week: 4, id: 'reef', name: 'Reef Badge', island: 'Tidepool Bluff', master: 'Master Coral' },
  { week: 5, id: 'squall', name: 'Squall Badge', island: 'Windmill Cliff', master: 'Master Kestrel' },
  { week: 6, id: 'horizon', name: 'Horizon Badge', island: 'Lighthouse Point', master: 'Champion Skye' }
];

export const galeCoast = {
  schemaVersion: 1,
  id: 'gale-coast-ul-v1',
  title: 'Gale Coast',
  regionName: 'Gale Coast',
  kind: 'region',
  theme: 'gale',
  tagline: 'Upper / Lower · 2 core + optional 2 bonus/week',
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
        name: 'Upper body',
        optional: false,
        exercises: [
          ex('flat-machine-chest-press', 'Flat machine chest press', mainSets, [8, 12], 'Or dumbbell bench press.'),
          ex('seated-cable-row', 'Seated cable row', mainSets, [8, 12], 'Or chest-supported dumbbell row.'),
          ex('dumbbell-overhead-press', 'Dumbbell overhead press', accSets, [8, 12], 'Or machine shoulder press.'),
          ex('close-grip-lat-pulldown', 'Close-grip lat pulldown', accSets, [8, 12], 'Or assisted pull-up.'),
          ex('dumbbell-curl', 'Dumbbell curl', accSets, [10, 15], 'Or cable biceps curl.')
        ]
      },
      {
        id: 'B',
        name: 'Lower body',
        optional: false,
        exercises: [
          ex('leg-press', 'Leg press', mainSets, [10, 15], 'Or goblet squat.'),
          ex('dumbbell-romanian-deadlift', 'Dumbbell Romanian deadlift', mainSets, [8, 12], 'Or cable pull-through.'),
          ex('leg-extension', 'Leg extension', accSets, [10, 15], 'Or dumbbell reverse lunge.'),
          ex('seated-leg-curl', 'Seated leg curl', accSets, [10, 15], 'Or lying leg curl.'),
          ex('standing-calf-raise', 'Standing calf raise', accSets, [12, 20], 'Or bodyweight calf raise.')
        ]
      }
    ];
    if (i >= 1) {
      sessions.push({
        id: 'C',
        name: 'Optional upper II',
        optional: true,
        exercises: [
          ex('incline-cable-press', 'Incline cable press', 2, [8, 12], 'Or incline dumbbell press.'),
          ex('machine-row', 'Machine row', 2, [8, 12], 'Or one-arm dumbbell row.'),
          ex('dumbbell-lateral-raise', 'Dumbbell lateral raise', 2, [12, 20], 'Or cable lateral raise.'),
          ex('overhead-cable-triceps-extension', 'Overhead cable triceps extension', 2, [10, 15], 'Or rope pushdown.')
        ]
      });
    }
    if (i >= 2) {
      sessions.push({
        id: 'D',
        name: 'Optional lower II',
        optional: true,
        exercises: [
          ex('machine-hip-thrust', 'Machine hip thrust', 2, [8, 12], 'Or bodyweight glute bridge.'),
          ex('dumbbell-reverse-lunge', 'Dumbbell reverse lunge', 2, [8, 12], 'Or bodyweight split squat.'),
          ex('lying-leg-curl', 'Lying leg curl', 2, [10, 15], 'Or seated leg curl.'),
          ex('pallof-press', 'Cable Pallof press', 2, [10, 15], 'Or forearm plank.')
        ]
      });
    }
    return {
      week: i + 1,
      tab: `W${i + 1}`,
      year: '',
      focus: m.focus,
      effort: m.effort,
      warmup: 'Warm up 5–10 minutes with gentle shoulder circles, hip swings, and light practice sets.',
      reflection: i === 5 ? 'Did you prefer 2, 3, or 4 visits a week?' : 'How was your energy between Upper and Lower?',
      notes: [['Core vs Bonus', 'Sessions A and B clear the coast stage. Optional C and D are just for extra fun.']],
      sessions
    };
  })
};
