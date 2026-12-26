const ex = (id, name, sets, repRange, swapOrNote) => ({ id, name, sets, repRange, swapOrNote });

const WEEK_META = [
  { focus: 'Settle into Push, Pull, and Legs', effort: 'Leave 3–4 clean reps in reserve. Space days however your week allows.' },
  { focus: 'Find smooth grooves on every ridge', effort: 'Leave 3 reps in reserve. Keep weights calm and steady.' },
  { focus: 'Add a set where recovery feels bright', effort: 'Leave 2–3 reps in reserve. Short visits still count equally.' },
  { focus: 'Small rep nudges, zero grinding', effort: 'Try one extra rep on sets that felt breezy last week.' },
  { focus: 'Enjoy the rhythm of the circuit', effort: 'Repeat weights if you feel tired. Skip anything that pinches.' },
  { focus: 'Peak calm before the summit hearth', effort: 'Skip max tests. Carry forward the lifts you genuinely like.' }
];

const BADGES = [
  { week: 1, id: 'ember', name: 'Ember Badge', island: 'Ash Basin', master: 'Smith Taro' },
  { week: 2, id: 'bellows', name: 'Bellows Badge', island: 'Iron Bridge', master: 'Guide Wren' },
  { week: 3, id: 'magma', name: 'Magma Badge', island: 'Basalt Steps', master: 'Master Flint' },
  { week: 4, id: 'quarry', name: 'Quarry Badge', island: 'Slag Terrace', master: 'Master Slate' },
  { week: 5, id: 'anvil', name: 'Anvil Badge', island: 'Caldera Rim', master: 'Master Brisk' },
  { week: 6, id: 'forgeheart', name: 'Forgeheart Badge', island: 'Summit Hearth', master: 'Champion Ember' }
];

export const cinderforgePeaks = {
  schemaVersion: 1,
  id: 'cinderforge-ppl-v1',
  title: 'Cinderforge Peaks',
  regionName: 'Cinderforge Peaks',
  kind: 'region',
  theme: 'cinder',
  tagline: 'Push / Pull / Legs · 6-week rotating circuit',
  weightUnit: 'lb',
  defaultStart: '2026-12-28',
  weeklyGoal: ['A', 'B', 'C'],
  shortVersion: {
    workouts: ['A', 'B', 'C'],
    exerciseCount: 3,
    setsPerExercise: 1
  },
  badges: BADGES,
  weeks: WEEK_META.map((m, i) => {
    const mainSets = i < 2 ? 2 : 3;
    const accSets = i < 1 ? 1 : 2;
    return {
      week: i + 1,
      tab: `W${i + 1}`,
      year: '',
      focus: m.focus,
      effort: m.effort,
      warmup: 'Warm up 5–10 minutes with light practice sets. Leave rest days between visits whenever you need them.',
      reflection: i === 5 ? 'Which Push, Pull, or Legs lift felt best?' : 'Which lift felt smoothest this week?',
      notes: [['Flexible spacing', 'Rotate A (Push), B (Pull), and C (Legs) at your own pace. Short visits count equally.']],
      sessions: [
        {
          id: 'A',
          name: 'Push ridge',
          optional: false,
          exercises: [
            ex('incline-dumbbell-press', 'Incline dumbbell press', mainSets, [8, 12], 'Try an incline machine press.'),
            ex('machine-shoulder-press', 'Machine shoulder press', mainSets, [8, 12], 'Try a dumbbell overhead press.'),
            ex('cable-chest-fly', 'Cable chest fly', accSets, [10, 15], 'Or pec deck machine fly.'),
            ex('cable-lateral-raise', 'Cable lateral raise', accSets, [12, 20], 'Or dumbbell lateral raise.'),
            ex('cable-triceps-pushdown', 'Cable triceps pushdown', accSets, [10, 15], 'Or rope pushdown.')
          ]
        },
        {
          id: 'B',
          name: 'Pull ridge',
          optional: false,
          exercises: [
            ex('neutral-grip-lat-pulldown', 'Neutral-grip lat pulldown', mainSets, [8, 12], 'Or close-grip lat pulldown.'),
            ex('chest-supported-t-bar-row', 'Chest-supported T-bar row', mainSets, [8, 12], 'Or seated cable row.'),
            ex('face-pull', 'Cable face pull', accSets, [12, 20], 'Or reverse pec deck.'),
            ex('hammer-curl', 'Hammer curl', accSets, [10, 15], 'Or cable biceps curl.'),
            ex('preacher-curl-machine', 'Preacher curl machine', accSets, [10, 15], 'Or dumbbell curl.')
          ]
        },
        {
          id: 'C',
          name: 'Legs ridge',
          optional: false,
          exercises: [
            ex('hack-squat', 'Hack squat', mainSets, [8, 12], 'Or leg press / goblet squat.'),
            ex('dumbbell-romanian-deadlift', 'Dumbbell Romanian deadlift', mainSets, [8, 12], 'Or cable pull-through.'),
            ex('leg-extension', 'Leg extension', accSets, [10, 15], 'Or bodyweight split squat.'),
            ex('seated-leg-curl', 'Seated leg curl', accSets, [10, 15], 'Or lying leg curl.'),
            ex('standing-calf-raise', 'Standing calf raise', accSets, [12, 20], 'Or bodyweight calf raise.')
          ]
        }
      ]
    };
  })
};
