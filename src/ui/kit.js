import { appearance, gearFor } from '../data/wardrobe.js';
import { CHARACTERS, trainerSprite } from '../data/sprites.js';
import { getSpecies, getSpeciesSilhouetteSrc, getSpeciesSpriteSrc, getStarterSpeciesId } from '../data/creatures.js';
import { CELL } from '../data/humanSprites.js';

function doll(sprite, look) {
  return '<canvas class="creator-avatar" width="' + CELL + '" height="' + CELL + '" aria-hidden="true" data-sprite="' + sprite.id
    + '" data-look="' + esc(JSON.stringify(look)) + '"></canvas>';
}

export function renderTrainerAvatar(trainer) {
  const look = appearance(trainer.appearance, trainer);
  return doll(trainerSprite(trainer.style || 'cap', trainer.accent || 'fern'), look);
}

export function npcAvatar(role, rival) {
  if (role !== 'rival') {
    const sprite = CHARACTERS[role] || CHARACTERS.master;
    return doll(sprite, null);
  }
  const archetype = typeof rival === 'string' ? rival : rival?.archetype;
  return doll(CHARACTERS[archetype] || CHARACTERS.sprinter, appearance(rival?.appearance, { archetype: archetype || 'sprinter' }));
}

export function partnerImage(inst, label = '', cls = '', directional = false) {
  const item = gearFor('partner', inst?.accessory);
  const src = esc(getSpeciesSpriteSrc(inst?.speciesId));
  if (!directional && item === 'none') return '<img class="' + cls + '" src="' + src + '" alt="' + esc(label) + '" draggable="false">';
  return '<canvas width="96" height="96" role="img" aria-label="' + esc(label) + '" class="pet-art ' + cls
    + '" data-pet-art="' + esc(inst.speciesId) + '" data-item="' + item + '"></canvas>';
}

/**
 * Spoiler-free Dex/evolution preview helper using pre-baked `_silhouette.png`
 * assets (ZERO CSS brightness(0) hack, ZERO runtime getImageData()).
 */
export function maskSpeciesInfo(speciesId, discoveredSet) {
  const sp = getSpecies(speciesId);
  const discovered = discoveredSet instanceof Set
    ? discoveredSet.has(speciesId)
    : Array.isArray(discoveredSet)
      ? discoveredSet.includes(speciesId)
      : false;
  if (discovered) {
    return {
      discovered: true,
      name: sp.name,
      typeLabel: sp.types.join(' / '),
      sprite: getSpeciesSpriteSrc(speciesId),
      alt: sp.name
    };
  }
  return {
    discovered: false,
    name: '???',
    typeLabel: '???',
    sprite: getSpeciesSilhouetteSrc(speciesId),
    alt: 'Undiscovered Liftling'
  };
}

export function speciesPreviewImage(speciesId, discoveredSet, cls = '') {
  const info = maskSpeciesInfo(speciesId, discoveredSet);
  return '<img class="' + cls + (info.discovered ? '' : ' silhouette-img') + '" src="' + esc(info.sprite)
    + '" alt="' + esc(info.alt) + '" draggable="false">';
}

export const esc = x => String(x ?? '')
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&#39;');

export const button = (a, t, c = 'btn') =>
  '<button type="button" class="' + c + '" data-act="' + esc(a) + '">' + t + '</button>';

export const svg = (p, w = 24, color = 'currentColor', v = '0 0 24 24') =>
  '<svg aria-hidden="true" width="' + w + '" height="' + w + '" viewBox="' + v + '" fill="' + color + '" shape-rendering="crispEdges">' + p + '</svg>';

export const ico = (p, w, c) => svg('<path d="' + p + '"/>', w, c);

export const paths = {
  sound: 'M2 9h5V7h2V5h2V3h3v18h-3v-2H9v-2H7v-2H2zM16 8h2v8h-2zM19 5h2v3h2v8h-2v3h-2v-4h2V9h-2z',
  mute: 'M1 9h5V7h2V5h2V3h3v18h-3v-2H8v-2H6v-2H1zM15 8h2v2h2V8h2v2h-2v4h2v2h-2v-2h-2v2h-2v-2h2v-4h-2z',
  help: 'M5 4h2V2h10v2h2v7h-2v2h-3v3h-4v-5h2V9h3V6H9v2H5zM10 18h4v4h-4z',
  back: 'M11 3h3v3h-3v3H8v2h13v3H8v2h3v3h3v3h-3v-3H8v-3H5v-2H2v-3h3V9h3V6h3z',
  cross: 'M4 2h3v3h3v3h4V5h3V2h3v5h-3v3h-3v4h3v3h3v5h-3v-3h-3v-3h-4v3H7v3H4v-5h3v-3h3v-4H7V7H4z',
  heart: 'M2 5h3V3h5v2h4V3h5v2h3v9h-3v3h-3v2h-2v2h-4v-2H8v-2H5v-3H2z',
  paw: 'M1 8h4v5H1zm5-6h5v7H6zm7 0h5v7h-5zm6 6h4v5h-4zM9 11h6v2h3v3h2v5h-3v1h-3v-1h-4v1H7v-1H4v-5h2v-3h3z',
  book: 'M1 3h9v2h4V3h9v16h-9v2h-4v-2H1zm3 3v10h6V7H8V6zm16 0h-4v1h-2v9h6z',
  map: 'M2 4h6v2h8V4h6v16h-6v-2H8v2H2zm2 2v12h3V6zm5 2v8h6V8zm8-2v12h3V6z',
  compass: 'M8 2h8v2h4v4h2v8h-2v4h-4v2H8v-2H4v-4H2V8h2V4h4zm1 4v2H6v8h2v2h8v-2h2V8h-2V6zm4 2h2v5h-2v2H9v-2h2v-2h2z',
  plus: 'M10 3h4v7h7v4h-7v7h-4v-7H3v-4h7z',
  weight: 'M1 10h2V6h3v12H3v-4H1zm6-7h3v7h4V3h3v18h-3v-7h-4v7H7zm11 3h3v4h2v4h-2v4h-3z',
  menu: 'M3 4h18v3H3zm0 6h18v3H3zm0 6h18v3H3z',
  settings: 'M10 2h4v3h3V3h3v4h-2v3h4v4h-4v3h2v4h-3v-3h-3v4h-4v-4H7v3H4v-4h2v-3H2v-4h4V7H4V3h3v2h3zm-1 7v6h6V9z',
  fullscreen: 'M2 2h8v3H5v5H2zm12 0h8v8h-3V5h-5zM2 14h3v5h5v3H2zm17 0h3v8h-8v-3h5z'
};

export const icon = (t, w = 22, c) => ico(paths[t], w, c);
export const tool = (a, title, ic) =>
  '<button type="button" class="square" title="' + esc(title) + '" aria-label="' + esc(title) + '" data-act="' + esc(a) + '">' + icon(ic) + '</button>';

export const kin = [
  [['Mossby', 'Mossbell', 'Grovecrest'], 'Leaf', 'Steady and sweet. Packs a clover for good luck on leg day.', '#2b7547', '#d9f0b2'],
  [['Cinder', 'Flintuff', 'Solram'], 'Fire', 'A little fireball who cheers for every rep you finish.', '#a63a19', '#ffd9b6'],
  [['Ripplet', 'Tideroll', 'Oceara'], 'Water', 'Playful and curious. Makes a splash after every set.', '#12559c', '#cdf0ff']
];

export const em = [
  '<path fill="#154634" d="M1 18v-7h2V8h3V6h4V4h6V2h6v11h-2v4h-3v2H7v-2H5v4H1Z"/><path fill="#73d84e" d="M4 15V9h4V7h5V5h7v6h-2v4h-3v2H8v-2Z"/><path fill="#216238" d="M3 18v-3h4v-3h4v-2h4V8h2v3h-4v2H9v3H6v2Z"/>',
  '<path fill="#612732" d="M9 1h4v3h3v4h4v3h2v8h-3v3H5v-3H2V9h3v2h2V7h2Z"/><path fill="#ff5d2e" d="M11 4h2v3h2v5h2v-2h2v3h1v5h-3v2H7v-2H4v-5h2v2h3v-4h2Z"/><path fill="#ffda48" d="M12 12h2v3h2v5H9v-4h3Z"/>',
  '<path fill="#193871" d="M10 1h4v4h2v3h2v3h2v3h1v5h-3v3H6v-3H3v-5h1v-3h2V8h2V5h2Z"/><path fill="#38b8ff" d="M11 5h2v3h2v3h2v3h2v4h-3v2H8v-2H5v-4h2v-3h2V8h2Z"/><path fill="#dffbff" d="M7 14h2v-2h2v3H9v2H7Z"/>'
];

export const elem = i => '<span class="type">' + svg(em[i], '1.12em') + '</span>';
export const beast = (i, f = 0) => '<img alt="' + esc(kin[i][0][f]) + '" src="' + getSpeciesSpriteSrc(getStarterSpeciesId(i, f)) + '" draggable="false">';
export const marker = '<svg class="marker" width="42" height="37" viewBox="0 0 14 12" shape-rendering="crispEdges" aria-hidden="true"><path fill="#172738" d="M0 0H14V5H12V7H10V9H8V11H6V9H4V7H2V5H0Z"/><path fill="#ffcf32" d="M1 1H13V4H11V6H9V8H8V9H6V8H5V6H3V4H1Z"/><path fill="#fff19c" d="M1 1H13V2H1Z"/></svg>';

export function nameAt(i, s) {
  return kin[i][0][s];
}

export function playChime(acRef, enabled, seq = [620]) {
  if (!enabled) return acRef;
  try {
    const ac = acRef || new AudioContext();
    if (ac.state === 'suspended') ac.resume();
    seq.forEach((freq, i) => {
      const o = ac.createOscillator();
      const g = ac.createGain();
      const t = ac.currentTime + 0.1 * i;
      o.type = 'sine';
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.07, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      o.connect(g);
      g.connect(ac.destination);
      o.start(t);
      o.stop(t + 0.125);
    });
    return ac;
  } catch {
    return acRef;
  }
}
