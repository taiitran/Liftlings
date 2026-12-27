import rawDb from './exercises.json' with { type: 'json' };

export const PATTERNS = ['push', 'pull', 'hinge', 'squat', 'carry', 'core', 'mobility'];
export const EQUIPMENT = ['machine', 'cable', 'dumbbell', 'barbell', 'band', 'bodyweight', 'kettlebell'];

export const exercises = rawDb.exercises.map(describeExercise);
export const exerciseMap = new Map(exercises.map(ex => [ex.id, ex]));

export function findExerciseById(id) {
  return exerciseMap.get(id) || null;
}

export function findExerciseByName(name) {
  const norm = String(name || '').trim().toLowerCase();
  if (!norm) return null;
  return exercises.find(ex => ex.name.toLowerCase() === norm) || null;
}

export function searchExercises({ query = '', pattern = '', equipment = '', muscle = '' } = {}) {
  const q = String(query || '').trim().toLowerCase();
  const pat = String(pattern || '').trim().toLowerCase();
  const eq = String(equipment || '').trim().toLowerCase();
  const mus = String(muscle || '').trim().toLowerCase();
  return exercises.filter(ex => {
    if (pat && ex.pattern !== pat) return false;
    if (eq && ex.equipment !== eq) return false;
    if (mus && ex.primaryMuscle !== mus && !ex.secondaryMuscles.includes(mus)) return false;
    if (!q) return true;
    const hay = [
      ex.name,
      ex.primaryMuscle,
      ...ex.secondaryMuscles,
      ex.equipment,
      ex.pattern,
      ...ex.swapTags
    ].join(' ').toLowerCase();
    return q.split(/\s+/).every(tok => hay.includes(tok));
  });
}

export function getSmartSwaps(source, { query = '', limit = 16 } = {}) {
  const src = typeof source === 'string'
    ? (findExerciseById(source) || findExerciseByName(source))
    : (findExerciseById(source?.id) || findExerciseByName(source?.name) || source);
  const srcId = src?.id || '';
  const srcTags = new Set(src?.swapTags || []);
  const q = String(query || '').trim().toLowerCase();

  const candidates = exercises.filter(ex => {
    if (srcId && ex.id === srcId) return false;
    if (!q) return true;
    const hay = [
      ex.name,
      ex.primaryMuscle,
      ...ex.secondaryMuscles,
      ex.equipment,
      ex.pattern,
      ...ex.swapTags
    ].join(' ').toLowerCase();
    return q.split(/\s+/).every(tok => hay.includes(tok));
  });

  const scored = candidates.map(ex => {
    let score = 0;
    let sharedTags = 0;
    for (const tag of ex.swapTags) {
      if (srcTags.has(tag)) sharedTags++;
    }
    if (sharedTags > 0) score += 100 + sharedTags * 15;
    if (src?.primaryMuscle && ex.primaryMuscle === src.primaryMuscle) score += 35;
    if (src?.pattern && ex.pattern === src.pattern) score += 20;
    if (q && ex.name.toLowerCase().includes(q)) score += 12;
    return { exercise: ex, score, sharedTags };
  });

  scored.sort((a, b) => b.score - a.score || a.exercise.name.localeCompare(b.exercise.name));
  return scored.slice(0, limit).map(s => ({
    ...s.exercise,
    sharedTags: s.sharedTags,
    isTagMatch: s.sharedTags > 0
  }));
}

export function listMuscles() {
  return [...new Set(exercises.map(ex => ex.primaryMuscle))].sort();
}

export const BODY_PARTS = ['Arms', 'Back', 'Cardio', 'Chest', 'Core', 'Full Body', 'Legs', 'Olympic', 'Shoulders', 'Other'];
export const CATEGORIES = ['Barbell', 'Dumbbell', 'Cable', 'Machine / Other', 'Kettlebell / Band', 'Weighted Bodyweight', 'Assisted Bodyweight', 'Reps Only', 'Cardio', 'Duration'];

export function describeExercise(ex) {
  const m = ex.primaryMuscle;
  const bodyPart = ex.bodyPart || ({ biceps: 'Arms', triceps: 'Arms', forearms: 'Arms', back: 'Back', 'upper-back': 'Back', chest: 'Chest', core: 'Core', shoulders: 'Shoulders', 'rear-delts': 'Shoulders', quads: 'Legs', hamstrings: 'Legs', glutes: 'Legs', calves: 'Legs', hips: 'Legs', cardio: 'Cardio', 'full body': 'Full Body', olympic: 'Olympic' }[m] || 'Other');
  let category = ex.category || ({ barbell: 'Barbell', dumbbell: 'Dumbbell', cable: 'Cable', machine: 'Machine / Other', kettlebell: 'Kettlebell / Band', band: 'Kettlebell / Band', bodyweight: 'Reps Only' }[ex.equipment] || 'Machine / Other');
  if (!ex.category && bodyPart === 'Cardio') category = 'Cardio';
  if (!ex.category && /assisted/i.test(ex.name)) category = 'Assisted Bodyweight';
  if (!ex.category && /weighted pull/i.test(ex.name)) category = 'Weighted Bodyweight';
  if (!ex.category && /plank/i.test(ex.name)) category = 'Duration';
  return { ...ex, bodyPart, category };
}

export function pickerExercises(custom = [], { query = '', bodyPart = '', category = '', sort = 'A–Z' } = {}) {
  const q = query.trim().toLowerCase();
  return [...exercises, ...custom].map(describeExercise).filter(ex => (!bodyPart || ex.bodyPart === bodyPart) && (!category || ex.category === category) && (!q || `${ex.name} ${ex.bodyPart} ${ex.category}`.toLowerCase().includes(q))).sort((a, b) => (sort === 'Body Part' ? a.bodyPart.localeCompare(b.bodyPart) : sort === 'Category' ? a.category.localeCompare(b.category) : 0) || a.name.localeCompare(b.name));
}
