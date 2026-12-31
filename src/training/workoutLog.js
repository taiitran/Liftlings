import { fitathlonExerciseFields } from './fitathlonCourses.js';

// Phase 6F.2: Fast Workout & Weight Logger core module.
// Pure module — zero DOM dependencies, zero ctx.getImageData().

export const WORKOUT_SPLITS = [
  { id: 'push', label: 'Push', bonus: '+ATK', desc: 'Chest, shoulders & triceps' },
  { id: 'pull', label: 'Pull', bonus: '+SP.ATK / SP.DEF', desc: 'Back, rear delts & biceps' },
  { id: 'legs', label: 'Legs', bonus: '+HP / DEF', desc: 'Quads, glutes, hamstrings & calves' },
  { id: 'full', label: 'Full Body', bonus: 'Balanced', desc: 'Total-body compound work' },
  { id: 'cardio', label: 'Cardio / Conditioning', bonus: '+SPD', desc: 'Runs, intervals, sleds & circuits' }
];

export const VALID_SPLIT_IDS = WORKOUT_SPLITS.map(s => s.id);

export const INTENSITY_LEVELS = [
  { id: 'easy', label: 'Easy', mult: 0.75, eqVolumePerMin: 70 },
  { id: 'moderate', label: 'Moderate', mult: 1.0, eqVolumePerMin: 110 },
  { id: 'hard', label: 'Hard', mult: 1.35, eqVolumePerMin: 155 }
];

// Anti-cheat sanity caps so fake million-pound lifts can't distort Versus.
export const SANITY_CAPS = {
  maxWeightLb: 1500,
  maxRepsPerSet: 100,
  maxSetsPerExercise: 20,
  maxExercisesPerSession: 16,
  maxCardioMinutes: 180,
  maxCardioDistanceMiles: 150,
  maxCardioCalories: 5000,
  maxCountedSessionsPerDay: 2,
  maxExerciseNameLen: 48
};

export const SPLIT_TEMPLATES = {
  push: [
    { name: 'Bench Press', mode: 'weighted', sets: 4, reps: 8, weight: 135 },
    { name: 'Overhead Press', mode: 'weighted', sets: 3, reps: 10, weight: 85 }
  ],
  pull: [
    { name: 'Bent-Over Row', mode: 'weighted', sets: 4, reps: 8, weight: 135 },
    { name: 'Lat Pulldown', mode: 'weighted', sets: 3, reps: 12, weight: 100 }
  ],
  legs: [
    { name: 'Back Squat', mode: 'weighted', sets: 4, reps: 8, weight: 185 },
    { name: 'Romanian Deadlift', mode: 'weighted', sets: 3, reps: 10, weight: 155 }
  ],
  full: [
    { name: 'Goblet Squat', mode: 'weighted', sets: 3, reps: 10, weight: 65 },
    { name: 'Dumbbell Press', mode: 'weighted', sets: 3, reps: 10, weight: 45 },
    { name: 'Cable Row', mode: 'weighted', sets: 3, reps: 10, weight: 80 }
  ],
  cardio: [
    { name: 'Brisk Run / Bike', mode: 'cardio', minutes: 30, intensity: 'moderate', sets: 1, reps: 1, weight: 0 }
  ]
};

export const WORKOUT_PROGRAM_PRESETS = [
  { id: 'ppl', name: 'Push/Pull/Legs', sessions: [
    { name: 'Push', split: 'push', exercises: SPLIT_TEMPLATES.push },
    { name: 'Pull', split: 'pull', exercises: SPLIT_TEMPLATES.pull },
    { name: 'Legs', split: 'legs', exercises: SPLIT_TEMPLATES.legs }
  ] },
  { id: 'upper-lower', name: 'Upper/Lower', sessions: [
    { name: 'Upper', split: 'full', exercises: [...SPLIT_TEMPLATES.push, ...SPLIT_TEMPLATES.pull] },
    { name: 'Lower', split: 'legs', exercises: SPLIT_TEMPLATES.legs }
  ] },
  { id: 'full-body', name: 'Full Body', sessions: [
    { name: 'Full Body', split: 'full', exercises: SPLIT_TEMPLATES.full }
  ] },
  { id: 'cardio', name: 'Cardio', sessions: [
    { name: 'Cardio', split: 'cardio', exercises: SPLIT_TEMPLATES.cardio }
  ] }
];

export const MAX_ROUTINE_NAME = 48;

function isProgramId(id) {
  return WORKOUT_PROGRAM_PRESETS.some(program => program.id === id)
    || (typeof id === 'string' && /^routine-[\w-]{1,56}$/.test(id));
}

export function sanitizeActiveWorkoutProgram(raw) {
  return {
    id: isProgramId(raw?.id) ? raw.id : 'ppl',
    updatedAt: Math.max(0, Number.isFinite(raw?.updatedAt) ? raw.updatedAt : 0)
  };
}

export function todaysWorkout(db, now = Date.now()) {
  const id = db.activeWorkoutProgram?.id;
  const routine = db.workoutRoutines?.find(item => item.id === id && !item.deleted);
  const preset = WORKOUT_PROGRAM_PRESETS.find(program => program.id === id) || WORKOUT_PROGRAM_PRESETS[0];
  const program = routine || preset;
  const sessions = routine ? [{ ...routine, split: 'full' }] : preset.sessions;
  const today = localDateKey(now);
  const log = (db.workoutLogs || []).findLast(entry => entry.programId === program.id && entry.date <= today);
  const completedToday = log?.date === today;
  const index = log ? (log.programSession + Number(!completedToday)) % sessions.length : 0;
  const session = sessions[index];
  return {
    ...session, programId: program.id, programSession: index,
    programName: sessions.length > 1 ? `${program.name} · ${session.name}` : program.name,
    completedToday, weeklyGoal: sessions.length > 1 ? sessions.length : 3
  };
}

export function sanitizeWorkoutRoutine(raw) {
  if (!raw || typeof raw.id !== 'string' || !/^routine-[\w-]{1,56}$/.test(raw.id)) return null;
  const updatedAt = Math.max(0, Number.isFinite(raw.updatedAt) ? raw.updatedAt : 0);
  if (raw.deleted === true) return { id: raw.id, updatedAt, deleted: true };
  const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, MAX_ROUTINE_NAME) : '';
  const exercises = (Array.isArray(raw.exercises) ? raw.exercises : [])
    .filter(ex => typeof ex?.name === 'string' && ex.name.trim())
    .slice(0, SANITY_CAPS.maxExercisesPerSession)
    .map(ex => {
      const { name, sets, reps } = sanitizeExerciseEntry(ex);
      return { name, sets, reps };
    });
  return name && exercises.length ? { id: raw.id, name, exercises, updatedAt } : null;
}

export function sanitizeWorkoutRoutines(raw) {
  const routines = new Map();
  for (const item of Array.isArray(raw) ? raw : []) {
    const routine = sanitizeWorkoutRoutine(item);
    if (!routine) continue;
    const previous = routines.get(routine.id);
    if (!previous || routine.updatedAt > previous.updatedAt
      || (routine.updatedAt === previous.updatedAt && !previous.deleted)) {
      routines.set(routine.id, routine);
    }
  }
  return [...routines.values()].sort((a, b) => a.id.localeCompare(b.id));
}

export function localDateKey(tsOrDate = Date.now()) {
  const dt = tsOrDate instanceof Date ? tsOrDate : new Date(tsOrDate);
  if (!Number.isFinite(dt.getTime())) return localDateKey(Date.now());
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function normalizeSplitId(rawSplit = 'push') {
  const s = String(rawSplit || '').trim().toLowerCase();
  if (s === 'cardio / conditioning' || s === 'conditioning') return 'cardio';
  if (s === 'full body' || s === 'fullbody' || s === 'full-body') return 'full';
  return VALID_SPLIT_IDS.includes(s) ? s : 'full';
}

export function getSplitMeta(splitId) {
  const id = normalizeSplitId(splitId);
  return WORKOUT_SPLITS.find(s => s.id === id) || WORKOUT_SPLITS[0];
}

export function clampNum(val, min, max, fallback = min) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function sanitizeExerciseEntry(raw = {}) {
  raw ??= {};
  const mode = raw.mode === 'cardio' ? 'cardio' : raw.mode === 'bodyweight' ? 'bodyweight' : 'weighted';
  const name = String(raw.name || (mode === 'cardio' ? 'Conditioning' : mode === 'bodyweight' ? 'Bodyweight Move' : 'Lift'))
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, SANITY_CAPS.maxExerciseNameLen) || 'Exercise';

  const fitathlon = fitathlonExerciseFields(raw);
  if (mode === 'cardio') {
    const maxMinutes = fitathlon.course === 'stamina' && fitathlon.cardioPreset ? 240 : SANITY_CAPS.maxCardioMinutes;
    const minutes = maxMinutes === 240
      ? clampNum(raw.minutes, Number.MIN_VALUE, maxMinutes, 20)
      : Math.round(clampNum(raw.minutes, 1, maxMinutes, 20));
    const distanceMiles = Math.round(clampNum(raw.distanceMiles, 0, SANITY_CAPS.maxCardioDistanceMiles, 0) * 100) / 100;
    const calories = Math.round(clampNum(raw.calories, 0, SANITY_CAPS.maxCardioCalories, 0));
    const intensityObj = INTENSITY_LEVELS.find(lv => lv.id === raw.intensity) || INTENSITY_LEVELS[1];
    const eqSets = Math.max(1, Math.min(10, Math.round(minutes / 10)));
    const eqVolume = Math.round(minutes * intensityObj.eqVolumePerMin);
    return {
      ...fitathlon, name,
      mode: 'cardio',
      minutes,
      ...(distanceMiles > 0 ? { distanceMiles } : {}),
      ...(calories > 0 ? { calories } : {}),
      intensity: intensityObj.id,
      sets: eqSets,
      reps: 1,
      weight: 0,
      tonnage: 0,
      effectiveVolume: eqVolume,
      capped: raw.capped === true || Number(raw.minutes) > maxMinutes || Number(raw.distanceMiles) > SANITY_CAPS.maxCardioDistanceMiles
        || Number(raw.calories) > SANITY_CAPS.maxCardioCalories
    };
  }

  const rawSets = Number(raw.sets);
  const rawReps = Number(raw.reps);
  const rawWeight = Number(raw.weight);
  const sets = Math.round(clampNum(rawSets, 1, SANITY_CAPS.maxSetsPerExercise, 1));
  const reps = Math.round(clampNum(rawReps, 1, SANITY_CAPS.maxRepsPerSet, 1));

  if (mode === 'bodyweight') {
    const bwVolume = Math.round(sets * reps * 25); // credit steady bodyweight effort
    return {
      name,
      mode: 'bodyweight',
      sets,
      reps,
      weight: 0,
      tonnage: 0,
      effectiveVolume: bwVolume,
      capped: rawSets > SANITY_CAPS.maxSetsPerExercise || rawReps > SANITY_CAPS.maxRepsPerSet
    };
  }

  const safeWeight = clampNum(rawWeight, 0, SANITY_CAPS.maxWeightLb, 0);
  const weight = fitathlon.course === 'power' || fitathlon.course === 'volume' ? safeWeight : Math.round(safeWeight * 10) / 10;
  const tonnage = Math.round(sets * reps * weight);
  return {
    ...fitathlon, name,
    mode: 'weighted',
    sets,
    reps,
    weight,
    tonnage,
    effectiveVolume: tonnage,
    capped: raw.capped === true ||
      rawSets > SANITY_CAPS.maxSetsPerExercise ||
      rawReps > SANITY_CAPS.maxRepsPerSet ||
      rawWeight > SANITY_CAPS.maxWeightLb
  };
}

export function calculateSessionTotals(exercises = []) {
  let tonnage = 0;
  let effectiveVolume = 0;
  let totalSets = 0;
  let totalReps = 0;
  let cardioMinutes = 0;
  let capped = false;
  const clean = [];

  for (const raw of (Array.isArray(exercises) ? exercises : []).slice(0, SANITY_CAPS.maxExercisesPerSession)) {
    const ex = sanitizeExerciseEntry(raw);
    clean.push(ex);
    tonnage += ex.tonnage;
    effectiveVolume += ex.effectiveVolume;
    totalSets += ex.sets;
    totalReps += ex.mode === 'cardio' ? 0 : ex.sets * ex.reps;
    if (ex.mode === 'cardio') cardioMinutes += ex.minutes || 0;
    if (ex.capped) capped = true;
  }

  return {
    exercises: clean,
    tonnage: Math.round(tonnage),
    effectiveVolume: Math.round(effectiveVolume),
    totalSets,
    totalReps,
    cardioMinutes,
    capped
  };
}

export function createWorkoutLogEntry({
  split = 'push',
  exercises = [],
  note = '',
  timestamp = Date.now(),
  dateKey = null,
  id = null,
  programName = '',
  programId = null,
  programSession = 0
} = {}) {
  const safeTs = Number.isFinite(Number(timestamp)) && Number(timestamp) > 0 ? Number(timestamp) : Date.now();
  const safeSplit = normalizeSplitId(split);
  const totals = calculateSessionTotals(exercises);
  return {
    id: id || `wl-${safeTs}-${Math.random().toString(36).slice(2, 7)}`,
    date: typeof dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateKey) ? dateKey : localDateKey(safeTs),
    timestamp: safeTs,
    split: safeSplit,
    ...(typeof programName === 'string' && programName.trim() ? { programName: programName.trim().slice(0, MAX_ROUTINE_NAME) } : {}),
    ...(isProgramId(programId) ? { programId, programSession: Math.floor(clampNum(programSession, 0, 2)) } : {}),
    note: String(note || '').replace(/\s+/g, ' ').trim().slice(0, 120),
    exercises: totals.exercises,
    tonnage: totals.tonnage,
    effectiveVolume: totals.effectiveVolume,
    totalSets: totals.totalSets,
    totalReps: totals.totalReps,
    cardioMinutes: totals.cardioMinutes,
    capped: totals.capped
  };
}

export function sanitizeWorkoutLogs(rawLogs) {
  if (!Array.isArray(rawLogs)) return [];
  const out = [];
  for (const item of rawLogs) {
    if (!item || typeof item !== 'object') continue;
    const exercises = Array.isArray(item.exercises) ? item.exercises : [];
    if (!exercises.length && !Number(item.tonnage) && !Number(item.cardioMinutes)) continue;
    const clean = createWorkoutLogEntry({
      id: typeof item.id === 'string' && item.id.trim() ? item.id.trim().slice(0, 64) : undefined,
      split: item.split,
      exercises: exercises.length ? exercises : Number(item.tonnage)
        ? [{ name: 'Session', mode: 'weighted', sets: 1, reps: 1, weight: Number(item.tonnage) }]
        : [{ name: 'Conditioning', mode: 'cardio', minutes: item.cardioMinutes }],
      programName: item.programName,
      programId: item.programId,
      programSession: item.programSession,
      note: item.note,
      timestamp: item.timestamp,
      dateKey: item.date
    });
    out.push({ ...clean, capped: clean.capped || item.capped === true });
  }
  return out.sort((a, b) => a.timestamp - b.timestamp);
}

export function summarizeWorkoutHistory(logs = [], now = Date.now()) {
  const days = new Set(logs.map(log => log.date));
  const day = new Date(now);
  if (!days.has(localDateKey(day))) day.setDate(day.getDate() - 1);
  let streak = 0;
  while (days.has(localDateKey(day))) {
    streak++;
    day.setDate(day.getDate() - 1);
  }
  return {
    totalWorkouts: logs.length,
    lifetimeVolume: logs.reduce((sum, log) => sum + log.tonnage, 0),
    volume7d: summarizeRollingWindow(logs, { now }).tonnage7d,
    streak
  };
}

export function workoutProgress(logs = [], now = Date.now()) {
  const records = new Map();
  const volumeByDay = new Map();
  let lifetimeVolume = 0;
  for (const log of [...logs].sort((a, b) => a.timestamp - b.timestamp)) {
    lifetimeVolume += log.tonnage;
    volumeByDay.set(log.date, (volumeByDay.get(log.date) || 0) + log.tonnage);
    for (const ex of log.exercises) {
      if (ex.mode !== 'weighted' || ex.weight <= 0) continue;
      const key = ex.name.toLowerCase();
      const previous = records.get(key);
      const setVolume = Math.round(ex.weight * ex.reps * 10) / 10;
      const estimated1RM = ex.reps === 1 ? ex.weight : Math.round(ex.weight * (1 + ex.reps / 30) * 10) / 10;
      const heaviest = Math.max(previous?.heaviest || 0, ex.weight);
      const bestSetVolume = Math.max(previous?.bestSetVolume || 0, setVolume);
      const best1RM = Math.max(previous?.estimated1RM || 0, estimated1RM);
      const improved = !previous || heaviest > previous.heaviest || bestSetVolume > previous.bestSetVolume
        || best1RM > previous.estimated1RM;
      records.set(key, {
        name: previous?.name || ex.name, heaviest, bestSetVolume, estimated1RM: best1RM,
        recordDate: improved ? log.date : previous.recordDate
      });
    }
  }
  const daily = Array.from({ length: 7 }, (_, i) => {
    const day = new Date(now);
    day.setDate(day.getDate() + i - 6);
    const date = localDateKey(day);
    return { date, volume: volumeByDay.get(date) || 0, trained: volumeByDay.has(date) };
  });
  const personalRecords = [...records.values()].sort((a, b) => a.name.localeCompare(b.name));
  return {
    personalRecords, daily, lifetimeVolume,
    volume7d: daily.reduce((total, day) => total + day.volume, 0),
    daysTrained: daily.filter(day => day.trained).length,
    recentRecords: personalRecords.filter(record => daily.some(day => day.date === record.recordDate))
      .sort((a, b) => b.recordDate.localeCompare(a.recordDate)).slice(0, 3)
  };
}

export function sanitizeVersusRecords(rawRecords) {
  const out = {};
  if (!rawRecords || typeof rawRecords !== 'object' || Array.isArray(rawRecords)) return out;
  for (const [id, rec] of Object.entries(rawRecords)) {
    if (!id || !rec || typeof rec !== 'object' || Array.isArray(rec)) continue;
    const wins = Number.isFinite(Number(rec.wins)) && Number(rec.wins) >= 0 ? Math.floor(Number(rec.wins)) : 0;
    const losses = Number.isFinite(Number(rec.losses)) && Number(rec.losses) >= 0 ? Math.floor(Number(rec.losses)) : 0;
    out[String(id).slice(0, 80)] = {
      wins,
      losses,
      lastOutcome: rec.lastOutcome === 'won' || rec.lastOutcome === 'lost' ? rec.lastOutcome : null,
      lastAt: Number.isFinite(Number(rec.lastAt)) && Number(rec.lastAt) > 0 ? Number(rec.lastAt) : 0,
      trainerName: String(rec.trainerName || '').slice(0, 24)
    };
  }
  return out;
}

export function createEmptySplitCounts() {
  return { push: 0, pull: 0, legs: 0, full: 0, cardio: 0 };
}

/**
 * Computes the rolling 7-day training summary (plus previous 7-day block for PR Surge),
 * enforcing the daily cap of `SANITY_CAPS.maxCountedSessionsPerDay` sessions/calendar day.
 */
export function summarizeRollingWindow(workoutLogs = [], { now = Date.now(), days = 7 } = {}) {
  const safeNow = Number.isFinite(Number(now)) ? Number(now) : Date.now();
  const dayMs = 24 * 60 * 60 * 1000;
  const recentCutoff = safeNow - days * dayMs;
  const prevCutoff = safeNow - days * 2 * dayMs;

  const sorted = (Array.isArray(workoutLogs) ? workoutLogs : [])
    .filter(l => l && Number.isFinite(Number(l.timestamp)) && Number(l.timestamp) >= prevCutoff && Number(l.timestamp) <= safeNow + dayMs)
    .slice()
    .sort((a, b) => Number(a.timestamp) - Number(b.timestamp));

  const recentByDay = new Map();
  const prevByDay = new Map();

  for (const log of sorted) {
    const ts = Number(log.timestamp);
    const key = typeof log.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(log.date) ? log.date : localDateKey(ts);
    const bucket = ts >= recentCutoff ? recentByDay : prevByDay;
    const arr = bucket.get(key) || [];
    arr.push(log);
    bucket.set(key, arr);
  }

  const aggregate = (byDayMap) => {
    let workouts = 0;
    let rawTonnage = 0;
    let effectiveVolume = 0;
    let totalSets = 0;
    let cardioMinutes = 0;
    let ignoredForCap = 0;
    const splitCounts = createEmptySplitCounts();

    for (const dayLogs of byDayMap.values()) {
      const counted = dayLogs.slice(0, SANITY_CAPS.maxCountedSessionsPerDay);
      ignoredForCap += Math.max(0, dayLogs.length - counted.length);
      for (const l of counted) {
        workouts += 1;
        rawTonnage += Math.max(0, Number(l.tonnage) || 0);
        effectiveVolume += Math.max(0, Number(l.effectiveVolume ?? l.tonnage) || 0);
        totalSets += Math.max(0, Number(l.totalSets) || 0);
        cardioMinutes += Math.max(0, Number(l.cardioMinutes) || 0);
        const sp = normalizeSplitId(l.split);
        splitCounts[sp] = (splitCounts[sp] || 0) + 1;
      }
    }

    return {
      workouts,
      rawTonnage: Math.round(rawTonnage),
      volume: Math.round(effectiveVolume),
      totalSets,
      cardioMinutes,
      splitCounts,
      daysActive: byDayMap.size,
      ignoredForCap
    };
  };

  const cur = aggregate(recentByDay);
  const prev = aggregate(prevByDay);
  const latestTs = (Array.isArray(workoutLogs) ? workoutLogs : []).reduce(
    (max, l) => Math.max(max, Number.isFinite(Number(l?.timestamp)) ? Number(l.timestamp) : 0),
    0
  );

  return {
    workouts7d: cur.workouts,
    tonnage7d: cur.rawTonnage,
    volume7d: cur.volume,
    sets7d: cur.totalSets,
    cardioMinutes7d: cur.cardioMinutes,
    daysActive7d: cur.daysActive,
    splitCounts: cur.splitCounts,
    ignoredForDailyCap: cur.ignoredForCap,
    prevWorkouts7d: prev.workouts,
    prevVolume7d: prev.volume,
    updatedAt: latestTs
  };
}

export function buildQaPresetWorkout(kind = 'quick-push', now = Date.now()) {
  if (kind === 'heavy-legs') {
    // 28,000 lbs exact: Squat 4x10x350 (14,000) + Leg Press 4x10x350 (14,000)
    return createWorkoutLogEntry({
      split: 'legs',
      note: 'QA Heavy Legs preset',
      timestamp: now,
      exercises: [
        { name: 'Back Squat', mode: 'weighted', sets: 4, reps: 10, weight: 350 },
        { name: 'Leg Press', mode: 'weighted', sets: 4, reps: 10, weight: 350 }
      ]
    });
  }
  // 12,000 lbs exact: Bench 4x10x200 (8,000) + Incline DB 4x10x100 (4,000)
  return createWorkoutLogEntry({
    split: 'push',
    note: 'QA Quick Push preset',
    timestamp: now,
    exercises: [
      { name: 'Bench Press', mode: 'weighted', sets: 4, reps: 10, weight: 200 },
      { name: 'Incline Press', mode: 'weighted', sets: 4, reps: 10, weight: 100 }
    ]
  });
}

export function formatVolume(num = 0) {
  const n = Math.max(0, Math.round(Number(num) || 0));
  return `${n.toLocaleString('en-US')} lbs`;
}
