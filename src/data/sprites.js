import { CELL, HUMAN_SHEET, MANA_SEED_DIRS, NPC_DIRECTIONS, NPC_FILES } from './humanSprites.js';
import { LIFTLINGS_MANIFEST } from './liftlingSprites.js';

// Physical atlas order is independent of party, encounter and Pokédex ordering.
// Human characters use Mana Seed Demo 2.0 sheets; Liftlings load from the
// swappable public/sprites/liftlings/manifest.json pack (zero runtime coupling).
export const SHEETS = {
  followers: './followers.png',
  characters: HUMAN_SHEET,
  landmarks: './landmarks.png',
  landmarkVariants: './landmark-variants.png'
};

export const STARTER_LINES = [
  ['mossby', 'mossbell', 'grovecrest'],
  ['cinder', 'flintuff', 'solram'],
  ['ripplet', 'tideroll', 'oceara']
];

function cell(src, col, row, size, flip = false) {
  return { src, x: col * size, y: row * size, size, flip };
}

function liftlingCell(src, width, height, flip = false) {
  return { src, x: 0, y: 0, size: 96, width, height, flip };
}

export const LIFTLINGS = Object.fromEntries(
  Object.entries(LIFTLINGS_MANIFEST.species).map(([id, meta]) => {
    const portrait = liftlingCell(meta.front, meta.width, meta.height, false);
    const back = liftlingCell(meta.back, meta.backWidth || meta.width, meta.backHeight || meta.height, false);
    const silhouette = liftlingCell(meta.silhouette, meta.width, meta.height, false);
    const left = liftlingCell(meta.front, meta.width, meta.height, false);
    const right = liftlingCell(meta.front, meta.width, meta.height, true);
    const facing = meta.overworld
      ? {
          down: cell(meta.overworld, 0, 0, meta.overworldCellSize || 48, false),
          up: cell(meta.overworld, 0, 1, meta.overworldCellSize || 48, false),
          right: cell(meta.overworld, 0, 2, meta.overworldCellSize || 48, false),
          left: cell(meta.overworld, 0, 3, meta.overworldCellSize || 48, false)
        }
      : { down: portrait, up: portrait, left, right };
    return [id, {
      id,
      artSource: meta.artSource,
      motionProfile: meta.motionProfile || 'bouncy',
      element: meta.element || 'Leaf',
      overworld: meta.overworld || null,
      anchor: meta.anchor || { x: Math.round(meta.width / 2), y: meta.height },
      menu: { src: meta.menu, ...(meta.menuFrameSize || { width: 24, height: 24 }), count: meta.frames?.menu || 2 },
      frames: meta.frames || { front: 1, back: 1, menu: 2 },
      portrait,
      battle: portrait,
      back,
      silhouette,
      facing
    }];
  })
);

// All human characters (Trainer, Rival, Professor Tansy, Dojo Master, Captain)
// use real 36×36 Mana Seed Demo 2.0 sheets with dedicated art for all 4 directions (zero flip).
const styles = ['cap', 'band', 'tuft'];
const accents = ['fern', 'ember', 'tide', 'plum'];
const people = [
  ...accents.flatMap(accent => styles.map(style => `${style}-${accent}`)),
  'sprinter', 'lifter', 'monk', 'professor', 'master', 'captain'
];
export const CHARACTERS = Object.fromEntries(people.map((id, row) => {
  const npc = Object.hasOwn(NPC_FILES, id);
  const src = npc ? NPC_FILES[id] : HUMAN_SHEET;
  const facing = Object.fromEntries(NPC_DIRECTIONS.map(dir => [dir, cell(src, 0, MANA_SEED_DIRS[dir], CELL, false)]));
  const [style, accent] = id.split('-');
  const identity = accent ? { style, accent } : npc ? { npc: true } : { archetype: id };
  return [id, { id, row, ...identity, portrait: facing.down, facing }];
}));

export function trainerSprite(style, accent) {
  return CHARACTERS[`${style}-${accent}`] || CHARACTERS['cap-fern'];
}

// Older Plaza clients send a peer color number in this same presence field.
const legacyPeers = { peer0: 'cap-tide', peer1: 'tuft-plum', peer2: 'band-ember', peer3: 'band-fern' };
export function plazaTrainer(palette) {
  const id = legacyPeers[palette] || palette;
  return Object.hasOwn(CHARACTERS, id) && CHARACTERS[id].row < styles.length * accents.length
    ? CHARACTERS[id] : CHARACTERS['cap-tide'];
}

export const LANDMARKS = Object.fromEntries([
  'hall', 'dojo', 'plaza-gate', 'boat', 'board', 'table', 'trophy', 'campfire',
  'tree', 'pine', 'shrub', 'lantern', 'fountain', 'decor-cozy-tent', 'decor-clover-bench', 'decor-dumbbell-rack',
  'raid-shrine', 'decor-starlit-banner', 'decor-stepping-stones', 'wild-sign', 'guild-board', 'flowers'
].map((id, i) => [id, cell(SHEETS.landmarks, i % 4, Math.floor(i / 4), 128)]));
