export const PROFESSOR = 'Professor Tansy';

export const INTRO_LINES = [
  'Welcome to Grove Camp! I’m Professor Tansy. I keep the Guild’s field journals and help new Trainers meet their first Liftling.',
  'Your partner grows when you log a real workout. A quick visit counts just as much as a full one. Between visits, put your feet up and explore camp.',
  'The Guild keeps a badge trail from the camp gate to Champion’s Lantern. Another rookie is setting out with you. Let’s get both your cards ready.'
];

export const TRAINER_STYLES = {
  cap: { label: 'Trail Cap' },
  band: { label: 'Field Band' },
  tuft: { label: 'Wind Tuft' }
};

export const TRAINER_ACCENTS = {
  fern: { label: 'Fern', color: '#277a53' },
  ember: { label: 'Ember', color: '#a83e2e' },
  tide: { label: 'Tide', color: '#286591' },
  plum: { label: 'Plum', color: '#754a91' }
};

export const GUILD_TITLES = {
  newcomer: 'Grove Newcomer',
  scout: 'Lantern Scout',
  keeper: 'Field Keeper'
};

export const RIVAL_NAMES = ['Koa', 'Pip', 'Sable', 'Lark'];
export const RIVAL_TYPES = {
  sprinter: {
    label: 'Competitive Sprinter',
    description: 'Quick to turn a trail into a race.',
    lesson: 'I used to race the clock. An easy next visit has more pull than any finish line.',
    visits: 3, setsPerVisit: 4
  },
  lifter: {
    label: 'Heavy Lifter',
    description: 'Likes a big lift and is learning to leave some in reserve.',
    lesson: 'I left a few reps in reserve and showed up fresh. That felt bigger than any number.',
    visits: 2, setsPerVisit: 7
  },
  monk: {
    label: 'Discipline Monk',
    description: 'Keeps a steady rhythm with room for rest.',
    lesson: 'I treat rest like a line in my training journal. It belongs right beside the visits.',
    visits: 2, setsPerVisit: 5
  }
};

export const STARTERS = [
  { speciesId: 'mossby', role: 'Grove · Precision', flavor: 'A careful spotter who finds firm footing on even the shakiest trail.' },
  { speciesId: 'cinder', role: 'Ember · Power', flavor: 'A spirited partner with a warm spark and a strong opening move.' },
  { speciesId: 'ripplet', role: 'Tide · Stamina', flavor: 'An even-tempered paddler who can take a hit and keep moving.' }
];

export const CHAPTERS = [
  {
    id: 'first-footstep', title: 'A Rookie’s First Step', badge: 'Trail Seed',
    openingSpeaker: 'professor', opening: 'Your first entry is all the Guild needs. Pick a workout you’d be happy to come back to.',
    paths: [{ metric: 'visits', goal: 1, label: 'Log your first workout' }],
    milestone: 'Meet your rival at the camp gate', encounterSpeaker: 'rival',
    encounter: 'There’s ink in your journal already! I was waiting for the perfect day to start. Mind if I walk the next stretch with you?',
    xp: 20, stamps: 1
  },
  {
    id: 'steady-trail', title: 'The Steady Trail', badge: 'Twin Tracks',
    openingSpeaker: 'rival', opening: 'I drew two bootprints on my trail map. Think we can fill them in with two visits and a little breathing room?',
    paths: [
      { metric: 'week', goal: 2, label: 'Train on 2 days within any 7-day span' },
      { metric: 'visits', goal: 4, label: 'Log 4 total workouts at your own pace' }
    ],
    milestone: 'Compare journals at the ferry', encounterSpeaker: 'rival',
    encounter: 'I used to erase the blank days. Turns out the spaces make it easier to read the trail.',
    xp: 25, stamps: 1
  },
  {
    id: 'lantern-watch', title: 'Lantern Watch', badge: 'Hearth Lantern',
    openingSpeaker: 'captain', opening: 'We light the watch lantern for Trainers who keep coming back. Every visit adds the same little flame.',
    paths: [{ metric: 'visits', goal: 5, label: 'Log 5 total workouts' }],
    milestone: 'Join the captain at the watch lantern', encounterSpeaker: 'captain',
    encounter: 'Five entries. You’ve put enough light in that journal to guide someone else home.',
    xp: 30, stamps: 2
  },
  {
    id: 'ferry-circuit', title: 'The Ferry Circuit', badge: 'Waypoint Crest',
    openingSpeaker: 'professor', opening: 'The ferry captain takes Region Badges or a well-traveled journal. Which route sounds like yours?',
    paths: [
      { metric: 'badges', goal: 2, label: 'Earn 2 Region Badges' },
      { metric: 'visits', goal: 8, label: 'Log 8 total workouts on any route' }
    ],
    milestone: 'Reunite with your rival at the far dock', encounterSpeaker: 'rival',
    encounter: 'We took different trails and landed at the same dock. Let me see what you wrote on the way.',
    xp: 35, stamps: 2
  },
  {
    id: 'open-gate', title: 'The Open Gate', badge: 'Gatekeeper Seal',
    openingSpeaker: 'rival', opening: 'I’m keeping the gate open for the next rookies. Ten visits sounded huge when we were standing on their side.',
    paths: [{ metric: 'visits', goal: 10, label: 'Log 10 total workouts' }],
    milestone: 'Welcome the next rookies with your rival', encounterSpeaker: 'rival',
    encounter: 'They asked which session counts. I told them the one they can come back to. You would’ve said the same, right?',
    xp: 40, stamps: 3
  },
  {
    id: 'champion-lantern', title: 'Champion’s Lantern', badge: 'Champion Flame',
    openingSpeaker: 'captain', opening: 'Bring the Guild your Region Badges or twelve journal entries. Your partner has walked this whole trail with you.',
    paths: [
      { metric: 'badges', goal: 4, label: 'Earn 4 Region Badges' },
      { metric: 'visits', goal: 12, label: 'Log 12 total workouts on any route' }
    ],
    milestone: 'Light Champion’s Lantern with the Guild', encounterSpeaker: 'captain',
    encounter: 'By these entries and the trail you’ve shared, the Guild names you Champion. Come back whenever you’re ready. There’s a place by the lantern for you.',
    xp: 50, stamps: 4
  }
];
