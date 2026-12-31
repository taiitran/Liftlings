import { TRAINER_ACCENTS } from './campaign.js';

export const GENDERS = { boy: 'Boy', girl: 'Girl' };
export const EYES = {
  hazel: '#ab6433', amber: '#df9418', jade: '#228b65', aqua: '#139eaf',
  blue: '#347ad1', violet: '#9150c9', rose: '#d04c70', slate: '#627387'
};
export const PANTS = {
  dusk: '#493956', denim: '#365682', pine: '#336350', clay: '#92543f',
  sand: '#bc925b', violet: '#674891', wine: '#873654', coal: '#373747'
};
export const BUILDS = { lean: 'Sprinter', broad: 'Powerhouse', balanced: 'Dojo Monk' };
export const SKIN = {
  porcelain: '#ffe1c8', peach: '#ffc292', honey: '#eaa067', bronze: '#c17a50',
  umber: '#99583c', mahogany: '#77412f', espresso: '#502e29'
};
export const HAIR = {
  boy: { part: 'Side Part', spikes: 'Short Spikes', fade: 'Buzz Cut', fringe: 'Swept Fringe', topknot: 'Topknot' },
  girl: { bob: 'Bob', straight: 'Long Flowing', pony: 'High Ponytail', bun: 'Messy Bun', pixie: 'Short Pixie' }
};

const legacyHair = {
  boy: { pony: 'topknot', bob: 'fringe', braids: 'part', waves: 'fringe', straight: 'fringe',
    twintails: 'topknot', halfup: 'topknot', tuft: 'spikes', bun: 'topknot', curls: 'spikes', pixie: 'part' },
  girl: { spikes: 'pixie', part: 'pixie', fade: 'pixie', fringe: 'bob', topknot: 'bun',
    braids: 'straight', waves: 'straight', twintails: 'pony', halfup: 'pony', tuft: 'bob', curls: 'bob' }
};
export function hairFor(gender, id) {
  const pool = HAIR[gender];
  if (Object.hasOwn(pool, id)) return id;
  return Object.hasOwn(legacyHair[gender], id) ? legacyHair[gender][id] : Object.keys(pool)[0];
}

export const OUTFITS = {
  boy: { jacket: 'Guild Jacket', track: 'Track Suit', armor: 'Iron Armor', gi: 'Dojo Gi', cloak: 'Explorer Cloak' },
  girl: { jacket: 'Guild Cardigan', track: 'Athletic Set', armor: 'Valkyrie Armor', gi: 'Dojo Tunic', cloak: 'Ranger Cloak' }
};

export const ARCHETYPE_BY_BUILD = { lean: 'sprinter', broad: 'lifter', balanced: 'monk' };
export const HAIR_COLORS = {
  chestnut: '#90472e', midnight: '#343154', copper: '#c7542e', gold: '#edb348',
  ash: '#aca5b5', violet: '#8860cb', lagoon: '#209f9b', berry: '#db528a', raven: '#322635'
};
export const ACCENTS = {
  ...Object.fromEntries(Object.entries(TRAINER_ACCENTS).map(([id, item]) => [id, item.color])),
  sun: '#d68a19', rose: '#d04473', mint: '#1fa899', sky: '#359adb', slate: '#505878', iris: '#6452cf'
};
export const SLOTS = { hat: 'Head', eyewear: 'Face', outfit: 'Outfit', back: 'Back', partner: 'Partner' };
export const GEAR = {
  cap: { slot: 'hat', label: 'Trail Cap' },
  band: { slot: 'hat', label: 'Field Band' },
  beanie: { slot: 'hat', label: 'Beanie', visits: 2 },
  crown: { slot: 'hat', label: 'Crown', chapters: 6 },
  helm: { slot: 'hat', label: 'Knight Helm', badges: 1 },
  ears: { slot: 'hat', label: 'Cat Ears', cost: 2 },
  blush: { slot: 'eyewear', label: 'Rosy Blush' },
  shades: { slot: 'eyewear', label: 'Shades' },
  freckles: { slot: 'eyewear', label: 'Freckles' },
  glasses: { slot: 'eyewear', label: 'Wire Glasses' },
  visor: { slot: 'eyewear', label: 'Visor', cost: 1 },
  jacket: { slot: 'outfit', label: 'Guild Jacket' },
  track: { slot: 'outfit', label: 'Track Suit' },
  armor: { slot: 'outfit', label: 'Iron Armor', badges: 2 },
  gi: { slot: 'outfit', label: 'Dojo Gi', chapters: 1 },
  cloak: { slot: 'outfit', label: 'Explorer Cloak', stamps: 4 },
  scarf: { slot: 'back', label: 'Gym Scarf' },
  pack: { slot: 'back', label: 'Backpack' },
  charm: { slot: 'back', label: 'Charm', visits: 3 },
  cape: { slot: 'back', label: 'Cape', chapters: 5 },
  aura: { slot: 'back', label: 'Aura', cost: 3 },
  bandana: { slot: 'partner', label: 'Red Bandana' },
  goggles: { slot: 'partner', label: 'Aviator Goggles', visits: 5 },
  tiny: { slot: 'partner', label: 'Tiny Crown', badges: 1 },
  ribbon: { slot: 'partner', label: 'Silk Ribbon', cost: 1 },
  cuffs: { slot: 'partner', label: 'Iron Wristbands', chapters: 2 },
  star: { slot: 'partner', label: 'Star Scarf', stamps: 3 },
  'plaza-track': { slot: 'outfit', label: 'Midnight Track Suit', fitathlon: true, sprite: 'track', color: 'slate' },
  'plaza-cap': { slot: 'hat', label: 'Cyan Circuit Cap', fitathlon: true, sprite: 'cap', color: 'sky' },
  'plaza-jacket': { slot: 'outfit', label: 'Champion Jacket', fitathlon: true, sprite: 'jacket', color: 'sun' },
  'plaza-scarf': { slot: 'back', label: 'Podium Scarf', fitathlon: true, sprite: 'scarf', color: 'sky' },
  'plaza-cloak': { slot: 'outfit', label: 'Stadium Cloak', fitathlon: true, sprite: 'cloak', color: 'iris' },
  'plaza-band': { slot: 'hat', label: 'Victory Headband', fitathlon: true, sprite: 'band', color: 'sun' },
  'plaza-cape': { slot: 'back', label: 'Gold Medal Cape', fitathlon: true, sprite: 'cape', color: 'sun' }
};

const legacyEyewear = { bandage: 'blush', round: 'glasses' };
const pick = (options, id, fallback) => typeof id === 'string' && Object.hasOwn(options, id) ? id : fallback;
export const gearFor = (slot, id, fallback = 'none') => {
  const mapped = slot === 'eyewear' && typeof id === 'string' && Object.hasOwn(legacyEyewear, id)
    ? legacyEyewear[id] : id;
  return mapped === 'none' && slot !== 'outfit' ? mapped : GEAR[pick(GEAR, mapped)]?.slot === slot ? mapped : fallback;
};

// These names are read only for v1 saves and older Presence clients.
const oldStyles = { 'trail-cap': 'cap', 'field-band': 'band', 'wind-tuft': 'tuft', cap: 'cap', band: 'band', tuft: 'tuft' };
export function legacyStyle(value) {
  return pick(oldStyles, value) ? oldStyles[value] : null;
}

export function legacyLook(value) {
  const style = legacyStyle(value);
  if (!style) return { hairStyle: 'spikes', hat: 'none', back: 'none' };
  return { hat: style === 'tuft' ? 'none' : style, hairStyle: 'spikes',
    back: style === 'tuft' ? 'scarf' : 'pack' };
}

export function rivalPreset(type) {
  if (type === 'monk') return { bodyType: 'balanced', hairStyle: 'fade', hairColor: 'raven', accentColor: 'sun' };
  if (type === 'sprinter') return { bodyType: 'lean', hairStyle: 'spikes', hairColor: 'midnight', accentColor: 'ember' };
  return { bodyType: 'broad', hairStyle: 'part', hairColor: 'copper', accentColor: 'ember' };
}

// Public appearance is an allowlist. Never pass user-provided CSS, image URLs,
// timestamps or private unlock state into Presence or the drawing code.
export function appearance(raw, { style, accent = 'fern', archetype } = {}) {
  const base = archetype ? rivalPreset(archetype) : legacyLook(raw?.style ?? style);
  const gender = pick(GENDERS, raw?.gender ?? raw?.presentation ?? raw?.bodyType, 'boy');
  const accentColor = pick(ACCENTS, raw?.accentColor, base.accentColor || pick(ACCENTS, accent, 'fern'));
  const result = {
    gender,
    bodyType: archetype ? pick(BUILDS, raw?.bodyType, base.bodyType) : gender,
    eyeColor: pick(EYES, raw?.eyeColor, 'hazel'),
    pantsColor: pick(PANTS, raw?.pantsColor, 'dusk'),
    skinTone: pick(SKIN, raw?.skinTone, archetype === 'lifter' ? 'honey' : 'peach'),
    hairStyle: hairFor(gender, raw?.hairStyle ?? base.hairStyle),
    hairColor: pick(HAIR_COLORS, raw?.hairColor, base.hairColor || 'chestnut'),
    shirtColor: pick(ACCENTS, raw?.shirtColor, accentColor),
    accentColor
  };
  if (!archetype) {
    const gear = raw?.equipped || raw;
    result.equipped = {
      hat: gearFor('hat', gear?.hat, base.hat),
      eyewear: gearFor('eyewear', gear?.eyewear),
      outfit: gearFor('outfit', gear?.outfit, 'jacket'),
      back: gearFor('back', gear?.back, base.back)
    };
  }
  return result;
}

// Preserve the Phase 6D.1 flat wire fields while keeping a single set of
// equipped slots in local saves. Always sanitize before creating a public row.
export function publicAppearance(raw, legacy) {
  const look = appearance(raw, legacy);
  return { ...look, presentation: look.gender, ...look.equipped };
}
