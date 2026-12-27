export const REGION_THEMES = {
  verdant: { label: 'Verdant', accent: '#2f8a57', chip: '#dff6c9', ink: '#16452c' },
  cinder: { label: 'Cinder', accent: '#c4522a', chip: '#ffe2cc', ink: '#6b2410' },
  gale: { label: 'Gale', accent: '#2570b0', chip: '#d8efff', ink: '#103b66' },
  timber: { label: 'Timber', accent: '#805c38', chip: '#f3e5cf', ink: '#47301b' },
  starlit: { label: 'Starlit', accent: '#5a4d9a', chip: '#e9e4ff', ink: '#292154' }
};

export const DEFAULT_BADGE_ICONS = ['dew', 'leaf', 'flame', 'stone', 'wind', 'star'];

export function slugify(text, fallback = 'custom') {
  const s = String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return s || fallback;
}

export function generateBadgesForWeeks(weeks, regionName = 'Custom Region') {
  const shortName = String(regionName || 'Custom').trim().split(/\s+/).slice(0, 2).join(' ');
  const titles = ['First Trail', 'Steady Pace', 'Lantern Camp', 'Clear Peak', 'Quiet Strength', 'Summit Star'];
  return weeks.map((w, i) => ({
    week: w.week || i + 1,
    id: `${slugify(shortName, 'badge')}-w${i + 1}`,
    name: `${titles[i % titles.length]} Badge`,
    island: `${shortName} Stage ${i + 1}`,
    master: `Guide ${['Lin', 'Rowan', 'Sol', 'Bould', 'Fern', 'Mira'][i % 6]}`
  }));
}

export function normalizeCartridge(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const weeks = Array.isArray(raw.weeks) ? raw.weeks : [];
  if (!weeks.length) return null;
  const firstSessionIds = (weeks[0]?.sessions || []).filter(s => !s.optional).map(s => s.id);
  const weeklyGoal = Array.isArray(raw.weeklyGoal) && raw.weeklyGoal.length
    ? raw.weeklyGoal.slice()
    : (firstSessionIds.length ? firstSessionIds : ['A']);
  const shortWorkouts = Array.isArray(raw.shortVersion?.workouts) && raw.shortVersion.workouts.length
    ? raw.shortVersion.workouts.slice()
    : weeklyGoal.slice();
  const regionName = raw.regionName || (raw.id === 'back-to-bodybuilding-v1' ? 'The Verdant Archipelago' : raw.title || 'Custom Region');
  const badges = Array.isArray(raw.badges) && raw.badges.length >= weeks.length
    ? raw.badges
    : generateBadgesForWeeks(weeks, regionName);
  return {
    schemaVersion: 1,
    id: String(raw.id || slugify(regionName, 'custom-region')),
    title: String(raw.title || regionName),
    regionName: String(regionName),
    kind: raw.kind === 'frontier' ? 'frontier' : 'region',
    theme: REGION_THEMES[raw.theme] ? raw.theme : 'verdant',
    splitType: String(raw.splitType || 'Custom'),
    splitSchedule: String(raw.splitSchedule || ''),
    tagline: String(raw.tagline || `${weeklyGoal.length} core sessions · ${weeks.length} weeks`),
    weightUnit: raw.weightUnit === 'kg' ? 'kg' : 'lb',
    defaultStart: /^\d{4}-\d{2}-\d{2}$/.test(raw.defaultStart || '') ? raw.defaultStart : '2026-12-28',
    weeklyGoal,
    shortVersion: {
      workouts: shortWorkouts,
      exerciseCount: Math.max(1, Math.min(6, Number(raw.shortVersion?.exerciseCount) || 3)),
      setsPerExercise: Math.max(1, Math.min(3, Number(raw.shortVersion?.setsPerExercise) || 1))
    },
    badges,
    weeks: weeks.map((w, idx) => ({
      week: idx + 1,
      tab: w.tab || `W${idx + 1}`,
      year: w.year || '',
      focus: String(w.focus || 'Move with calm control'),
      effort: String(w.effort || 'Leave 2–4 clean reps in reserve. Skip any lift that hurts.'),
      warmup: String(w.warmup || 'Warm up for 5–10 minutes and do light practice sets.'),
      reflection: String(w.reflection || 'What felt fun this week?'),
      notes: Array.isArray(w.notes) ? w.notes : [],
      after: w.after || undefined,
      sessions: (Array.isArray(w.sessions) ? w.sessions : []).map(s => ({
        id: String(s.id || 'A').toUpperCase().slice(0, 2),
        name: String(s.name || 'Workout'),
        optional: !!s.optional,
        date: s.date || undefined,
        exercises: (Array.isArray(s.exercises) ? s.exercises : []).map(e => ({
          id: String(e.id || slugify(e.name, 'custom-lift')),
          name: String(e.name || 'Custom lift').trim().slice(0, 65),
          sets: Math.max(1, Math.min(8, Math.round(Number(e.sets) || 1))),
          repRange: [
            Math.max(1, Math.min(120, Math.round(Number(e.repRange?.[0]) || 8))),
            Math.max(1, Math.min(120, Math.round(Number(e.repRange?.[1]) || Number(e.repRange?.[0]) || 12)))
          ],
          swapOrNote: String(e.swapOrNote || '')
        }))
      }))
    }))
  };
}

export function validateCartridge(raw) {
  const errors = [];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, errors: ['File must contain a JSON object.'], cartridge: null };
  }
  if (!raw.id || typeof raw.id !== 'string' || !raw.id.trim()) {
    errors.push('Missing cartridge id.');
  }
  const title = raw.regionName || raw.title;
  if (!title || typeof title !== 'string' || !title.trim()) {
    errors.push('Missing regionName or title.');
  }
  if (raw.kind != null && raw.kind !== 'region' && raw.kind !== 'frontier') {
    errors.push('Invalid kind (expected "region" or "frontier").');
  }
  if (raw.weightUnit != null && raw.weightUnit !== 'lb' && raw.weightUnit !== 'kg') {
    errors.push('Invalid weightUnit (expected "lb" or "kg").');
  }
  if (!Array.isArray(raw.weeks) || raw.weeks.length < 1 || raw.weeks.length > 12) {
    errors.push('weeks must contain between 1 and 12 weeks.');
  } else {
    raw.weeks.forEach((w, wi) => {
      if (!w || typeof w !== 'object' || !Array.isArray(w.sessions) || !w.sessions.length) {
        errors.push(`Week ${wi + 1} needs at least one session.`);
        return;
      }
      const seen = new Set();
      w.sessions.forEach((s, si) => {
        const sid = String(s?.id || '').trim();
        if (!sid || !/^[A-Za-z0-9]{1,2}$/.test(sid)) {
          errors.push(`Week ${wi + 1} session ${si + 1} has invalid id.`);
        } else if (seen.has(sid.toUpperCase())) {
          errors.push(`Week ${wi + 1} has duplicate session id "${sid}".`);
        } else {
          seen.add(sid.toUpperCase());
        }
        if (!Array.isArray(s?.exercises) || !s.exercises.length) {
          errors.push(`Week ${wi + 1} session ${sid || si + 1} needs at least one exercise.`);
        } else {
          s.exercises.forEach((ex, ei) => {
            if (!ex?.name || typeof ex.name !== 'string' || !ex.name.trim()) {
              errors.push(`Week ${wi + 1} ${sid} exercise ${ei + 1} is missing a name.`);
            }
            const sets = Number(ex?.sets);
            if (!Number.isInteger(sets) || sets < 1 || sets > 8) {
              errors.push(`Week ${wi + 1} ${sid} "${ex?.name || ei + 1}" sets must be 1–8.`);
            }
            const r0 = Number(ex?.repRange?.[0]), r1 = Number(ex?.repRange?.[1]);
            if (!Number.isInteger(r0) || !Number.isInteger(r1) || r0 < 1 || r1 < r0 || r1 > 120) {
              errors.push(`Week ${wi + 1} ${sid} "${ex?.name || ei + 1}" repRange is invalid.`);
            }
          });
        }
      });
    });
  }
  if (errors.length) return { ok: false, errors, cartridge: null };
  return { ok: true, errors: [], cartridge: normalizeCartridge(raw) };
}
