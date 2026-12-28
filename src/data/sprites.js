import { CELL, HUMAN_SHEET, NPC_DIRECTIONS, NPC_FILES } from './humanSprites.js';

// Physical atlas order is independent of party, encounter and Pokédex ordering.
// Each pair of follower cells was quantized against its own 96px portrait.
export const SHEETS = {
  followers: './followers.png',
  characters: HUMAN_SHEET,
  landmarks: './landmarks.png'
};

export const STARTER_LINES = [
  ['mossby', 'mossbell', 'grovecrest'],
  ['cinder', 'flintuff', 'solram'],
  ['ripplet', 'tideroll', 'oceara']
];
const starterRows = [0, 1, 2].flatMap(stage => STARTER_LINES.map((line, i) =>
  [line[stage], `./${stage}${i}.png`]));
const wildRows = [
  'dewkit', 'dewmellow', 'thornip', 'bramblet', 'baskit', 'sunscutt',
  'plumbit', 'pebblord', 'breezow', 'galewing', 'lumashell', 'lumaspire'
].map(id => [id, `./wild/${id}.png`]);

function cell(src, col, row, size, flip = false) {
  return { src, x: col * size, y: row * size, size, flip };
}

export const LIFTLINGS = Object.fromEntries([...starterRows, ...wildRows].map(([id, src], row) => {
  const portrait = cell(src, 0, 0, 96);
  const left = cell(SHEETS.followers, 0, row, 96);
  const up = cell(SHEETS.followers, 1, row, 96);
  return [id, { id, portrait, battle: portrait, facing: { down: portrait, left, right: { ...left, flip: true }, up } }];
}));

// Characters share their down frame with the enrollment, Card and dialogue portraits.
const styles = ['cap', 'band', 'tuft'];
const accents = ['fern', 'ember', 'tide', 'plum'];
const people = [
  ...accents.flatMap(accent => styles.map(style => `${style}-${accent}`)),
  'sprinter', 'lifter', 'monk', 'professor', 'master', 'captain'
];
export const CHARACTERS = Object.fromEntries(people.map((id, row) => {
  const npc = Object.hasOwn(NPC_FILES, id);
  const facing = npc
    ? Object.fromEntries(NPC_DIRECTIONS.map((dir, index) => [dir, cell(NPC_FILES[id], 0, index, CELL)]))
    : { down: cell(HUMAN_SHEET, 0, 0, CELL), up: cell(HUMAN_SHEET, 0, 0, CELL),
      left: cell(HUMAN_SHEET, 0, 0, CELL), right: cell(HUMAN_SHEET, 0, 0, CELL, true) };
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
