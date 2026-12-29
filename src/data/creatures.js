import { LIFTLINGS, STARTER_LINES } from './sprites.js';
// Original Region 1 Creature Roster, Typing, Movesets, Items, Manuals, Decor & Stickers
// Aligned with docs/CREATURES.md (100% original IP, zero workout XP from battles).

export const TYPES = ['Leaf', 'Fire', 'Water', 'Stone', 'Gale', 'Glow'];

export const TYPE_META = {
  Leaf:  { label: 'Leaf',  bg: '#d9f0b2', border: '#2b7547', ink: '#174226', chip: '#64c24a' },
  Fire:  { label: 'Fire',  bg: '#ffd9b6', border: '#a63a19', ink: '#5e1e0b', chip: '#f06332' },
  Water: { label: 'Water', bg: '#cdf0ff', border: '#12559c', ink: '#0a335e', chip: '#33a3ed' },
  Stone: { label: 'Stone', bg: '#e8e0cf', border: '#6e624d', ink: '#3b3326', chip: '#9c8b6e' },
  Gale:  { label: 'Gale',  bg: '#daf4f0', border: '#247378', ink: '#114145', chip: '#4dbcb5' },
  Glow:  { label: 'Glow',  bg: '#f2e8ff', border: '#7546b3', ink: '#3b1e63', chip: '#b07cf0' }
};

// Matchup chart from docs/CREATURES.md.
// Note: In docs/CREATURES.md line 18, Glow's "Resisted By" column lists "Stone, Gale, Glow"
// while its "Super Effective" column lists "Water, Gale". Keeping Gale as 2x preserves the
// stated 2 offensive strengths & 2 weaknesses per type; Glow resists Stone & Glow.
export const TYPE_CHART = {
  Leaf:  { strong: ['Water', 'Stone'], weak: ['Fire', 'Gale', 'Leaf'] },
  Fire:  { strong: ['Leaf', 'Gale'],   weak: ['Water', 'Stone', 'Fire'] },
  Water: { strong: ['Fire', 'Stone'],  weak: ['Leaf', 'Glow', 'Water'] },
  Stone: { strong: ['Fire', 'Glow'],   weak: ['Leaf', 'Water', 'Stone'] },
  Gale:  { strong: ['Leaf', 'Glow'],   weak: ['Fire', 'Stone', 'Gale'] },
  Glow:  { strong: ['Water', 'Gale'],  weak: ['Stone', 'Glow'] }
};

export const STAB_MULTIPLIER = 1.25;

export function getTypeMultiplier(attackType, defenderTypes) {
  const row = TYPE_CHART[attackType];
  if (!row) return 1;
  const types = Array.isArray(defenderTypes) ? defenderTypes : [defenderTypes];
  let mult = 1;
  for (const t of types) {
    if (!t) continue;
    if (row.strong.includes(t)) mult *= 2;
    else if (row.weak.includes(t)) mult *= 0.5;
  }
  return mult;
}

export function getEffectivenessLabel(mult) {
  if (mult >= 2) return 'Super Effective';
  if (mult > 1) return 'Effective';
  if (mult <= 0.5) return 'Resisted';
  return 'Neutral';
}

export function getDefenseMatchups(defenderTypes) {
  const types = Array.isArray(defenderTypes) ? defenderTypes : [defenderTypes];
  const weakTo = [];
  const resists = [];
  for (const atk of TYPES) {
    const m = getTypeMultiplier(atk, types);
    if (m >= 2) weakTo.push({ type: atk, mult: m });
    else if (m <= 0.5) resists.push({ type: atk, mult: m });
  }
  return { weakTo, resists };
}

export const STATUS_META = {
  scorched: { id: 'scorched', label: 'Scorched', color: '#e85b2c', bg: '#ffe3d6', desc: 'Loses 8% Max HP each turn; Physical damage -20%.' },
  soaked:   { id: 'soaked',   label: 'Soaked',   color: '#1e78c8', bg: '#d4f0ff', desc: 'SPD -25%; next Leaf or Glow hit deals +20% damage.' },
  tangled:  { id: 'tangled',  label: 'Tangled',  color: '#2b7547', bg: '#d8f5d6', desc: 'Drains 8% Max HP to foe each turn (3 turns or switch).' },
  dazed:    { id: 'dazed',    label: 'Dazed',    color: '#8c52bd', bg: '#efe2ff', desc: '25% chance to stumble and skip action (2–3 turns).' },
  rallied:  { id: 'rallied',  label: 'Rallied',  color: '#c78c18', bg: '#fff3bd', desc: 'Next damaging move deals +30% damage, then clears.' }
};

export const ABILITIES = {
  'chlorophyll-pulse': {
    id: 'chlorophyll-pulse',
    name: 'Chlorophyll Pulse',
    desc: 'Leaf moves deal +20% damage when HP is at or below 50%.'
  },
  'hearth-spark': {
    id: 'hearth-spark',
    name: 'Hearth Spark',
    desc: 'Fire moves deal +20% damage at low HP and grants immunity to Scorched.'
  },
  'tide-bounce': {
    id: 'tide-bounce',
    name: 'Tide Bounce',
    desc: 'Resists the SPD drop from Soaked and gets +15% Water damage when Soaked.'
  },
  'dew-veil': {
    id: 'dew-veil',
    name: 'Dew Veil',
    desc: 'Immune to Scorched; recovers 6% Max HP at turn end when Soaked.'
  },
  'briar-guard': {
    id: 'briar-guard',
    name: 'Briar Guard',
    desc: 'Physical attackers take 10% Max HP recoil when landing a hit.'
  },
  'sun-bask': {
    id: 'sun-bask',
    name: 'Sun Bask',
    desc: 'Boosts SP.ATK by 20% while HP is above 50%.'
  },
  'pebble-shell': {
    id: 'pebble-shell',
    name: 'Pebble Shell',
    desc: 'Blocks critical hits and reduces incoming Physical damage by 10%.'
  },
  'tailwind-glide': {
    id: 'tailwind-glide',
    name: 'Tailwind Glide',
    desc: 'Boosts effective SPD by 15% and prevents Tangled.'
  },
  'lantern-glow': {
    id: 'lantern-glow',
    name: 'Lantern Glow',
    desc: 'Immune to Dazed and heals 8% Max HP when using a Status move.'
  }
};

export const MOVES = {
  // Leaf Moves
  'clover-tap': {
    id: 'clover-tap', name: 'Clover Tap', type: 'Leaf', category: 'Physical',
    power: 40, accuracy: 100, pp: 25, priority: 0,
    desc: 'A brisk, lucky tap with a fresh clover leaf.'
  },
  'canopy-tuck': {
    id: 'canopy-tuck', name: 'Canopy Tuck', type: 'Leaf', category: 'Status',
    power: 0, accuracy: 100, pp: 15, priority: 0,
    statChange: { stat: 'def', stages: 1, target: 'self', chance: 1 },
    healPct: 0.12,
    desc: 'Tucks beneath broad leaves to raise DEF (+1) and recover a bit of HP.'
  },
  'vine-whip': {
    id: 'vine-whip', name: 'Vine Whip', type: 'Leaf', category: 'Physical',
    power: 55, accuracy: 100, pp: 20, priority: 0,
    statusEffect: { id: 'tangled', chance: 0.25, target: 'foe' },
    desc: 'Lashes out with a supple vine; may tangle the foe.'
  },
  'sprout-cheer': {
    id: 'sprout-cheer', name: 'Sprout Cheer', type: 'Leaf', category: 'Status',
    power: 0, accuracy: 100, pp: 15, priority: 0,
    statusEffect: { id: 'rallied', chance: 1, target: 'self' },
    statChange: { stat: 'atk', stages: 1, target: 'self', chance: 1 },
    desc: 'Rallies the user (+30% next hit) and raises ATK (+1).'
  },
  'bramble-bind': {
    id: 'bramble-bind', name: 'Bramble Bind', type: 'Leaf', category: 'Special',
    power: 45, accuracy: 95, pp: 15, priority: 0,
    statusEffect: { id: 'tangled', chance: 0.65, target: 'foe' },
    desc: 'Wraps the foe in thorny stems, often leaving them Tangled.'
  },
  'grove-bloom': {
    id: 'grove-bloom', name: 'Grove Bloom', type: 'Leaf', category: 'Special',
    power: 80, accuracy: 95, pp: 10, priority: 0,
    critBonus: 0.1,
    desc: 'Bursts open a fragrant canopy wave. High critical chance.'
  },
  'moss-mend': {
    id: 'moss-mend', name: 'Moss Mend', type: 'Leaf', category: 'Status',
    power: 0, accuracy: 100, pp: 10, priority: 0,
    healPct: 0.35,
    desc: 'Rests in soft moss to restore 35% Max HP.'
  },

  // Fire Moves
  'ember-hop': {
    id: 'ember-hop', name: 'Ember Hop', type: 'Fire', category: 'Special',
    power: 42, accuracy: 100, pp: 25, priority: 0,
    statusEffect: { id: 'scorched', chance: 0.15, target: 'foe' },
    desc: 'Bounces sparks across the foe. May Scorch.'
  },
  'warm-huddle': {
    id: 'warm-huddle', name: 'Warm Huddle', type: 'Fire', category: 'Status',
    power: 0, accuracy: 100, pp: 15, priority: 0,
    statChange: { stat: 'spa', stages: 1, target: 'self', chance: 1 },
    statusEffect: { id: 'rallied', chance: 1, target: 'self' },
    desc: 'Cozy warmup that raises SP.ATK (+1) and Rallies the user.'
  },
  'cinder-kick': {
    id: 'cinder-kick', name: 'Cinder Kick', type: 'Fire', category: 'Physical',
    power: 58, accuracy: 95, pp: 18, priority: 0,
    statusEffect: { id: 'scorched', chance: 0.25, target: 'foe' },
    desc: 'A glowing heel strike with a chance to Scorch.'
  },
  'hearth-flare': {
    id: 'hearth-flare', name: 'Hearth Flare', type: 'Fire', category: 'Special',
    power: 82, accuracy: 95, pp: 10, priority: 0,
    statusEffect: { id: 'scorched', chance: 0.3, target: 'foe' },
    desc: 'A bright burst of lantern warmth that often Scorches.'
  },
  'spark-dash': {
    id: 'spark-dash', name: 'Spark Dash', type: 'Fire', category: 'Physical',
    power: 40, accuracy: 100, pp: 20, priority: 1,
    desc: 'Priority +1 sprint trailing harmless little sparks.'
  },
  'sun-bask-flare': {
    id: 'sun-bask-flare', name: 'Sunbeam Roast', type: 'Fire', category: 'Special',
    power: 68, accuracy: 100, pp: 12, priority: 0,
    desc: 'Focused noonlight beam that hits cleanly every time.'
  },

  // Water Moves
  'splash-pop': {
    id: 'splash-pop', name: 'Splash Pop', type: 'Water', category: 'Special',
    power: 42, accuracy: 100, pp: 25, priority: 0,
    statusEffect: { id: 'soaked', chance: 0.2, target: 'foe' },
    desc: 'Flicks fizzy droplets at the foe. May leave them Soaked.'
  },
  'ripple-guard': {
    id: 'ripple-guard', name: 'Ripple Guard', type: 'Water', category: 'Status',
    power: 0, accuracy: 100, pp: 15, priority: 0,
    statChange: { stat: 'spdDef', stages: 1, target: 'self', chance: 1 },
    healPct: 0.12,
    desc: 'Swirling pool coat that raises SP.DEF (+1) and heals slightly.'
  },
  'tide-bump': {
    id: 'tide-bump', name: 'Tide Bump', type: 'Water', category: 'Physical',
    power: 56, accuracy: 100, pp: 20, priority: 0,
    desc: 'A playful wave-assisted tackle.'
  },
  'dew-rinse': {
    id: 'dew-rinse', name: 'Dew Rinse', type: 'Water', category: 'Status',
    power: 0, accuracy: 100, pp: 12, priority: 0,
    cureStatus: true,
    healPct: 0.2,
    desc: 'Clears negative status and restores 20% Max HP.'
  },
  'surf-roll': {
    id: 'surf-roll', name: 'Surf Roll', type: 'Water', category: 'Special',
    power: 80, accuracy: 95, pp: 10, priority: 0,
    statusEffect: { id: 'soaked', chance: 0.3, target: 'foe' },
    desc: 'Sends a rolling crest across the arena; may Soak.'
  },
  'mist-pulse': {
    id: 'mist-pulse', name: 'Mist Pulse', type: 'Water', category: 'Special',
    power: 52, accuracy: 100, pp: 15, priority: 0,
    statusEffect: { id: 'soaked', chance: 0.6, target: 'foe' },
    desc: 'Cool harbor mist that frequently leaves the foe Soaked.'
  },

  // Stone Moves
  'pebble-shot': {
    id: 'pebble-shot', name: 'Pebble Shot', type: 'Stone', category: 'Physical',
    power: 46, accuracy: 95, pp: 20, priority: 0,
    desc: 'Skips a smooth river stone straight at the target.'
  },
  'cairn-brace': {
    id: 'cairn-brace', name: 'Cairn Brace', type: 'Stone', category: 'Status',
    power: 0, accuracy: 100, pp: 15, priority: 0,
    statChange: { stat: 'def', stages: 2, target: 'self', chance: 1 },
    desc: 'Plants both feet like a mossy cairn to raise DEF (+2).'
  },
  'cobble-slam': {
    id: 'cobble-slam', name: 'Cobble Slam', type: 'Stone', category: 'Physical',
    power: 68, accuracy: 92, pp: 12, priority: 0,
    statusEffect: { id: 'dazed', chance: 0.2, target: 'foe' },
    desc: 'A sturdy shoulder roll that may leave the foe Dazed.'
  },
  'granite-toss': {
    id: 'granite-toss', name: 'Granite Toss', type: 'Stone', category: 'Special',
    power: 76, accuracy: 92, pp: 10, priority: 0,
    critBonus: 0.08,
    desc: 'Hurls orbiting orchard stones with solid crit chance.'
  },

  // Gale Moves
  'breeze-nip': {
    id: 'breeze-nip', name: 'Breeze Nip', type: 'Gale', category: 'Special',
    power: 42, accuracy: 100, pp: 25, priority: 0,
    desc: 'A brisk gust that slips cleanly past guard stances.'
  },
  'tailwind': {
    id: 'tailwind', name: 'Tailwind', type: 'Gale', category: 'Status',
    power: 0, accuracy: 100, pp: 15, priority: 0,
    statChange: { stat: 'spe', stages: 2, target: 'self', chance: 1 },
    desc: 'Summons a lively breeze that raises SPD (+2).'
  },
  'gust-swoop': {
    id: 'gust-swoop', name: 'Gust Swoop', type: 'Gale', category: 'Physical',
    power: 56, accuracy: 100, pp: 18, priority: 0,
    statusEffect: { id: 'dazed', chance: 0.2, target: 'foe' },
    desc: 'Dives smoothly on the wind; may Daze the foe.'
  },
  'cloud-draft': {
    id: 'cloud-draft', name: 'Cloud Draft', type: 'Gale', category: 'Special',
    power: 78, accuracy: 95, pp: 10, priority: 0,
    desc: 'Carves a spiraling gust across the clearing.'
  },
  'quick-flutter': {
    id: 'quick-flutter', name: 'Quick Flutter', type: 'Gale', category: 'Physical',
    power: 40, accuracy: 100, pp: 20, priority: 1,
    desc: 'Priority +1 wing tap that moves first in the turn.'
  },

  // Glow Moves
  'sparkle-wink': {
    id: 'sparkle-wink', name: 'Sparkle Wink', type: 'Glow', category: 'Special',
    power: 44, accuracy: 100, pp: 22, priority: 0,
    statusEffect: { id: 'dazed', chance: 0.2, target: 'foe' },
    desc: 'Flashes a friendly starlight beam that may Daze.'
  },
  'lantern-hum': {
    id: 'lantern-hum', name: 'Lantern Hum', type: 'Glow', category: 'Status',
    power: 0, accuracy: 100, pp: 15, priority: 0,
    statusEffect: { id: 'rallied', chance: 1, target: 'self' },
    statChange: { stat: 'spdDef', stages: 1, target: 'self', chance: 1 },
    desc: 'Calming shimmer that grants Rallied and raises SP.DEF (+1).'
  },
  'star-beam': {
    id: 'star-beam', name: 'Star Beam', type: 'Glow', category: 'Special',
    power: 72, accuracy: 100, pp: 12, priority: 0,
    critBonus: 0.1,
    desc: 'Focused pier-lantern radiance with elevated crit chance.'
  },
  'dawn-pulse': {
    id: 'dawn-pulse', name: 'Dawn Pulse', type: 'Glow', category: 'Physical',
    power: 60, accuracy: 100, pp: 15, priority: 0,
    statChange: { stat: 'spa', stages: 1, target: 'self', chance: 0.3 },
    desc: 'Warm golden bump that may lift SP.ATK (+1).'
  }
};

export const MANUALS = [
  {
    id: 'manual-pebble-shot',
    moveId: 'pebble-shot',
    name: 'Manual: Pebble Shot',
    cost: 2,
    types: ['Leaf', 'Fire', 'Water', 'Stone', 'Gale', 'Glow'],
    desc: 'Teaches Pebble Shot (Stone Physical) to any Liftling.'
  },
  {
    id: 'manual-tailwind',
    moveId: 'tailwind',
    name: 'Manual: Tailwind',
    cost: 2,
    types: ['Leaf', 'Fire', 'Water', 'Stone', 'Gale', 'Glow'],
    desc: 'Teaches Tailwind (+2 SPD) to any Liftling.'
  },
  {
    id: 'manual-mist-pulse',
    moveId: 'mist-pulse',
    name: 'Manual: Mist Pulse',
    cost: 3,
    types: ['Water', 'Leaf', 'Gale', 'Glow'],
    desc: 'Teaches Mist Pulse (Water Special, high Soak chance).'
  },
  {
    id: 'manual-bramble-bind',
    moveId: 'bramble-bind',
    name: 'Manual: Bramble Bind',
    cost: 3,
    types: ['Leaf', 'Stone', 'Water'],
    desc: 'Teaches Bramble Bind (Leaf Special, high Tangled chance).'
  },
  {
    id: 'manual-spark-dash',
    moveId: 'spark-dash',
    name: 'Manual: Spark Dash',
    cost: 3,
    types: ['Fire', 'Gale', 'Stone', 'Glow'],
    desc: 'Teaches Spark Dash (Fire Physical, Priority +1).'
  },
  {
    id: 'manual-star-beam',
    moveId: 'star-beam',
    name: 'Manual: Star Beam',
    cost: 4,
    types: ['Glow', 'Water', 'Gale', 'Fire', 'Leaf'],
    desc: 'Teaches Star Beam (Glow Special, elevated crit).'
  }
];

export const SHOP_ITEMS = [
  { id: 'cloverDew', name: 'Clover Dew', cost: 1, desc: 'Restores 35% Max HP in battle.' },
  { id: 'warmTea', name: 'Warm Tea', cost: 1, desc: 'Cures Scorched, Soaked, Tangled, or Dazed.' },
  { id: 'groveTreat', name: 'Grove Treat', cost: 1, desc: 'Befriends wild Liftlings (higher odds when weakened!).' }
];

export const ITEM_META = Object.fromEntries(SHOP_ITEMS.map(x => [x.id, x]));

export const CAMP_DECOR = [
  {
    id: 'lantern-post',
    name: 'Lantern Post',
    cost: 2,
    tile: { x: 5, y: 4 },
    desc: 'Warm harbor lamp beside the stone path.'
  },
  {
    id: 'clover-bench',
    name: 'Clover Bench',
    cost: 2,
    tile: { x: 10, y: 3 },
    desc: 'Rest-day wooden bench overlooking the meadow.'
  },
  {
    id: 'stepping-stones',
    name: 'Pond Stepping Stones',
    cost: 3,
    tile: { x: 5, y: 6 },
    desc: 'Mossy flat stones leading toward the shore.'
  },
  {
    id: 'dumbbell-rack',
    name: 'Wooden Dumbbell Rack',
    cost: 3,
    tile: { x: 1, y: 3 },
    desc: 'Hand-carved training rack outside the Hall.'
  },
  {
    id: 'starlit-banner',
    name: 'Starlit Banner',
    cost: 4,
    tile: { x: 9, y: 2 },
    desc: 'Festival pennant celebrating steady journeys.'
  },
  {
    id: 'cozy-tent',
    name: 'Cozy Camp Tent',
    cost: 4,
    tile: { x: 13, y: 3 },
    desc: 'Canvas rest-day tent near the campfire.'
  }
];

export const STICKERS = [
  { id: 'first-befriend', name: 'New Friend', icon: 'paw', desc: 'Befriended a wild Liftling with a Grove Treat.' },
  { id: 'first-dojo', name: 'Dojo Challenger', icon: 'badge', desc: 'Won a tactical Dojo Master battle.' },
  { id: 'rival-spar', name: 'Friendly Rival', icon: 'spark', desc: 'Completed a spar with Rival Koa.' },
  { id: 'arena-champ', name: 'Arena Regular', icon: 'trophy', desc: 'Won 3 rest-day Battle Arena matches.' },
  { id: 'camp-stylist', name: 'Cozy Camp', icon: 'lantern', desc: 'Placed your first Camp Decoration at Grove Camp.' },
  { id: 'move-tinkerer', name: 'Bench Tactician', icon: 'book', desc: 'Customized a Liftling’s moveset at the Move Bench.' },
  { id: 'party-full', name: 'Full Squad', icon: 'heart', desc: 'Assembled a 4-Liftling Party.' },
  { id: 'manual-pro', name: 'Scholar', icon: 'star', desc: 'Taught a Training Manual move.' },
  { id: 'raid-first-strike', name: 'Titan Striker', icon: 'spark', desc: 'Landed your first weekly Co-op Raid Strike.' },
  { id: 'raid-co-op-regular', name: 'Guild Regular', icon: 'trophy', desc: 'Contributed 3 Raid Strikes against Roaming Titans.' },
  { id: 'plaza-friend', name: 'Plaza Friend', icon: 'heart', desc: 'Sent a Cheer or emote to a fellow Trainer in Grove Plaza.' },
  { id: 'colosseum-champ', name: 'Colosseum Victor', icon: 'trophy', desc: 'Cleared all 5 rounds of the Versus Colosseum Gauntlet.' },
  { id: 'versus-challenger', name: 'Plaza Duelist', icon: 'spark', desc: 'Won an Async Plaza Versus squad challenge.' }
];

// Starter lines (3 stages: Lv.1, Lv.5, Lv.11) + 6 Region 1 wild families (2 stages: Lv.1, Lv.5)
export const SPECIES = {
  // === Leaf Starter Line (petIdx 0) ===
  mossby: {
    id: 'mossby', name: 'Mossby', types: ['Leaf'], isStarter: true, petIdx: 0, stage: 0,
    abilityId: 'chlorophyll-pulse', evolvesTo: 'mossbell', evolveLevel: 5,
    baseStats: { hp: 52, atk: 48, def: 50, spa: 48, spdDef: 52, spe: 46 },
    sprite: LIFTLINGS.mossby.portrait.src,
    learnset: [
      { level: 1, moveId: 'clover-tap' },
      { level: 1, moveId: 'canopy-tuck' },
      { level: 2, moveId: 'vine-whip' },
      { level: 3, moveId: 'sprout-cheer' },
      { level: 6, moveId: 'bramble-bind' },
      { level: 8, moveId: 'moss-mend' },
      { level: 11, moveId: 'grove-bloom' }
    ]
  },
  mossbell: {
    id: 'mossbell', name: 'Mossbell', types: ['Leaf'], isStarter: true, petIdx: 0, stage: 1,
    abilityId: 'chlorophyll-pulse', evolvesTo: 'grovecrest', evolveLevel: 11,
    baseStats: { hp: 64, atk: 58, def: 62, spa: 60, spdDef: 64, spe: 54 },
    sprite: LIFTLINGS.mossbell.portrait.src,
    learnset: [
      { level: 1, moveId: 'clover-tap' },
      { level: 1, moveId: 'canopy-tuck' },
      { level: 2, moveId: 'vine-whip' },
      { level: 3, moveId: 'sprout-cheer' },
      { level: 6, moveId: 'bramble-bind' },
      { level: 8, moveId: 'moss-mend' },
      { level: 11, moveId: 'grove-bloom' }
    ]
  },
  grovecrest: {
    id: 'grovecrest', name: 'Grovecrest', types: ['Leaf'], isStarter: true, petIdx: 0, stage: 2,
    abilityId: 'chlorophyll-pulse', evolvesTo: null, evolveLevel: null,
    baseStats: { hp: 78, atk: 70, def: 74, spa: 74, spdDef: 76, spe: 64 },
    sprite: LIFTLINGS.grovecrest.portrait.src,
    learnset: [
      { level: 1, moveId: 'clover-tap' },
      { level: 1, moveId: 'canopy-tuck' },
      { level: 2, moveId: 'vine-whip' },
      { level: 3, moveId: 'sprout-cheer' },
      { level: 6, moveId: 'bramble-bind' },
      { level: 8, moveId: 'moss-mend' },
      { level: 11, moveId: 'grove-bloom' }
    ]
  },

  // === Fire Starter Line (petIdx 1) ===
  cinder: {
    id: 'cinder', name: 'Cinder', types: ['Fire'], isStarter: true, petIdx: 1, stage: 0,
    abilityId: 'hearth-spark', evolvesTo: 'flintuff', evolveLevel: 5,
    baseStats: { hp: 48, atk: 54, def: 44, spa: 56, spdDef: 44, spe: 54 },
    sprite: LIFTLINGS.cinder.portrait.src,
    learnset: [
      { level: 1, moveId: 'ember-hop' },
      { level: 1, moveId: 'warm-huddle' },
      { level: 2, moveId: 'spark-dash' },
      { level: 3, moveId: 'cinder-kick' },
      { level: 6, moveId: 'sun-bask-flare' },
      { level: 9, moveId: 'tailwind' },
      { level: 11, moveId: 'hearth-flare' }
    ]
  },
  flintuff: {
    id: 'flintuff', name: 'Flintuff', types: ['Fire'], isStarter: true, petIdx: 1, stage: 1,
    abilityId: 'hearth-spark', evolvesTo: 'solram', evolveLevel: 11,
    baseStats: { hp: 60, atk: 66, def: 56, spa: 68, spdDef: 55, spe: 64 },
    sprite: LIFTLINGS.flintuff.portrait.src,
    learnset: [
      { level: 1, moveId: 'ember-hop' },
      { level: 1, moveId: 'warm-huddle' },
      { level: 2, moveId: 'spark-dash' },
      { level: 3, moveId: 'cinder-kick' },
      { level: 6, moveId: 'sun-bask-flare' },
      { level: 9, moveId: 'tailwind' },
      { level: 11, moveId: 'hearth-flare' }
    ]
  },
  solram: {
    id: 'solram', name: 'Solram', types: ['Fire'], isStarter: true, petIdx: 1, stage: 2,
    abilityId: 'hearth-spark', evolvesTo: null, evolveLevel: null,
    baseStats: { hp: 72, atk: 78, def: 66, spa: 82, spdDef: 66, spe: 76 },
    sprite: LIFTLINGS.solram.portrait.src,
    learnset: [
      { level: 1, moveId: 'ember-hop' },
      { level: 1, moveId: 'warm-huddle' },
      { level: 2, moveId: 'spark-dash' },
      { level: 3, moveId: 'cinder-kick' },
      { level: 6, moveId: 'sun-bask-flare' },
      { level: 9, moveId: 'tailwind' },
      { level: 11, moveId: 'hearth-flare' }
    ]
  },

  // === Water Starter Line (petIdx 2) ===
  ripplet: {
    id: 'ripplet', name: 'Ripplet', types: ['Water'], isStarter: true, petIdx: 2, stage: 0,
    abilityId: 'tide-bounce', evolvesTo: 'tideroll', evolveLevel: 5,
    baseStats: { hp: 50, atk: 46, def: 48, spa: 54, spdDef: 52, spe: 50 },
    sprite: LIFTLINGS.ripplet.portrait.src,
    learnset: [
      { level: 1, moveId: 'splash-pop' },
      { level: 1, moveId: 'ripple-guard' },
      { level: 2, moveId: 'tide-bump' },
      { level: 3, moveId: 'mist-pulse' },
      { level: 6, moveId: 'dew-rinse' },
      { level: 9, moveId: 'quick-flutter' },
      { level: 11, moveId: 'surf-roll' }
    ]
  },
  tideroll: {
    id: 'tideroll', name: 'Tideroll', types: ['Water'], isStarter: true, petIdx: 2, stage: 1,
    abilityId: 'tide-bounce', evolvesTo: 'oceara', evolveLevel: 11,
    baseStats: { hp: 62, atk: 56, def: 60, spa: 66, spdDef: 64, spe: 60 },
    sprite: LIFTLINGS.tideroll.portrait.src,
    learnset: [
      { level: 1, moveId: 'splash-pop' },
      { level: 1, moveId: 'ripple-guard' },
      { level: 2, moveId: 'tide-bump' },
      { level: 3, moveId: 'mist-pulse' },
      { level: 6, moveId: 'dew-rinse' },
      { level: 9, moveId: 'quick-flutter' },
      { level: 11, moveId: 'surf-roll' }
    ]
  },
  oceara: {
    id: 'oceara', name: 'Oceara', types: ['Water'], isStarter: true, petIdx: 2, stage: 2,
    abilityId: 'tide-bounce', evolvesTo: null, evolveLevel: null,
    baseStats: { hp: 76, atk: 66, def: 72, spa: 80, spdDef: 78, spe: 70 },
    sprite: LIFTLINGS.oceara.portrait.src,
    learnset: [
      { level: 1, moveId: 'splash-pop' },
      { level: 1, moveId: 'ripple-guard' },
      { level: 2, moveId: 'tide-bump' },
      { level: 3, moveId: 'mist-pulse' },
      { level: 6, moveId: 'dew-rinse' },
      { level: 9, moveId: 'quick-flutter' },
      { level: 11, moveId: 'surf-roll' }
    ]
  },

  // === Wild Family 1: Daisy Lake (Water) ===
  dewkit: {
    id: 'dewkit', name: 'Dewkit', types: ['Water'], isStarter: false, stage: 0,
    abilityId: 'dew-veil', evolvesTo: 'dewmellow', evolveLevel: 5, habitatWeek: 0,
    baseStats: { hp: 48, atk: 40, def: 46, spa: 50, spdDef: 52, spe: 48 },
    sprite: LIFTLINGS.dewkit.portrait.src,
    learnset: [
      { level: 1, moveId: 'splash-pop' },
      { level: 1, moveId: 'ripple-guard' },
      { level: 3, moveId: 'mist-pulse' },
      { level: 5, moveId: 'dew-rinse' },
      { level: 8, moveId: 'surf-roll' }
    ]
  },
  dewmellow: {
    id: 'dewmellow', name: 'Dewmellow', types: ['Water'], isStarter: false, stage: 1,
    abilityId: 'dew-veil', evolvesTo: null, evolveLevel: null, habitatWeek: 0,
    baseStats: { hp: 66, atk: 54, def: 62, spa: 66, spdDef: 72, spe: 60 },
    sprite: LIFTLINGS.dewmellow.portrait.src,
    learnset: [
      { level: 1, moveId: 'splash-pop' },
      { level: 1, moveId: 'ripple-guard' },
      { level: 3, moveId: 'mist-pulse' },
      { level: 5, moveId: 'dew-rinse' },
      { level: 8, moveId: 'surf-roll' }
    ]
  },

  // === Wild Family 2: Bramble Pass (Leaf) ===
  thornip: {
    id: 'thornip', name: 'Thornip', types: ['Leaf'], isStarter: false, stage: 0,
    abilityId: 'briar-guard', evolvesTo: 'bramblet', evolveLevel: 5, habitatWeek: 1,
    baseStats: { hp: 50, atk: 52, def: 54, spa: 38, spdDef: 44, spe: 42 },
    sprite: LIFTLINGS.thornip.portrait.src,
    learnset: [
      { level: 1, moveId: 'clover-tap' },
      { level: 1, moveId: 'canopy-tuck' },
      { level: 3, moveId: 'vine-whip' },
      { level: 5, moveId: 'bramble-bind' },
      { level: 8, moveId: 'grove-bloom' }
    ]
  },
  bramblet: {
    id: 'bramblet', name: 'Bramblet', types: ['Leaf'], isStarter: false, stage: 1,
    abilityId: 'briar-guard', evolvesTo: null, evolveLevel: null, habitatWeek: 1,
    baseStats: { hp: 68, atk: 68, def: 72, spa: 52, spdDef: 60, spe: 52 },
    sprite: LIFTLINGS.bramblet.portrait.src,
    learnset: [
      { level: 1, moveId: 'clover-tap' },
      { level: 1, moveId: 'canopy-tuck' },
      { level: 3, moveId: 'vine-whip' },
      { level: 5, moveId: 'bramble-bind' },
      { level: 8, moveId: 'grove-bloom' }
    ]
  },

  // === Wild Family 3: Sunpool (Fire) ===
  baskit: {
    id: 'baskit', name: 'Baskit', types: ['Fire'], isStarter: false, stage: 0,
    abilityId: 'sun-bask', evolvesTo: 'sunscutt', evolveLevel: 5, habitatWeek: 2,
    baseStats: { hp: 44, atk: 46, def: 40, spa: 56, spdDef: 44, spe: 54 },
    sprite: LIFTLINGS.baskit.portrait.src,
    learnset: [
      { level: 1, moveId: 'ember-hop' },
      { level: 1, moveId: 'warm-huddle' },
      { level: 3, moveId: 'spark-dash' },
      { level: 5, moveId: 'sun-bask-flare' },
      { level: 9, moveId: 'hearth-flare' }
    ]
  },
  sunscutt: {
    id: 'sunscutt', name: 'Sunscutt', types: ['Fire'], isStarter: false, stage: 1,
    abilityId: 'sun-bask', evolvesTo: null, evolveLevel: null, habitatWeek: 2,
    baseStats: { hp: 60, atk: 62, def: 54, spa: 76, spdDef: 58, spe: 68 },
    sprite: LIFTLINGS.sunscutt.portrait.src,
    learnset: [
      { level: 1, moveId: 'ember-hop' },
      { level: 1, moveId: 'warm-huddle' },
      { level: 3, moveId: 'spark-dash' },
      { level: 5, moveId: 'sun-bask-flare' },
      { level: 9, moveId: 'hearth-flare' }
    ]
  },

  // === Wild Family 4: Stonefruit Hill (Stone) ===
  plumbit: {
    id: 'plumbit', name: 'Plumbit', types: ['Stone'], isStarter: false, stage: 0,
    abilityId: 'pebble-shell', evolvesTo: 'pebblord', evolveLevel: 5, habitatWeek: 3,
    baseStats: { hp: 54, atk: 54, def: 60, spa: 36, spdDef: 48, spe: 32 },
    sprite: LIFTLINGS.plumbit.portrait.src,
    learnset: [
      { level: 1, moveId: 'pebble-shot' },
      { level: 1, moveId: 'cairn-brace' },
      { level: 3, moveId: 'cobble-slam' },
      { level: 6, moveId: 'granite-toss' },
      { level: 8, moveId: 'sprout-cheer' }
    ]
  },
  pebblord: {
    id: 'pebblord', name: 'Pebblord', types: ['Stone'], isStarter: false, stage: 1,
    abilityId: 'pebble-shell', evolvesTo: null, evolveLevel: null, habitatWeek: 3,
    baseStats: { hp: 72, atk: 72, def: 80, spa: 50, spdDef: 64, spe: 42 },
    sprite: LIFTLINGS.pebblord.portrait.src,
    learnset: [
      { level: 1, moveId: 'pebble-shot' },
      { level: 1, moveId: 'cairn-brace' },
      { level: 3, moveId: 'cobble-slam' },
      { level: 6, moveId: 'granite-toss' },
      { level: 8, moveId: 'sprout-cheer' }
    ]
  },

  // === Wild Family 5: Cloudberry Wood (Gale) ===
  breezow: {
    id: 'breezow', name: 'Breezow', types: ['Gale'], isStarter: false, stage: 0,
    abilityId: 'tailwind-glide', evolvesTo: 'galewing', evolveLevel: 5, habitatWeek: 4,
    baseStats: { hp: 46, atk: 46, def: 42, spa: 52, spdDef: 46, spe: 60 },
    sprite: LIFTLINGS.breezow.portrait.src,
    learnset: [
      { level: 1, moveId: 'breeze-nip' },
      { level: 1, moveId: 'tailwind' },
      { level: 3, moveId: 'quick-flutter' },
      { level: 5, moveId: 'gust-swoop' },
      { level: 9, moveId: 'cloud-draft' }
    ]
  },
  galewing: {
    id: 'galewing', name: 'Galewing', types: ['Gale'], isStarter: false, stage: 1,
    abilityId: 'tailwind-glide', evolvesTo: null, evolveLevel: null, habitatWeek: 4,
    baseStats: { hp: 62, atk: 62, def: 56, spa: 68, spdDef: 62, spe: 80 },
    sprite: LIFTLINGS.galewing.portrait.src,
    learnset: [
      { level: 1, moveId: 'breeze-nip' },
      { level: 1, moveId: 'tailwind' },
      { level: 3, moveId: 'quick-flutter' },
      { level: 5, moveId: 'gust-swoop' },
      { level: 9, moveId: 'cloud-draft' }
    ]
  },

  // === Wild Family 6: Starlit Shore (Glow) ===
  lumashell: {
    id: 'lumashell', name: 'Lumashell', types: ['Glow'], isStarter: false, stage: 0,
    abilityId: 'lantern-glow', evolvesTo: 'lumaspire', evolveLevel: 5, habitatWeek: 5,
    baseStats: { hp: 50, atk: 38, def: 52, spa: 56, spdDef: 58, spe: 42 },
    sprite: LIFTLINGS.lumashell.portrait.src,
    learnset: [
      { level: 1, moveId: 'sparkle-wink' },
      { level: 1, moveId: 'lantern-hum' },
      { level: 3, moveId: 'dawn-pulse' },
      { level: 6, moveId: 'star-beam' },
      { level: 8, moveId: 'dew-rinse' }
    ]
  },
  lumaspire: {
    id: 'lumaspire', name: 'Lumaspire', types: ['Glow'], isStarter: false, stage: 1,
    abilityId: 'lantern-glow', evolvesTo: null, evolveLevel: null, habitatWeek: 5,
    baseStats: { hp: 70, atk: 52, def: 70, spa: 74, spdDef: 78, spe: 54 },
    sprite: LIFTLINGS.lumaspire.portrait.src,
    learnset: [
      { level: 1, moveId: 'sparkle-wink' },
      { level: 1, moveId: 'lantern-hum' },
      { level: 3, moveId: 'dawn-pulse' },
      { level: 6, moveId: 'star-beam' },
      { level: 8, moveId: 'dew-rinse' }
    ]
  },

  // === Wild Family 7: Mossdrake Line (Leaf, 3-stage) ===
  sproutdrake: {
    id: 'sproutdrake', name: 'Sproutdrake', types: ['Leaf'], isStarter: false, stage: 0,
    abilityId: 'chlorophyll-pulse', evolvesTo: 'fernwyrm', evolveLevel: 5, habitatWeek: 1,
    baseStats: { hp: 50, atk: 50, def: 46, spa: 48, spdDef: 44, spe: 48 },
    sprite: LIFTLINGS.sproutdrake.portrait.src,
    learnset: [
      { level: 1, moveId: 'clover-tap' },
      { level: 1, moveId: 'sprout-cheer' },
      { level: 3, moveId: 'vine-whip' },
      { level: 6, moveId: 'bramble-bind' },
      { level: 11, moveId: 'grove-bloom' }
    ]
  },
  fernwyrm: {
    id: 'fernwyrm', name: 'Fernwyrm', types: ['Leaf'], isStarter: false, stage: 1,
    abilityId: 'chlorophyll-pulse', evolvesTo: 'sylvancrest', evolveLevel: 11, habitatWeek: 1,
    baseStats: { hp: 62, atk: 62, def: 58, spa: 60, spdDef: 56, spe: 58 },
    sprite: LIFTLINGS.fernwyrm.portrait.src,
    learnset: [
      { level: 1, moveId: 'clover-tap' },
      { level: 1, moveId: 'sprout-cheer' },
      { level: 3, moveId: 'vine-whip' },
      { level: 6, moveId: 'bramble-bind' },
      { level: 11, moveId: 'grove-bloom' }
    ]
  },
  sylvancrest: {
    id: 'sylvancrest', name: 'Sylvancrest', types: ['Leaf'], isStarter: false, stage: 2,
    abilityId: 'chlorophyll-pulse', evolvesTo: null, evolveLevel: null, habitatWeek: 1,
    baseStats: { hp: 78, atk: 76, def: 72, spa: 74, spdDef: 70, spe: 68 },
    sprite: LIFTLINGS.sylvancrest.portrait.src,
    learnset: [
      { level: 1, moveId: 'clover-tap' },
      { level: 1, moveId: 'sprout-cheer' },
      { level: 3, moveId: 'vine-whip' },
      { level: 6, moveId: 'bramble-bind' },
      { level: 11, moveId: 'grove-bloom' }
    ]
  },

  // === Wild Family 8: Emberwing Line (Fire/Gale, 3-stage) ===
  emberling: {
    id: 'emberling', name: 'Emberling', types: ['Fire', 'Gale'], isStarter: false, stage: 0,
    abilityId: 'sun-bask', evolvesTo: 'pyreplume', evolveLevel: 5, habitatWeek: 2,
    baseStats: { hp: 44, atk: 46, def: 38, spa: 52, spdDef: 42, spe: 58 },
    sprite: LIFTLINGS.emberling.portrait.src,
    learnset: [
      { level: 1, moveId: 'ember-hop' },
      { level: 1, moveId: 'quick-flutter' },
      { level: 3, moveId: 'spark-dash' },
      { level: 6, moveId: 'gust-swoop' },
      { level: 11, moveId: 'hearth-flare' }
    ]
  },
  pyreplume: {
    id: 'pyreplume', name: 'Pyreplume', types: ['Fire', 'Gale'], isStarter: false, stage: 1,
    abilityId: 'sun-bask', evolvesTo: 'solarwing', evolveLevel: 11, habitatWeek: 2,
    baseStats: { hp: 56, atk: 58, def: 48, spa: 64, spdDef: 52, spe: 70 },
    sprite: LIFTLINGS.pyreplume.portrait.src,
    learnset: [
      { level: 1, moveId: 'ember-hop' },
      { level: 1, moveId: 'quick-flutter' },
      { level: 3, moveId: 'spark-dash' },
      { level: 6, moveId: 'gust-swoop' },
      { level: 11, moveId: 'hearth-flare' }
    ]
  },
  solarwing: {
    id: 'solarwing', name: 'Solarwing', types: ['Fire', 'Gale'], isStarter: false, stage: 2,
    abilityId: 'sun-bask', evolvesTo: null, evolveLevel: null, habitatWeek: 2,
    baseStats: { hp: 70, atk: 70, def: 60, spa: 78, spdDef: 64, spe: 84 },
    sprite: LIFTLINGS.solarwing.portrait.src,
    learnset: [
      { level: 1, moveId: 'ember-hop' },
      { level: 1, moveId: 'quick-flutter' },
      { level: 3, moveId: 'spark-dash' },
      { level: 6, moveId: 'gust-swoop' },
      { level: 11, moveId: 'hearth-flare' }
    ]
  },

  // === Wild Family 9: Ironscale Line (Stone, 3-stage) ===
  rivetkit: {
    id: 'rivetkit', name: 'Rivetkit', types: ['Stone'], isStarter: false, stage: 0,
    abilityId: 'pebble-shell', evolvesTo: 'ironscale', evolveLevel: 5, habitatWeek: 3,
    baseStats: { hp: 52, atk: 50, def: 58, spa: 40, spdDef: 48, spe: 38 },
    sprite: LIFTLINGS.rivetkit.portrait.src,
    learnset: [
      { level: 1, moveId: 'pebble-shot' },
      { level: 1, moveId: 'cairn-brace' },
      { level: 3, moveId: 'cobble-slam' },
      { level: 6, moveId: 'granite-toss' },
      { level: 11, moveId: 'dawn-pulse' }
    ]
  },
  ironscale: {
    id: 'ironscale', name: 'Ironscale', types: ['Stone'], isStarter: false, stage: 1,
    abilityId: 'pebble-shell', evolvesTo: 'ferricrest', evolveLevel: 11, habitatWeek: 3,
    baseStats: { hp: 64, atk: 64, def: 72, spa: 48, spdDef: 60, spe: 46 },
    sprite: LIFTLINGS.ironscale.portrait.src,
    learnset: [
      { level: 1, moveId: 'pebble-shot' },
      { level: 1, moveId: 'cairn-brace' },
      { level: 3, moveId: 'cobble-slam' },
      { level: 6, moveId: 'granite-toss' },
      { level: 11, moveId: 'dawn-pulse' }
    ]
  },
  ferricrest: {
    id: 'ferricrest', name: 'Ferricrest', types: ['Stone'], isStarter: false, stage: 2,
    abilityId: 'pebble-shell', evolvesTo: null, evolveLevel: null, habitatWeek: 3,
    baseStats: { hp: 78, atk: 78, def: 86, spa: 58, spdDef: 72, spe: 54 },
    sprite: LIFTLINGS.ferricrest.portrait.src,
    learnset: [
      { level: 1, moveId: 'pebble-shot' },
      { level: 1, moveId: 'cairn-brace' },
      { level: 3, moveId: 'cobble-slam' },
      { level: 6, moveId: 'granite-toss' },
      { level: 11, moveId: 'dawn-pulse' }
    ]
  },

  // === Wild Family 10: Briarkin Line (Leaf, 3-stage) ===
  mossimp: {
    id: 'mossimp', name: 'Mossimp', types: ['Leaf'], isStarter: false, stage: 0,
    abilityId: 'briar-guard', evolvesTo: 'briarkin', evolveLevel: 5, habitatWeek: 4,
    baseStats: { hp: 48, atk: 52, def: 48, spa: 44, spdDef: 44, spe: 48 },
    sprite: LIFTLINGS.mossimp.portrait.src,
    learnset: [
      { level: 1, moveId: 'clover-tap' },
      { level: 1, moveId: 'canopy-tuck' },
      { level: 3, moveId: 'vine-whip' },
      { level: 6, moveId: 'bramble-bind' },
      { level: 11, moveId: 'moss-mend' }
    ]
  },
  briarkin: {
    id: 'briarkin', name: 'Briarkin', types: ['Leaf'], isStarter: false, stage: 1,
    abilityId: 'briar-guard', evolvesTo: 'thornarch', evolveLevel: 11, habitatWeek: 4,
    baseStats: { hp: 62, atk: 64, def: 60, spa: 54, spdDef: 56, spe: 56 },
    sprite: LIFTLINGS.briarkin.portrait.src,
    learnset: [
      { level: 1, moveId: 'clover-tap' },
      { level: 1, moveId: 'canopy-tuck' },
      { level: 3, moveId: 'vine-whip' },
      { level: 6, moveId: 'bramble-bind' },
      { level: 11, moveId: 'moss-mend' }
    ]
  },
  thornarch: {
    id: 'thornarch', name: 'Thornarch', types: ['Leaf'], isStarter: false, stage: 2,
    abilityId: 'briar-guard', evolvesTo: null, evolveLevel: null, habitatWeek: 4,
    baseStats: { hp: 78, atk: 78, def: 74, spa: 66, spdDef: 68, spe: 64 },
    sprite: LIFTLINGS.thornarch.portrait.src,
    learnset: [
      { level: 1, moveId: 'clover-tap' },
      { level: 1, moveId: 'canopy-tuck' },
      { level: 3, moveId: 'vine-whip' },
      { level: 6, moveId: 'bramble-bind' },
      { level: 11, moveId: 'moss-mend' }
    ]
  },

  // === Wild Family 11: Starflutter Line (Glow/Gale, 3-stage) ===
  duskgrub: {
    id: 'duskgrub', name: 'Duskgrub', types: ['Glow'], isStarter: false, stage: 0,
    abilityId: 'lantern-glow', evolvesTo: 'veilpupa', evolveLevel: 5, habitatWeek: 5,
    baseStats: { hp: 46, atk: 38, def: 46, spa: 52, spdDef: 50, spe: 44 },
    sprite: LIFTLINGS.duskgrub.portrait.src,
    learnset: [
      { level: 1, moveId: 'sparkle-wink' },
      { level: 1, moveId: 'lantern-hum' },
      { level: 3, moveId: 'breeze-nip' },
      { level: 6, moveId: 'star-beam' },
      { level: 11, moveId: 'cloud-draft' }
    ]
  },
  veilpupa: {
    id: 'veilpupa', name: 'Veilpupa', types: ['Glow'], isStarter: false, stage: 1,
    abilityId: 'lantern-glow', evolvesTo: 'starflutter', evolveLevel: 11, habitatWeek: 5,
    baseStats: { hp: 58, atk: 44, def: 62, spa: 62, spdDef: 64, spe: 46 },
    sprite: LIFTLINGS.veilpupa.portrait.src,
    learnset: [
      { level: 1, moveId: 'sparkle-wink' },
      { level: 1, moveId: 'lantern-hum' },
      { level: 3, moveId: 'breeze-nip' },
      { level: 6, moveId: 'star-beam' },
      { level: 11, moveId: 'cloud-draft' }
    ]
  },
  starflutter: {
    id: 'starflutter', name: 'Starflutter', types: ['Glow', 'Gale'], isStarter: false, stage: 2,
    abilityId: 'tailwind-glide', evolvesTo: null, evolveLevel: null, habitatWeek: 5,
    baseStats: { hp: 70, atk: 54, def: 60, spa: 78, spdDef: 74, spe: 80 },
    sprite: LIFTLINGS.starflutter.portrait.src,
    learnset: [
      { level: 1, moveId: 'sparkle-wink' },
      { level: 1, moveId: 'lantern-hum' },
      { level: 3, moveId: 'breeze-nip' },
      { level: 6, moveId: 'star-beam' },
      { level: 11, moveId: 'cloud-draft' }
    ]
  }
};

// Attach swappable manifest sprite metadata onto every species entry
for (const [id, sp] of Object.entries(SPECIES)) {
  const actor = LIFTLINGS[id];
  if (actor) {
    sp.sprite = actor.portrait.src;
    sp.backSprite = actor.back.src;
    sp.silhouetteSprite = actor.silhouette.src;
    sp.menuSprite = actor.menu.src;
    sp.motionProfile = actor.motionProfile;
  }
}

export const STARTER_IDS = STARTER_LINES;

export const WILD_FAMILY_IDS = [
  'dewkit', 'thornip', 'baskit', 'plumbit', 'breezow', 'lumashell',
  'sproutdrake', 'emberling', 'rivetkit', 'mossimp', 'duskgrub'
];

export const HABITAT_POOLS = {
  0: ['dewkit', 'thornip'],
  1: ['thornip', 'sproutdrake', 'plumbit'],
  2: ['baskit', 'emberling', 'dewkit'],
  3: ['plumbit', 'rivetkit', 'thornip'],
  4: ['breezow', 'mossimp', 'lumashell'],
  5: ['lumashell', 'duskgrub', 'breezow']
};

export function getSpeciesFamilyIds(baseId) {
  const ids = [];
  let cur = SPECIES[baseId];
  let guard = 0;
  while (cur && guard < 4) {
    ids.push(cur.id);
    cur = cur.evolvesTo ? SPECIES[cur.evolvesTo] : null;
    guard++;
  }
  return ids;
}

export function getSpecies(speciesId) {
  return SPECIES[speciesId] || SPECIES.mossby;
}

export function getStarterSpeciesId(petIdx, stage = 0) {
  const line = STARTER_IDS[petIdx] || STARTER_IDS[0];
  return line[Math.max(0, Math.min(2, stage))];
}

export function getEvolvedSpeciesId(speciesId, level) {
  let cur = SPECIES[speciesId];
  if (!cur) return speciesId;
  let guard = 0;
  while (cur.evolvesTo && cur.evolveLevel != null && level >= cur.evolveLevel && guard < 4) {
    const next = SPECIES[cur.evolvesTo];
    if (!next) break;
    cur = next;
    guard++;
  }
  return cur.id;
}

// Deterministic stat formulas verbatim from docs/CREATURES.md
export function getEffectiveStats(speciesId, level = 1) {
  const sp = getSpecies(speciesId);
  const lv = Math.max(1, Math.floor(Number(level) || 1));
  const b = sp.baseStats;
  const calc = base => Math.floor(((base * 2) * lv) / 45) + 6;
  return {
    hp: Math.floor(((b.hp * 2) * lv) / 40) + lv + 18,
    atk: calc(b.atk),
    def: calc(b.def),
    spa: calc(b.spa),
    spdDef: calc(b.spdDef),
    spe: calc(b.spe)
  };
}

export function getUnlockedMovesForLevel(speciesId, level = 1) {
  const sp = getSpecies(speciesId);
  const lv = Math.max(1, Math.floor(Number(level) || 1));
  const seen = new Set();
  const out = [];
  for (const entry of sp.learnset || []) {
    if (entry.level <= lv && MOVES[entry.moveId] && !seen.has(entry.moveId)) {
      seen.add(entry.moveId);
      out.push(entry.moveId);
    }
  }
  return out;
}

export function getNewlyUnlockedMoves(speciesId, oldLevel, newLevel) {
  const sp = getSpecies(speciesId);
  const seen = new Set(getUnlockedMovesForLevel(speciesId, oldLevel));
  const out = [];
  for (const entry of sp.learnset || []) {
    if (entry.level > oldLevel && entry.level <= newLevel && MOVES[entry.moveId] && !seen.has(entry.moveId)) {
      seen.add(entry.moveId);
      out.push(entry.moveId);
    }
  }
  return out;
}

export function createLiftlingInstance({
  uid,
  speciesId,
  level = 1,
  nickname = null,
  variant = 'default',
  extraUnlockedMoves = []
}) {
  const sp = getSpecies(speciesId);
  const unlocked = [...new Set([...getUnlockedMovesForLevel(sp.id, level), ...extraUnlockedMoves.filter(m => MOVES[m])])];
  const activeMoves = unlocked.slice(-4);
  return {
    uid: String(uid || `${sp.id}-${Date.now()}`),
    speciesId: sp.id,
    nickname: nickname ? String(nickname).trim().slice(0, 18) : sp.name,
    activeMoves: activeMoves.length ? activeMoves : ['clover-tap'],
    unlockedMoves: unlocked.length ? unlocked : ['clover-tap'],
    abilityId: sp.abilityId,
    variant: variant || 'default'
  };
}

export function isManualCompatible(speciesId, manualId) {
  const manual = MANUALS.find(m => m.id === manualId);
  const sp = getSpecies(speciesId);
  if (!manual || !sp) return false;
  return sp.types.some(t => manual.types.includes(t));
}

export function getSpeciesSpriteSrc(speciesId, variant = 'default') {
  const sp = getSpecies(speciesId);
  void variant;
  return sp.sprite || LIFTLINGS.mossby.portrait.src;
}

export function getSpeciesBackSrc(speciesId) {
  const sp = getSpecies(speciesId);
  return sp.backSprite || LIFTLINGS.mossby.back.src;
}

export function getSpeciesSilhouetteSrc(speciesId) {
  const sp = getSpecies(speciesId);
  return sp.silhouetteSprite || LIFTLINGS.mossby.silhouette.src;
}

export function getSpeciesMenuSrc(speciesId) {
  const sp = getSpecies(speciesId);
  return sp.menuSprite || LIFTLINGS.mossby.menu.src;
}

export function getLiftlingDisplayName(inst) {
  if (!inst) return 'Liftling';
  return inst.nickname || getSpecies(inst.speciesId).name;
}
