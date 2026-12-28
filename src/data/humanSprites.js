import { ACCENTS, EYES, HAIR_COLORS, PANTS, SKIN } from './wardrobe.js';

export const CELL = 32;
export const HUMAN_SHEET = './sprites/human/layers.png';
export const LAYER_COLUMNS = 8;
export const WALK_FRAMES = ['idle', 'stepL', 'stepR'];
export const NPC_DIRECTIONS = ['down', 'up', 'left', 'right'];
export const NPC_FILES = {
  professor: './sprites/human/professor_tansy.png',
  master: './sprites/human/dojo_master.png',
  captain: './sprites/human/captain.png'
};

// Indexed PNG keys are deliberately disjoint, even between shades that will
// eventually render as the same color. The index is stable from build to draw.
export const TOKEN_GROUPS = {
  skinTone: 'Ssd', eyeColor: 'Ee', hairColor: 'Hhm',
  shirtColor: 'Ttu', pantsColor: 'Ppq', accentColor: 'Aav'
};
export const TOKENS = '.KW' + Object.values(TOKEN_GROUPS).join('') + 'Ll';
const fixed = { K: '#261119', W: '#fffaf0', L: '#8a5946', l: '#523340' };
export const TOKEN_KEYS = Array.from(TOKENS, (token, index) =>
  token === 'K' || token === 'W' ? fixed[token] : '#ff00' + index.toString(16).padStart(2, '0'));

export const rgb = hex => [1, 3, 5].map(offset => parseInt(hex.slice(offset, offset + 2), 16));
function mix(from, to, weight) {
  const end = rgb(to);
  return '#' + rgb(from).map((v, i) => Math.round(v + (end[i] - v) * weight).toString(16).padStart(2, '0')).join('');
}

export function materialPalette(a) {
  const skin = SKIN[a.skinTone], eye = EYES[a.eyeColor], hair = HAIR_COLORS[a.hairColor];
  const shirt = ACCENTS[a.shirtColor], pants = PANTS[a.pantsColor], accent = ACCENTS[a.accentColor];
  const light = (color, weight = 0.34) => mix(color, '#fff3ce', weight);
  const dark = (color, weight = 0.35) => mix(color, fixed.K, weight);
  const colors = {
    ...fixed,
    S: light(skin, 0.21), s: skin, d: mix(skin, '#803c49', 0.28),
    E: dark(eye, 0.35), e: light(eye, 0.22),
    H: mix(hair, '#dfc4ed', 0.4), h: hair, m: dark(hair, 0.5),
    T: light(shirt), t: shirt, u: dark(shirt),
    P: light(pants, 0.24), p: pants, q: dark(pants),
    A: light(accent), a: accent, v: dark(accent)
  };
  return Array.from(TOKENS, token => token === '.' ? [0, 0, 0, 0] : [...rgb(colors[token]), 255]);
}

export function dollLayers({ gender, hairStyle, equipped = {} }, role, dir, step) {
  const view = dir === 'right' ? 'left' : dir;
  const phase = WALK_FRAMES[step] || WALK_FRAMES[0];
  const { hat = role === 'sprinter' ? 'band' : 'none', eyewear, back, outfit } = equipped;
  const uniform = role === 'professor' || role === 'captain' ? role : gender + '-' + (role || outfit);
  const faceGear = eyewear && eyewear !== 'none' && dir !== 'up' && (eyewear !== 'bandage' || dir !== 'right');
  const layer = id => 'gear/' + id + '/' + view;
  const wearsCape = back === 'cape';
  const arm = ['sprinter', 'lifter'].includes(role) ? 'bare' : 'sleeve';

  return [
    back === 'aura' && layer(back),
    wearsCape && view !== 'up' && layer(back),
    'legs/' + view + '/' + phase,
    'top/' + uniform + '/' + view,
    view === 'left' && step > 0 && outfit !== 'cloak' && role !== 'professor' && 'arm/' + arm + '/' + phase,
    wearsCape && view === 'up' && layer(back),
    (back === 'scarf' || back === 'pack') && layer(back),
    'head/' + hairStyle + '/' + view,
    faceGear && layer(eyewear),
    hat !== 'none' && layer(hat),
    back === 'charm' && layer(back)
  ].filter(Boolean);
}

export function compositeDoll(lookup, look, role, dir, step = 0) {
  const pixels = new Uint8Array(CELL * CELL);
  for (const id of dollLayers(look, role, dir, step)) {
    const layer = lookup(id);
    if (!layer) continue;
    for (let i = 0; i < pixels.length; i++) {
      const token = layer[i];
      if (token > 0 && token < TOKENS.length) pixels[i] = token;
    }
  }
  if (dir === 'right') {
    for (let y = 0; y < pixels.length; y += CELL) pixels.subarray(y, y + CELL).reverse();
  }
  return pixels;
}
