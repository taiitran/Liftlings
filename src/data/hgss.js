import manifest from './hgssManifest.json' with { type: 'json' };

export const HGSS_MANIFEST = manifest;
export const HGSS_CELL = manifest.cell; // 32px native DS frame
export const HGSS_RENDER_SIZE = 64; // Crisp 2x integer scale for world & portraits
export const HGSS_DIRECTIONS = manifest.directions; // ['down', 'up', 'left', 'right']
export const HGSS_FRAMES = manifest.frames; // ['idle', 'step1', 'step2']

export const HGSS_PRESETS = manifest.presets;
export const HGSS_PRESET_MAP = Object.fromEntries(HGSS_PRESETS.map(preset => [preset.id, preset]));

export const HGSS_TRAINER_PRESETS = {
  boy: HGSS_PRESETS.filter(p => p.role === 'trainer' && p.gender === 'boy'),
  girl: HGSS_PRESETS.filter(p => p.role === 'trainer' && p.gender === 'girl')
};

export const HGSS_LOOKS_BY_GENDER = {
  boy: Object.fromEntries(HGSS_TRAINER_PRESETS.boy.map(p => [p.id, p.label])),
  girl: Object.fromEntries(HGSS_TRAINER_PRESETS.girl.map(p => [p.id, p.label]))
};

export const HGSS_UNLOCK_BY_PRESET = Object.fromEntries(
  HGSS_PRESETS.filter(p => p.unlock).map(p => [p.id, p.unlock])
);

export const HGSS_RIVAL_PRESETS = {
  boy: {
    lean: 'rival-boy-lean',
    broad: 'rival-boy-broad',
    balanced: 'rival-boy-balanced'
  },
  girl: {
    lean: 'rival-girl-lean',
    broad: 'rival-girl-broad',
    balanced: 'rival-girl-balanced'
  }
};

export const HGSS_NPC_PRESETS = {
  professor: 'professor',
  master: 'master',
  captain: 'captain'
};

// Paired boy <-> girl looks so toggling gender switches to the matching HGSS counterpart immediately.
const PAIRED_LOOKS = {
  ethan: 'lyra',
  'ethan-jersey': 'lyra-jersey',
  'ethan-rocket': 'lyra-rocket',
  'ace-m': 'ace-f',
  'ranger-m': 'lass',
  'camper-m': 'beauty',
  'koga-style': 'janine-style',
  'blue-style': 'misty-style',
  'red-style': 'jasmine-style'
};
const BOY_COUNTERPARTS = Object.fromEntries(Object.entries(PAIRED_LOOKS).map(([boy, girl]) => [girl, boy]));

export function isTrainerPreset(id) {
  return typeof id === 'string' && HGSS_PRESET_MAP[id]?.role === 'trainer';
}

export function lookFor(gender, id, fallback = gender === 'girl' ? 'lyra' : 'ethan') {
  const safeGender = gender === 'girl' ? 'girl' : 'boy';
  const pool = HGSS_LOOKS_BY_GENDER[safeGender];
  if (typeof id === 'string' && Object.hasOwn(pool, id)) return id;
  const pairs = safeGender === 'girl' ? PAIRED_LOOKS : BOY_COUNTERPARTS;
  if (typeof id === 'string' && Object.hasOwn(pairs, id)) return pairs[id];
  if (typeof fallback === 'string' && Object.hasOwn(pool, fallback)) return fallback;
  return safeGender === 'girl' ? 'lyra' : 'ethan';
}

export function unlockedLooksFor(gender, locks) {
  const safeGender = gender === 'girl' ? 'girl' : 'boy';
  const opts = {};
  for (const preset of HGSS_TRAINER_PRESETS[safeGender]) {
    if (!preset.unlock || (locks ? !locks[preset.unlock] : false)) {
      opts[preset.id] = preset.unlock ? `${preset.label} ★` : preset.label;
    }
  }
  return opts;
}

export function rivalPresetId(gender = 'boy', style = 'broad') {
  const safeGender = gender === 'girl' ? 'girl' : 'boy';
  const table = HGSS_RIVAL_PRESETS[safeGender];
  return Object.hasOwn(table, style) ? table[style] : table.broad;
}

export function legacyPresetFor(style, gender = 'boy') {
  if (gender === 'girl') {
    if (style === 'band') return 'lyra-jersey';
    if (style === 'tuft') return 'lass';
    return 'lyra';
  }
  if (style === 'band') return 'ethan-jersey';
  if (style === 'tuft') return 'camper-m';
  return 'ethan';
}

export function getHgssPreset(id) {
  return (typeof id === 'string' && Object.hasOwn(HGSS_PRESET_MAP, id))
    ? HGSS_PRESET_MAP[id]
    : HGSS_PRESET_MAP.ethan;
}

export function getHgssPortrait(id) {
  const preset = getHgssPreset(id);
  return preset?.portrait || null;
}
