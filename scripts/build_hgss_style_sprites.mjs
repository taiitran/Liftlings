import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import {
  CELL, LAYER_COLUMNS, NPC_DIRECTIONS, NPC_FILES, TOKENS, TOKEN_KEYS, WALK_FRAMES,
  compositeDoll, materialPalette, rgb
} from '../src/data/humanSprites.js';

const layers = new Map();
for (const kind of ['head', 'top', 'legs', 'arm', 'gear']) {
  const source = readFileSync(new URL('human/' + kind + '.txt', import.meta.url), 'utf8');
  for (const block of source.trim().split(/\r?\n\r?\n/)) {
    const [header, ...rows] = block.split(/\r?\n/);
    const id = /^\[([\w/-]+)\]$/.exec(header)?.[1];
    if (!id || !id.startsWith(kind + '/') || layers.has(id) || rows.length !== CELL ||
        rows.some(row => row.length !== CELL || [...row].some(token => !TOKENS.includes(token)))) {
      throw new Error('Invalid 32×32 matrix ' + header);
    }
    const pixels = Uint8Array.from(rows.join(''), token => TOKENS.indexOf(token));
    if (!pixels.some(Boolean)) throw new Error('Empty matrix ' + header);
    layers.set(id, pixels);
  }
}

function chunk(type, data) {
  const out = Buffer.alloc(data.length + 12);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'ascii');
  data.copy(out, 8);
  let crc = 0xffffffff;
  for (const byte of out.subarray(4, -4)) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  out.writeUInt32BE((crc ^ 0xffffffff) >>> 0, out.length - 4);
  return out;
}

function indexedPng(frames, columns, palette) {
  const width = CELL * columns, height = CELL * Math.ceil(frames.length / columns);
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 3; // PNG indexed color
  const scanlines = Buffer.alloc((width + 1) * height); // Filter 0 for every row
  frames.forEach((frame, i) => {
    const left = i % columns * CELL, top = Math.floor(i / columns) * CELL;
    for (let y = 0; y < CELL; y++) {
      scanlines.set(frame.subarray(y * CELL, (y + 1) * CELL), (top + y) * (width + 1) + 1 + left);
    }
  });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header),
    chunk('PLTE', Buffer.from(palette.flat())), chunk('tRNS', Buffer.from([0])),
    chunk('IDAT', deflateSync(scanlines, { level: 9 })), chunk('IEND', Buffer.alloc(0))
  ]);
}

const folder = new URL('../public/sprites/human/', import.meta.url);
mkdirSync(folder, { recursive: true });
writeFileSync(new URL('layers.png', folder), indexedPng([...layers.values()], LAYER_COLUMNS, TOKEN_KEYS.map(rgb)));
// Store the contiguous token span of each layer, omitting transparent padding.
const runtimeLayers = Object.fromEntries([...layers].map(([id, pixels]) => {
  const start = pixels.findIndex(Boolean);
  const end = pixels.findLastIndex(Boolean) + 1;
  return [id, [start, Buffer.from(pixels.subarray(start, end)).toString('base64')]];
}));
writeFileSync(new URL('../src/data/humanLayers.json', import.meta.url), JSON.stringify(runtimeLayers) + '\n');

const npcs = {
  professor: { gender: 'girl', hairStyle: 'bob', hairColor: 'midnight', skinTone: 'peach', eyeColor: 'blue',
    pantsColor: 'dusk', shirtColor: 'slate', accentColor: 'fern', equipped: { eyewear: 'round' } },
  master: { gender: 'boy', hairStyle: 'fade', hairColor: 'ash', skinTone: 'umber', eyeColor: 'hazel',
    pantsColor: 'coal', shirtColor: 'plum', accentColor: 'sun', equipped: { hat: 'band' } },
  captain: { gender: 'boy', hairStyle: 'part', hairColor: 'ash', skinTone: 'honey', eyeColor: 'blue',
    pantsColor: 'denim', shirtColor: 'tide', accentColor: 'ember', equipped: { hat: 'cap' } }
};
for (const [id, look] of Object.entries(npcs)) {
  const frames = NPC_DIRECTIONS.flatMap(dir => WALK_FRAMES.map((_, step) =>
    compositeDoll(key => {
      if (!layers.has(key)) throw new Error('Missing layer ' + key);
      return layers.get(key);
    }, look, id === 'master' ? 'gi' : id, dir, step)));
  const palette = materialPalette(look).map(pixel => pixel.slice(0, 3));
  writeFileSync(new URL('../public/' + NPC_FILES[id], import.meta.url), indexedPng(frames, WALK_FRAMES.length, palette));
}
