import { KG_PER_LB, validDotsDivision } from './weighIn.js';

export const POWER_LIFTS = {
  squat: { name: 'Squat', cap: 1100 },
  bench: { name: 'Bench Press', cap: 750 },
  deadlift: { name: 'Deadlift', cap: 1100 },
  snatch: { name: 'Snatch', cap: 600 },
  cleanJerk: { name: 'Clean & Jerk', cap: 600 }
};
export const POWER_FORMATS = { big3: 'Powerlifting Big 3', olympic: 'Olympic', single: 'Single Lift' };
export const VOLUME_EQUIPMENT = { all: 'All Equipment', free: 'Free Weights Only' };
export const STRENGTH_EQUIPMENT = { free: 'Barbell / other free weights', dumbbell: 'Dumbbells', machine: 'Machine / sled' };
export const VOLUME_PRESETS = {
  ...POWER_LIFTS,
  overhead: { name: 'Overhead Press' },
  dumbbellBench: { name: 'Dumbbell Bench Press', equipment: 'dumbbell' },
  dumbbellRow: { name: 'Dumbbell Row', equipment: 'dumbbell' },
  legPress: { name: 'Leg Press', equipment: 'machine' },
  sled: { name: 'Sled Push', equipment: 'machine' },
  latPulldown: { name: 'Lat Pulldown', equipment: 'machine' }
};

export const CARDIO_PRESETS = {
  treadmill: { name: 'Treadmill / Walk-Run', fields: { speedMph: ['Speed (mph)', 3], inclinePct: ['Incline (%)', 0] } },
  cycling: { name: 'Cycling / Spin', fields: { level: ['Level (1–10)', 5], speedMph: ['Or speed (mph)', ''] } },
  rowing: { name: 'Rowing / SkiErg', fields: { pace500mSec: ['500 m pace (seconds)', 130] } },
  stairs: { name: 'StairMaster', fields: { level: ['Level (1–20)', 5] } },
  swimming: { name: 'Swimming', fields: { distanceYards: ['Distance (yards)', 600] } }
};

const DOTS = {
  men: { max: 210, coeff: [-0.0000010930, 0.0007391293, -0.1918759221, 24.0900756, -307.75076] },
  women: { max: 150, coeff: [-0.0000010706, 0.0005158568, -0.1126655495, 13.6175032, -57.96288] }
};

export function dotsDenom(bodyweightKg, division) {
  if (!validDotsDivision(division) || !Number.isFinite(bodyweightKg) || bodyweightKg <= 0) return Infinity;
  const { max, coeff } = DOTS[division];
  const bw = Math.min(max, Math.max(40, bodyweightKg));
  return coeff.reduce((sum, term) => sum * bw + term);
}

export const scoreDots = (totalKg, bodyweightKg, division) => totalKg * 500 / dotsDenom(bodyweightKg, division);
export function scoreVolume(totalKg, rules, participant) {
  return rules.scoring === 'dots'
    ? scoreDots(totalKg, participant.bodyweightKg, participant.dotsDivision) / 25
    : totalKg / 35;
}

export function fitathlonPowerLifts(rules) {
  if (rules.powerFormat === 'single') return [rules.singleLift];
  if (rules.powerFormat === 'olympic') return ['snatch', 'cleanJerk'];
  return ['squat', 'bench', 'deadlift'];
}

const nameKey = text => String(text || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '');
const liftAliases = { backsquat: 'squat', barbellbacksquat: 'squat', barbellbenchpress: 'bench',
  benchpressbarbell: 'bench', conventionaldeadlift: 'deadlift', cleanandjerk: 'cleanJerk' };
export function powerLift(exercise) {
  const key = nameKey(exercise.name);
  return Object.keys(POWER_LIFTS).find(id => nameKey(POWER_LIFTS[id].name) === key)
    || (Object.hasOwn(liftAliases, key) ? liftAliases[key] : undefined);
}

export function strengthEquipment(exercise) {
  const name = String(exercise.name || '').toLowerCase();
  const preset = Object.values(VOLUME_PRESETS).find(item => nameKey(item.name) === nameKey(name));
  if (preset) return preset.equipment || 'free';
  if (/\b(?:dumbbells?|db)\b/.test(name)) return 'dumbbell';
  if (/\b(?:machine|sled|cable|smith|leg press|pulldown|pec deck|leg extension)\b/.test(name)) return 'machine';
  if (powerLift(exercise) || /\b(?:barbell|kettlebells?)\b/.test(name)) return 'free';
  return Object.hasOwn(STRENGTH_EQUIPMENT, exercise.equipment) ? exercise.equipment : '';
}

const inRange = (value, min, max) => value !== '' && value != null && Number.isFinite(Number(value))
  && Number(value) >= min && Number(value) <= max;
const integer = (value, min, max) => inRange(value, min, max) && Number.isInteger(Number(value));
const provided = value => value !== '' && value != null;

export function validateCardio(exercise) {
  const { cardioPreset, minutes, speedMph, inclinePct, level, pace500mSec, distanceYards } = exercise;
  if (!Object.hasOwn(CARDIO_PRESETS, cardioPreset)) return 'Choose a Fitathlon cardio preset.';
  if (!inRange(minutes, Number.MIN_VALUE, 240)) return 'Enter a duration above 0 and up to 240 minutes.';
  if (provided(speedMph) && !inRange(speedMph, Number.MIN_VALUE, 15)) return 'Enter a speed above 0 and up to 15 mph.';
  if (cardioPreset === 'treadmill') {
    if (!provided(speedMph)) return 'Enter a treadmill speed.';
    if (!inRange(inclinePct, 0, 30)) return 'Enter an incline from 0 to 30%.';
  }
  if (cardioPreset === 'treadmill' && minutes > 30 && speedMph > 15 - 0.016 * (minutes - 30)) {
    return 'Enter a realistic treadmill speed for this duration.';
  }
  if (cardioPreset === 'cycling' && (!provided(speedMph) || provided(level)) && !integer(level, 1, 10)) return 'Enter Spin level 1–10 or a speed.';
  if (cardioPreset === 'rowing' && !inRange(pace500mSec, 65 + Math.min(45, 0.75 * (minutes - 1)), 1800)) {
    return 'Enter a realistic 500 m pace for this duration.';
  }
  if (cardioPreset === 'stairs' && !integer(level, 1, 20)) return 'Enter StairMaster level 1–20.';
  const swimMaxYardsPerMinute = 140 - Math.min(35, Math.max(0, minutes - 2) * 0.25);
  if (cardioPreset === 'swimming' && !inRange(distanceYards, Number.MIN_VALUE, minutes * swimMaxYardsPerMinute)) {
    return 'Enter a realistic swimming distance above zero for this duration.';
  }
  return '';
}

export function scoreCardio(exercise) {
  if (validateCardio(exercise)) return 0;
  const { cardioPreset, minutes, speedMph, inclinePct, level, pace500mSec, distanceYards } = exercise;
  const weights = {
    treadmill: () => (1 + 0.35 * Math.max(0, speedMph - 2)) * (1 + 0.04 * inclinePct),
    cycling: () => provided(speedMph) ? 1 + 0.18 * Math.max(0, speedMph - 6) : 0.85 + 0.145 * level,
    rowing: () => 1 + 2.6 * Math.max(0, 150 / pace500mSec - 1),
    stairs: () => 0.9 + 0.08 * level,
    swimming: () => 1 + 0.023 * Math.max(0, distanceYards / minutes - 30)
  };
  return minutes * weights[cardioPreset]();
}

export function validateFitathlonExercise(exercise, course, rules) {
  if (!exercise || typeof exercise !== 'object') return 'Enter an eligible exercise.';
  if (exercise.course && exercise.course !== course) return 'This exercise belongs to another course.';
  if (exercise.capped) return 'The original entry exceeded the Workout Lab limits.';
  if (course === 'stamina') return exercise.mode === 'cardio' ? validateCardio(exercise) : 'Choose a cardio preset.';
  if (exercise.mode !== 'weighted') return 'Only weighted strength lifts are allowed.';
  if (course === 'power') {
    const lift = powerLift(exercise);
    if (!fitathlonPowerLifts(rules).includes(lift)) return 'Choose one of this match’s Power preset lifts.';
    if (!integer(exercise.reps, 1, 8)) return 'Power sets require 1–8 reps.';
    const { cap, name } = POWER_LIFTS[lift];
    if (!inRange(exercise.weight, 1, cap)) return `${name} requires 1–${cap.toLocaleString('en-US')} lbs.`;
    if (!integer(exercise.sets, 1, 20)) return 'Enter 1–20 sets.';
    return '';
  }
  if (!String(exercise.name || '').trim()) return 'Enter a strength exercise name.';
  const equipment = strengthEquipment(exercise);
  if (rules.volumeEquipment === 'free' && !['free', 'dumbbell'].includes(equipment)) return 'This match requires free weights.';
  const maxWeight = equipment === 'dumbbell' ? 200 : 1200;
  if (!inRange(exercise.weight, 1, maxWeight)) return `Enter 1–${maxWeight.toLocaleString('en-US')} lbs${equipment === 'dumbbell' ? ' per hand' : ''}.`;
  if (!integer(exercise.reps, 1, 50)) return 'Volume sets require 1–50 reps.';
  if (!integer(exercise.sets, 1, 12)) return 'Enter 1–12 sets per exercise.';
  if (exercise.weight * exercise.reps > 15000) return 'Each set must be at most 15,000 lbs of volume.';
  return '';
}

export function validateFitathlonWorkout(exercises, rules, workingSetsToday = 0) {
  if (!Array.isArray(exercises) || !exercises.length) return { error: 'Enter at least one exercise.' };
  let sets = workingSetsToday;
  const setsByExercise = new Map();
  for (const [index, exercise] of exercises.entries()) {
    const course = exercise?.course || rules.events[0];
    const error = rules.events.includes(course) ? validateFitathlonExercise(exercise, course, rules) : 'Choose an active course.';
    if (error) return { index, error };
    if (course === 'volume') {
      const name = nameKey(exercise.name);
      const exerciseSets = (setsByExercise.get(name) || 0) + Number(exercise.sets);
      if (exerciseSets > 12) return { index, error: 'Enter at most 12 working sets for this exercise.' };
      setsByExercise.set(name, exerciseSets);
      sets += Number(exercise.sets);
      if (sets > 35) return { index, error: 'Volume allows at most 35 working sets per day.' };
    }
  }
  return null;
}

export const estimatedPowerKg = ({ weight, reps }) => weight * (reps === 1 ? 1 : 1 + reps / 30) * KG_PER_LB;
export const volumeKg = exercise => exercise.sets * exercise.reps * exercise.weight * KG_PER_LB
  * (strengthEquipment(exercise) === 'machine' ? 0.6 : 1);

// Carry validated course inputs through Workout Lab history and save merges.
export function fitathlonExerciseFields(raw) {
  const fields = {};
  if (['power', 'volume', 'stamina'].includes(raw.course)) fields.course = raw.course;
  if (Object.hasOwn(STRENGTH_EQUIPMENT, raw.equipment)) fields.equipment = raw.equipment;
  if (Object.hasOwn(CARDIO_PRESETS, raw.cardioPreset)) {
    fields.cardioPreset = raw.cardioPreset;
    for (const key of ['speedMph', 'inclinePct', 'level', 'pace500mSec', 'distanceYards']) {
      if (provided(raw[key]) && Number.isFinite(Number(raw[key]))) fields[key] = Number(raw[key]);
    }
  }
  return fields;
}
