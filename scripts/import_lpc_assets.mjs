#!/usr/bin/env node
/**
 * Deterministic Universal LPC Spritesheet Importer for Liftlings.
 *
 * Reads real, human-drawn modular 64×64 walk.png sheets from a local
 * Universal LPC Spritesheet Generator clone (/tmp/ulpc by default),
 * verifies every asset exists and is 576×256 (9 cols × 4 rows),
 * bakes Liftlings color swatches offline so runtime rendering uses
 * 100% pure ctx.drawImage() with ZERO ctx.getImageData() calls,
 * and writes:
 *   - public/sprites/lpc/**\/*.png
 *   - public/sprites/lpc/manifest.json
 *   - public/sprites/lpc/CREDITS.txt
 *
 * Usage:
 *   node scripts/import_lpc_assets.mjs [--source /tmp/ulpc]
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { ACCENTS, EYES, HAIR_COLORS, PANTS, SKIN } from '../src/data/wardrobe.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const argSource = process.argv.indexOf('--source');
const ULPC_ROOT = argSource >= 0 ? path.resolve(process.argv[argSource + 1]) : '/tmp/ulpc';
const SPRITES_ROOT = path.join(ULPC_ROOT, 'spritesheets');
const OUT_ROOT = path.join(ROOT, 'public/sprites/lpc');

const EXPECTED_W = 576;
const EXPECTED_H = 256;
const CELL = 64;

if (!fs.existsSync(SPRITES_ROOT) || !fs.existsSync(path.join(ULPC_ROOT, 'CREDITS.csv'))) {
  throw new Error(`Universal LPC clone not found at ${ULPC_ROOT}. Pass --source <path>.`);
}

// ---------------------------------------------------------------------------
// Minimal deterministic PNG decoder (1/2/4/8-bit, types 0/2/3/4/6) & encoder
// ---------------------------------------------------------------------------
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  CRC_TABLE[n] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function decodePng(file) {
  const b = fs.readFileSync(file);
  if (b.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') {
    throw new Error(`Not a valid PNG: ${file}`);
  }
  const width = b.readUInt32BE(16);
  const height = b.readUInt32BE(20);
  const depth = b[24];
  const colorType = b[25];
  const interlace = b[28];
  if (interlace !== 0) throw new Error(`Interlaced PNG unsupported: ${file}`);

  const idats = [];
  let plte = null;
  let trns = null;
  for (let o = 8; o < b.length;) {
    const len = b.readUInt32BE(o);
    const type = b.toString('ascii', o + 4, o + 8);
    const data = b.subarray(o + 8, o + 8 + len);
    if (type === 'IDAT') idats.push(data);
    else if (type === 'PLTE') plte = data;
    else if (type === 'tRNS') trns = data;
    o += 12 + len;
  }

  const raw = zlib.inflateSync(Buffer.concat(idats));
  const channels = colorType === 6 ? 4 : colorType === 2 ? 3 : colorType === 4 ? 2 : 1;
  const bpp = Math.max(1, (channels * depth) >> 3);
  const stride = Math.ceil((width * channels * depth) / 8);
  const scan = Buffer.alloc(height * stride);
  const paeth = (a, up, c) => {
    const p = a + up - c;
    const pa = Math.abs(p - a), pb = Math.abs(p - up), pc = Math.abs(p - c);
    return pa <= pb && pa <= pc ? a : pb <= pc ? up : c;
  };
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const src = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const dst = scan.subarray(y * stride, (y + 1) * stride);
    const prev = y > 0 ? scan.subarray((y - 1) * stride, y * stride) : null;
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? dst[i - bpp] : 0;
      const up = prev ? prev[i] : 0;
      const c = prev && i >= bpp ? prev[i - bpp] : 0;
      let v = src[i];
      if (filter === 1) v = (v + a) & 255;
      else if (filter === 2) v = (v + up) & 255;
      else if (filter === 3) v = (v + ((a + up) >> 1)) & 255;
      else if (filter === 4) v = (v + paeth(a, up, c)) & 255;
      dst[i] = v;
    }
  }

  const rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const row = scan.subarray(y * stride, (y + 1) * stride);
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      if (colorType === 6) {
        rgba[o] = row[x * 4]; rgba[o + 1] = row[x * 4 + 1]; rgba[o + 2] = row[x * 4 + 2]; rgba[o + 3] = row[x * 4 + 3];
      } else if (colorType === 2) {
        const r = row[x * 3], g = row[x * 3 + 1], b = row[x * 3 + 2];
        const isTransparent = trns && trns.length >= 6
          && r === trns.readUInt16BE(0) && g === trns.readUInt16BE(2) && b === trns.readUInt16BE(4);
        rgba[o] = r; rgba[o + 1] = g; rgba[o + 2] = b; rgba[o + 3] = isTransparent ? 0 : 255;
      } else if (colorType === 3) {
        let idx;
        if (depth === 8) idx = row[x];
        else if (depth === 4) idx = (row[x >> 1] >> ((1 - (x & 1)) * 4)) & 15;
        else if (depth === 2) idx = (row[x >> 2] >> ((3 - (x & 3)) * 2)) & 3;
        else idx = (row[x >> 3] >> (7 - (x & 7))) & 1;
        rgba[o] = plte[idx * 3];
        rgba[o + 1] = plte[idx * 3 + 1];
        rgba[o + 2] = plte[idx * 3 + 2];
        rgba[o + 3] = trns && idx < trns.length ? trns[idx] : 255;
      } else if (colorType === 4) {
        rgba[o] = rgba[o + 1] = rgba[o + 2] = row[x * 2];
        rgba[o + 3] = row[x * 2 + 1];
      } else {
        const v = row[x];
        const isTransparent = trns && trns.length >= 2 && v === trns.readUInt16BE(0);
        rgba[o] = rgba[o + 1] = rgba[o + 2] = v;
        rgba[o + 3] = isTransparent ? 0 : 255;
      }
    }
  }
  return { width, height, rgba };
}

function encodePng(width, height, rgba) {
  const sig = Buffer.from('89504e470d0a1a0a', 'hex');
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA (indexed if <= 256 colors for tiny bundle!)

  // Encode compact indexed PNG when <= 256 unique RGBA values (saves ~60% disk).
  const paletteMap = new Map();
  const palette = [];
  let canIndex = true;
  const indices = new Uint8Array(width * height);
  for (let i = 0; i < width * height; i++) {
    const o = i * 4;
    const a = rgba[o + 3];
    const r = a === 0 ? 0 : rgba[o];
    const g = a === 0 ? 0 : rgba[o + 1];
    const bl = a === 0 ? 0 : rgba[o + 2];
    const key = ((r << 24) | (g << 16) | (bl << 8) | a) >>> 0;
    let idx = paletteMap.get(key);
    if (idx === undefined) {
      if (palette.length >= 256) { canIndex = false; break; }
      idx = palette.length;
      paletteMap.set(key, idx);
      palette.push([r, g, bl, a]);
    }
    indices[i] = idx;
  }

  if (canIndex) {
    ihdr[9] = 3; // indexed color
    const plte = Buffer.alloc(palette.length * 3);
    const trns = Buffer.alloc(palette.length);
    let hasAlpha = false;
    for (let i = 0; i < palette.length; i++) {
      plte[i * 3] = palette[i][0];
      plte[i * 3 + 1] = palette[i][1];
      plte[i * 3 + 2] = palette[i][2];
      trns[i] = palette[i][3];
      if (palette[i][3] < 255) hasAlpha = true;
    }
    const raw = Buffer.alloc(height * (width + 1));
    for (let y = 0; y < height; y++) {
      raw[y * (width + 1)] = 0;
      raw.set(indices.subarray(y * width, (y + 1) * width), y * (width + 1) + 1);
    }
    const chunks = [
      pngChunk('IHDR', ihdr),
      pngChunk('PLTE', plte)
    ];
    if (hasAlpha) chunks.push(pngChunk('tRNS', trns));
    chunks.push(pngChunk('IDAT', zlib.deflateSync(raw, { level: 9 })));
    chunks.push(pngChunk('IEND', Buffer.alloc(0)));
    return Buffer.concat([sig, ...chunks]);
  }

  const raw = Buffer.alloc(height * (width * 4 + 1));
  for (let y = 0; y < height; y++) {
    const start = y * (width * 4 + 1);
    raw[start] = 0;
    raw.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), start + 1);
  }
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0))
  ]);
}

// ---------------------------------------------------------------------------
// Palette math & offline ULPC color baker
// ---------------------------------------------------------------------------
const readUlpcPalette = rel => JSON.parse(fs.readFileSync(path.join(ULPC_ROOT, 'palette_definitions', rel), 'utf8'));
const ULPC_BODY = readUlpcPalette('body/body_ulpc.json');
const ULPC_CLOTH = readUlpcPalette('cloth/cloth_ulpc.json');
const ULPC_HAIR = readUlpcPalette('hair/hair_ulpc.json');
const ULPC_EYE = readUlpcPalette('eye/eye_ulpc.json');

const BASE_RAMPS = {
  body: ULPC_BODY.light,
  cloth: ULPC_CLOTH.white,
  brown: ULPC_CLOTH.brown,
  hair: ULPC_HAIR.orange,
  eye: ULPC_EYE.blue
};

// Minor 1-2px color variations observed in real ULPC sheets so outlines & hair
// never leave an uncolored stray pixel during baking.
const EXTRA_ALIASES = {
  hair: [
    ['#a22600', 2], // hair/bob/adult
    ['#a02600', 2], // hair/parted/adult
    ['#000000', 0]  // hair/long_straight/adult outline
  ],
  cloth: [
    ['#28161e', 0]  // backpack/backpack/*/walk/white outline
  ],
  eye: [
    ['#293d4b', 0], // eyes/human/adult/default
    ['#5187b3', 1],
    ['#50d4ec', 2]
  ]
};

function hexToRgb(hex) {
  return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
}
function rgbToHex(r, g, b) {
  return '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}
function mixHex(a, b, t) {
  const ra = hexToRgb(a), rb = hexToRgb(b);
  return rgbToHex(
    ra[0] + (rb[0] - ra[0]) * t,
    ra[1] + (rb[1] - ra[1]) * t,
    ra[2] + (rb[2] - ra[2]) * t
  );
}

// Build harmonious 6-stop ULPC ramps anchored directly to Liftlings swatch hexes.
function skinRamp(hex) {
  return [
    mixHex(hex, '#180c0d', 0.80),
    mixHex(hex, '#4a1b1f', 0.48),
    mixHex(hex, '#6c2e24', 0.28),
    mixHex(hex, '#80412c', 0.12),
    hex,
    mixHex(hex, '#fff4ea', 0.38)
  ];
}
function clothRamp(hex) {
  return [
    mixHex(hex, '#181018', 0.78),
    mixHex(hex, '#1e1624', 0.54),
    mixHex(hex, '#281d30', 0.32),
    mixHex(hex, '#3b2e3d', 0.14),
    hex,
    mixHex(hex, '#fffdf5', 0.32)
  ];
}
function hairRamp(hex) {
  return [
    mixHex(hex, '#12080d', 0.80),
    mixHex(hex, '#241016', 0.50),
    mixHex(hex, '#3a1a1d', 0.26),
    hex,
    mixHex(hex, '#ffe8c4', 0.24),
    mixHex(hex, '#fff6df', 0.46)
  ];
}
function eyeRamp(hex) {
  return [
    mixHex(hex, '#161420', 0.56),
    hex,
    mixHex(hex, '#e8fbff', 0.42)
  ];
}

// Use crisp neutral palettes for fixed NPC/wardrobe pieces.
const SPECIAL_RAMPS = {
  labcoat: ['#281820', '#585c68', '#9ea6b2', '#d2d8de', '#eef2f5', '#ffffff'],
  giWhite: ['#261d22', '#5b5660', '#9e9798', '#cfc8bf', '#eae5dc', '#fffcf4'],
  navyCoat: ['#141222', '#1b2640', '#233b63', '#2e5082', '#3d69a6', '#5f8fd1'],
  darkLeather: ['#1a1012', '#2b1a16', '#3d251d', '#543426', '#6e4631', '#8c5c40'],
  darkCoal: ['#111018', '#1d1c28', '#2c2b3a', '#3d3c4d', '#525266', '#6e6e82'],
  slateBandage: ['#262328', '#7d7a82', '#b5b1b8', '#d9d6db', '#f0eef2', '#ffffff']
};

function buildColorPairs(baseKey, targetRamp) {
  const base = BASE_RAMPS[baseKey];
  const pairs = base.map((hex, i) => ({ s: hexToRgb(hex), t: hexToRgb(targetRamp[i]) }));
  for (const [aliasHex, index] of EXTRA_ALIASES[baseKey] || []) {
    pairs.push({ s: hexToRgb(aliasHex), t: hexToRgb(targetRamp[index]) });
  }
  return pairs;
}

function recolorImage(decoded, pairs, tolerance = 2) {
  const out = new Uint8Array(decoded.rgba);
  if (!pairs) return out;
  for (let i = 0; i < out.length; i += 4) {
    if (out[i + 3] === 0) continue;
    const r = out[i], g = out[i + 1], b = out[i + 2];
    for (let p = 0; p < pairs.length; p++) {
      const s = pairs[p].s;
      if (Math.abs(r - s[0]) <= tolerance && Math.abs(g - s[1]) <= tolerance && Math.abs(b - s[2]) <= tolerance) {
        const t = pairs[p].t;
        out[i] = t[0]; out[i + 1] = t[1]; out[i + 2] = t[2];
        break;
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Asset import & verification tracker
// ---------------------------------------------------------------------------
const decodedCache = new Map();
const usedSources = new Set();
let writtenFiles = 0;

function loadUlpc(relPath) {
  const full = path.join(SPRITES_ROOT, relPath);
  if (!fs.existsSync(full)) {
    throw new Error(`Missing ULPC asset on disk: ${relPath} (expected ${full})`);
  }
  if (!decodedCache.has(relPath)) {
    const img = decodePng(full);
    if (img.width !== EXPECTED_W || img.height !== EXPECTED_H) {
      throw new Error(`Invalid dimensions for ${relPath}: got ${img.width}x${img.height}, expected ${EXPECTED_W}x${EXPECTED_H}`);
    }
    decodedCache.set(relPath, img);
  }
  usedSources.add(relPath);
  return decodedCache.get(relPath);
}

function bake(outRel, srcRel, baseKey = null, targetRamp = null) {
  const decoded = loadUlpc(srcRel);
  const pairs = baseKey && targetRamp ? buildColorPairs(baseKey, targetRamp) : null;
  const rgba = recolorImage(decoded, pairs);
  const fullOut = path.join(OUT_ROOT, outRel);
  fs.mkdirSync(path.dirname(fullOut), { recursive: true });
  fs.writeFileSync(fullOut, encodePng(decoded.width, decoded.height, rgba));
  writtenFiles++;
  return `./sprites/lpc/${outRel}`;
}

function bakeMap(dirPrefix, srcRel, baseKey, swatchDict, rampFn) {
  const out = {};
  for (const [id, hex] of Object.entries(swatchDict)) {
    out[id] = bake(`${dirPrefix}/${id}.png`, srcRel, baseKey, rampFn(hex));
  }
  return out;
}

// ---------------------------------------------------------------------------
// Clean target directory before regenerating
// ---------------------------------------------------------------------------
fs.rmSync(OUT_ROOT, { recursive: true, force: true });
fs.mkdirSync(OUT_ROOT, { recursive: true });

// 1. Bodies & Heads (7 skins × 2 genders)
const body = {
  boy: {},
  girl: {}
};
const head = {
  boy: {},
  girl: {}
};
for (const [skinId, hex] of Object.entries(SKIN)) {
  const ramp = skinRamp(hex);
  body.boy[skinId] = { path: bake(`body/boy/${skinId}.png`, 'body/bodies/male/walk.png', 'body', ramp), zPos: 10 };
  body.girl[skinId] = { path: bake(`body/girl/${skinId}.png`, 'body/bodies/female/walk.png', 'body', ramp), zPos: 10 };
  head.boy[skinId] = { path: bake(`head/boy/${skinId}.png`, 'head/heads/human/male/walk.png', 'body', ramp), zPos: 100 };
  head.girl[skinId] = { path: bake(`head/girl/${skinId}.png`, 'head/heads/human/female/walk.png', 'body', ramp), zPos: 100 };
}

// 2. Eyes (8 eye colors, separate layer z=101 so head stays 7 PNGs/gender)
const eyes = {};
for (const [eyeId, hex] of Object.entries(EYES)) {
  eyes[eyeId] = { path: bake(`eyes/${eyeId}.png`, 'eyes/human/adult/default/walk.png', 'eye', eyeRamp(hex)), zPos: 101 };
}

// 3. Dedicated Boy & Girl Hairstyles (exact ULPC zPos, including bg/fg ponytail!)
const hairDefs = {
  boy: {
    spikes: [{ slot: 'fg', src: 'hair/spiked/adult/walk.png', zPos: 120 }],
    part: [{ slot: 'fg', src: 'hair/parted/adult/walk.png', zPos: 120 }],
    fade: [{ slot: 'fg', src: 'hair/buzzcut/adult/walk.png', zPos: 120 }]
  },
  girl: {
    straight: [{ slot: 'fg', src: 'hair/long_straight/adult/walk.png', zPos: 120 }],
    bob: [{ slot: 'fg', src: 'hair/bob/adult/walk.png', zPos: 120 }],
    pony: [
      { slot: 'bg', src: 'hair/ponytail/adult/bg/walk.png', zPos: 9 },
      { slot: 'fg', src: 'hair/ponytail/adult/fg/walk.png', zPos: 120 }
    ]
  }
};
const hair = { boy: {}, girl: {} };
for (const [gender, styles] of Object.entries(hairDefs)) {
  for (const [styleId, parts] of Object.entries(styles)) {
    hair[gender][styleId] = {};
    for (const [colorId, hex] of Object.entries(HAIR_COLORS)) {
      const ramp = hairRamp(hex);
      hair[gender][styleId][colorId] = parts.map(part => ({
        path: bake(`hair/${gender}/${styleId}/${part.slot}/${colorId}.png`, part.src, 'hair', ramp),
        zPos: part.zPos,
        kind: 'hair'
      }));
    }
  }
}

// 4. Pants / Shorts / Armor Legs (8 pants colors)
const pants = {
  boy: {
    long: bakeMap('legs/boy/long', 'legs/pants/male/walk.png', 'cloth', PANTS, clothRamp),
    short: bakeMap('legs/boy/short', 'legs/shorts/shorts/male/walk.png', 'cloth', PANTS, clothRamp),
    armor: bake('legs/boy/armor.png', 'legs/armour/plate/male/walk.png')
  },
  girl: {
    long: bakeMap('legs/girl/long', 'legs/pants/thin/walk.png', 'cloth', PANTS, clothRamp),
    short: bakeMap('legs/girl/short', 'legs/shorts/shorts/thin/walk.png', 'cloth', PANTS, clothRamp),
    armor: bake('legs/girl/armor.png', 'legs/armour/plate/thin/walk.png')
  }
};

// 5. Shoes / Boots / Sandals / Armor Feet
const shoes = {
  boy: {
    basic: bake('feet/boy/basic.png', 'feet/shoes/basic/male/walk.png', 'cloth', SPECIAL_RAMPS.darkLeather),
    boots: bake('feet/boy/boots.png', 'feet/boots/basic/male/walk.png', 'cloth', SPECIAL_RAMPS.darkLeather),
    sandals: bake('feet/boy/sandals.png', 'feet/sandals/male/walk.png', 'cloth', SPECIAL_RAMPS.darkLeather),
    armor: bake('feet/boy/armor.png', 'feet/armour/plate/male/walk.png')
  },
  girl: {
    basic: bake('feet/girl/basic.png', 'feet/shoes/basic/thin/walk.png', 'cloth', SPECIAL_RAMPS.darkLeather),
    boots: bake('feet/girl/boots.png', 'feet/boots/basic/thin/walk.png', 'cloth', SPECIAL_RAMPS.darkLeather),
    sandals: bake('feet/girl/sandals.png', 'feet/sandals/thin/walk.png', 'cloth', SPECIAL_RAMPS.darkLeather),
    armor: bake('feet/girl/armor.png', 'feet/armour/plate/thin/walk.png')
  }
};

// 6. Shared Accent-colored Waist Sash & Cape (reused by Gi, Monk, Cloak, Back Cape!)
const sash = {
  boy: bakeMap('sash/boy', 'torso/waist/sash/male/walk.png', 'cloth', ACCENTS, clothRamp),
  girl: bakeMap('sash/girl', 'torso/waist/sash/female/walk.png', 'cloth', ACCENTS, clothRamp)
};
const cape = {
  bg: bakeMap('back/cape/bg', 'cape/solid/bg/walk.png', 'cloth', ACCENTS, clothRamp),
  fg: bakeMap('back/cape/fg', 'cape/solid/fg/walk.png', 'cloth', ACCENTS, clothRamp)
};

// 7. Tops / Outfits (Dedicated Boy & Girl pools + 3 Rival styles, ALL male/female safe!)
const tops = {
  boy: {
    jacket: bakeMap('torso/boy/jacket', 'torso/jacket/collared/male/walk/white.png', 'cloth', ACCENTS, clothRamp),
    cardigan: bakeMap('torso/boy/cardigan', 'torso/clothes/longsleeve/longsleeve2_cardigan/male/walk.png', 'cloth', ACCENTS, clothRamp),
    track: bakeMap('torso/boy/track', 'torso/clothes/shortsleeve/tshirt/male/walk.png', 'cloth', ACCENTS, clothRamp),
    longsleeve: bakeMap('torso/boy/longsleeve', 'torso/clothes/longsleeve/longsleeve2/male/walk.png', 'cloth', ACCENTS, clothRamp),
    sleeveless: bakeMap('torso/boy/sleeveless', 'torso/clothes/sleeveless/sleeveless2/male/walk.png', 'cloth', ACCENTS, clothRamp),
    brawler: bakeMap('torso/boy/brawler', 'torso/clothes/sleeveless/sleeveless1/male/walk.png', 'cloth', ACCENTS, clothRamp),
    tabard: bakeMap('torso/boy/tabard', 'torso/jacket/tabard/male/walk/white.png', 'cloth', ACCENTS, clothRamp),
    armor: bake('torso/boy/armor.png', 'torso/armour/plate/male/walk.png')
  },
  girl: {
    jacket: bakeMap('torso/girl/jacket', 'torso/clothes/longsleeve/longsleeve2_cardigan/female/walk.png', 'cloth', ACCENTS, clothRamp),
    track: bakeMap('torso/girl/track', 'torso/clothes/shortsleeve/tshirt/female/walk.png', 'cloth', ACCENTS, clothRamp),
    longsleeve: bakeMap('torso/girl/longsleeve', 'torso/clothes/longsleeve/longsleeve2/female/walk.png', 'cloth', ACCENTS, clothRamp),
    sleeveless: bakeMap('torso/girl/sleeveless', 'torso/clothes/sleeveless/sleeveless2/female/walk.png', 'cloth', ACCENTS, clothRamp),
    brawler: bakeMap('torso/girl/brawler', 'torso/clothes/sleeveless/sleeveless1/female/walk.png', 'cloth', ACCENTS, clothRamp),
    tabard: bakeMap('torso/girl/tabard', 'torso/jacket/tabard/female/walk/white.png', 'cloth', ACCENTS, clothRamp),
    armor: bake('torso/girl/armor.png', 'torso/armour/plate/female/walk.png')
  }
};

// Base undershirt for Boy's collared jacket so chest never shows bare skin
const whiteTee = {
  boy: bake('torso/boy/base_tee.png', 'torso/clothes/shortsleeve/tshirt/male/walk.png', 'cloth', SPECIAL_RAMPS.giWhite),
  girl: bake('torso/girl/base_tee.png', 'torso/clothes/shortsleeve/tshirt/female/walk.png', 'cloth', SPECIAL_RAMPS.giWhite)
};

// Outfit recipes referencing the baked maps above. Every layer carries real ULPC zPos.
const outfits = {
  boy: {
    jacket: { baseUnder: whiteTee.boy, top: tops.boy.jacket, topZ: 55, legs: 'long', shoes: 'basic', shoesZ: 15 },
    track: { top: tops.boy.track, topZ: 35, legs: 'short', shoes: 'basic', shoesZ: 15 },
    armor: { topStatic: tops.boy.armor, topZ: 60, legsStatic: pants.boy.armor, shoes: 'armor', shoesZ: 15 },
    gi: { top: tops.boy.longsleeve, topZ: 35, sash: sash.boy, sashZ: 65, legs: 'long', shoes: 'sandals', shoesZ: 15 },
    cloak: { top: tops.boy.tabard, topZ: 55, baseUnder: whiteTee.boy, cape: true, legs: 'long', shoes: 'boots', shoesZ: 25 },
    sprinter: { top: tops.boy.sleeveless, topZ: 35, legs: 'short', shoes: 'basic', shoesZ: 15 },
    lifter: { top: tops.boy.brawler, topZ: 35, legs: 'long', shoes: 'boots', shoesZ: 25 },
    monk: { top: tops.boy.longsleeve, topZ: 35, sash: sash.boy, sashZ: 65, legs: 'long', shoes: 'sandals', shoesZ: 15 }
  },
  girl: {
    jacket: { top: tops.girl.jacket, topZ: 35, legs: 'long', shoes: 'basic', shoesZ: 15 },
    track: { top: tops.girl.track, topZ: 35, legs: 'short', shoes: 'basic', shoesZ: 15 },
    armor: { topStatic: tops.girl.armor, topZ: 60, legsStatic: pants.girl.armor, shoes: 'armor', shoesZ: 15 },
    gi: { top: tops.girl.longsleeve, topZ: 35, sash: sash.girl, sashZ: 65, legs: 'long', shoes: 'sandals', shoesZ: 15 },
    cloak: { top: tops.girl.tabard, topZ: 55, baseUnder: whiteTee.girl, cape: true, legs: 'long', shoes: 'boots', shoesZ: 25 },
    sprinter: { top: tops.girl.sleeveless, topZ: 35, legs: 'short', shoes: 'basic', shoesZ: 15 },
    lifter: { top: tops.girl.brawler, topZ: 35, legs: 'long', shoes: 'boots', shoesZ: 25 },
    monk: { top: tops.girl.longsleeve, topZ: 35, sash: sash.girl, sashZ: 65, legs: 'long', shoes: 'sandals', shoesZ: 15 }
  }
};

// 8. Hats (Accent-recolored where cloth/hair)
const hat = {
  cap: { colors: bakeMap('hat/cap', 'hat/cloth/leather_cap/adult/walk/white.png', 'cloth', ACCENTS, clothRamp), zPos: 130 },
  band: { colors: bakeMap('hat/band', 'hat/headband/tied/adult/walk.png', 'cloth', ACCENTS, clothRamp), zPos: 125 },
  beanie: { colors: bakeMap('hat/beanie', 'hat/cloth/bandana/adult/walk.png', 'cloth', ACCENTS, clothRamp), zPos: 122 },
  crown: { path: bake('hat/crown.png', 'hat/formal/crown/adult/walk.png'), zPos: 130 },
  helm: {
    boy: bake('hat/helm_boy.png', 'hat/helmet/barbuta/male/walk.png'),
    girl: bake('hat/helm_girl.png', 'hat/helmet/barbuta/female/walk.png'),
    zPos: 130
  },
  ears: {
    bg: bakeMap('hat/ears/bg', 'head/ears/cat/adult/bg/walk.png', 'hair', ACCENTS, hairRamp),
    fg: bakeMap('hat/ears/fg', 'head/ears/cat/adult/fg/walk.png', 'hair', ACCENTS, hairRamp),
    bgZ: 8,
    fgZ: 130
  }
};

// 9. Eyewear / Face accessories
const eyewear = {
  round: { path: bake('face/round.png', 'facial/glasses/round/adult/walk.png'), zPos: 115 },
  shades: { path: bake('face/shades.png', 'facial/glasses/shades/adult/walk.png'), zPos: 115 },
  visor: { path: bake('face/visor.png', 'facial/glasses/sunglasses/adult/walk.png'), zPos: 115 },
  bandage: { path: bake('face/bandage.png', 'facial/patches/eyepatch2/right/adult/walk.png', 'cloth', SPECIAL_RAMPS.slateBandage), zPos: 115 }
};

// 10. Back / Neck Accessories
const back = {
  scarf: { colors: bakeMap('back/scarf', 'neck/scarf/walk.png', 'cloth', ACCENTS, clothRamp), zPos: 90 },
  pack: {
    boy: bakeMap('back/pack/boy', 'backpack/backpack/male/walk/white.png', 'cloth', ACCENTS, clothRamp),
    girl: bakeMap('back/pack/girl', 'backpack/backpack/female/walk/white.png', 'cloth', ACCENTS, clothRamp),
    zPos: 110
  },
  charm: {
    boy: bake('back/charm_boy.png', 'neck/amulet/star/male/walk.png'),
    girl: bake('back/charm_girl.png', 'neck/amulet/star/female/walk.png'),
    zPos: 81
  },
  cape: { bg: cape.bg, fg: cape.fg, bgZ: 5, fgZ: 85 },
  aura: { colors: bakeMap('back/aura', 'cape/trim/walk.png', 'brown', ACCENTS, clothRamp), zPos: 90 }
};

// 11. Unified Overworld NPCs built from the EXACT same LPC sheets
const npc = {
  professor: [
    { path: body.girl.peach.path, zPos: 10 },
    { path: shoes.girl.basic, zPos: 15 },
    { path: pants.girl.long.dusk, zPos: 20 },
    { path: bake('npc/tansy_coat.png', 'torso/clothes/longsleeve/longsleeve2_cardigan/female/walk.png', 'cloth', SPECIAL_RAMPS.labcoat), zPos: 35 },
    { path: back.scarf.colors.fern, zPos: 90 },
    { path: head.girl.peach.path, zPos: 100 },
    { path: eyes.hazel.path, zPos: 101 },
    { path: eyewear.round.path, zPos: 115 },
    { path: hair.girl.bob.chestnut[0].path, zPos: 120 }
  ],
  master: [
    { path: body.boy.bronze.path, zPos: 10 },
    { path: shoes.boy.sandals, zPos: 15 },
    { path: bake('npc/master_pants.png', 'legs/pants/male/walk.png', 'cloth', SPECIAL_RAMPS.giWhite), zPos: 20 },
    { path: bake('npc/master_gi.png', 'torso/clothes/longsleeve/longsleeve2/male/walk.png', 'cloth', SPECIAL_RAMPS.giWhite), zPos: 35 },
    { path: bake('npc/master_belt.png', 'torso/waist/sash/male/walk.png', 'cloth', SPECIAL_RAMPS.darkCoal), zPos: 65 },
    { path: head.boy.bronze.path, zPos: 100 },
    { path: eyes.slate.path, zPos: 101 },
    { path: hair.boy.part.ash[0].path, zPos: 120 }
  ],
  captain: [
    { path: body.boy.honey.path, zPos: 10 },
    { path: pants.boy.long.dusk, zPos: 20 },
    { path: shoes.boy.boots, zPos: 25 },
    { path: whiteTee.boy, zPos: 35 },
    { path: bake('npc/captain_coat.png', 'torso/jacket/frock/male/walk/white.png', 'cloth', SPECIAL_RAMPS.navyCoat), zPos: 55 },
    { path: head.boy.honey.path, zPos: 100 },
    { path: eyes.blue.path, zPos: 101 },
    { path: hair.boy.part.raven[0].path, zPos: 120 },
    { path: bake('npc/captain_hat.png', 'hat/pirate/bicorne/athwart/captain/adult/walk.png', 'brown', SPECIAL_RAMPS.navyCoat), zPos: 130 }
  ]
};

// ---------------------------------------------------------------------------
// Write manifest.json
// ---------------------------------------------------------------------------
const manifest = {
  generator: 'scripts/import_lpc_assets.mjs',
  source: 'Universal LPC Spritesheet Generator',
  cell: CELL,
  cols: 9,
  rows: 4,
  dirs: { up: 0, left: 1, down: 2, right: 3 },
  body,
  head,
  eyes,
  hair,
  pants,
  shoes,
  outfits,
  hat,
  eyewear,
  back,
  npc
};
const manifestJson = JSON.stringify(manifest, null, 2) + '\n';
fs.writeFileSync(path.join(OUT_ROOT, 'manifest.json'), manifestJson);
fs.writeFileSync(path.join(ROOT, 'src/data/lpcManifest.json'), manifestJson);

// ---------------------------------------------------------------------------
// Filter CREDITS.csv to exact imported assets and write CREDITS.txt
// ---------------------------------------------------------------------------
function parseCsvLine(line) {
  const fields = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') { cur += '"'; i++; }
      else inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      fields.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  fields.push(cur.trim());
  return fields;
}

const creditsCsv = fs.readFileSync(path.join(ULPC_ROOT, 'CREDITS.csv'), 'utf8').split(/\r?\n/);
const header = creditsCsv[0];
const matched = new Map();
const usedDirs = new Set([...usedSources].map(s => path.posix.dirname(s)));

for (let i = 1; i < creditsCsv.length; i++) {
  const line = creditsCsv[i];
  if (!line) continue;
  const cols = parseCsvLine(line);
  const file = cols[0];
  if (!file) continue;
  const fileDir = path.posix.dirname(file);
  // Match exact imported walk.png OR parent folder row if walk.png isn't listed separately
  if (usedSources.has(file) || (file.endsWith('/walk.png') && usedDirs.has(fileDir))) {
    const key = `${cols[2]}|${cols[3]}|${cols[4]}|${cols[1]}`;
    if (!matched.has(key)) matched.set(key, { files: [], notes: cols[1], authors: cols[2], licenses: cols[3], urls: cols[4] });
    matched.get(key).files.push(file);
  }
}

// Fallback: verify every usedSource has at least one matching row or directory match
const creditMatches = [...matched.values()];
const coveredFiles = new Set(creditMatches.flatMap(entry => entry.files));
const uncovered = [...usedSources].filter(s => !coveredFiles.has(s) && !creditMatches.some(e => e.files.some(f => f.startsWith(path.posix.dirname(s)))));
if (uncovered.length > 0) {
  // Try broader prefix match from CREDITS.csv
  for (const src of uncovered) {
    const parent = path.posix.dirname(src);
    const grand = path.posix.dirname(parent);
    const hit = creditsCsv.slice(1).find(line => {
      const f = parseCsvLine(line)[0];
      return f && (f.startsWith(parent + '/') || f.startsWith(grand + '/'));
    });
    if (hit) {
      const cols = parseCsvLine(hit);
      const key = `${cols[2]}|${cols[3]}|${cols[4]}|${cols[1]}`;
      if (!matched.has(key)) matched.set(key, { files: [], notes: cols[1], authors: cols[2], licenses: cols[3], urls: cols[4] });
      matched.get(key).files.push(src);
    }
  }
}

const creditsOut = [
  '# Universal LPC Spritesheet Generator — Attribution for Liftlings',
  '#',
  '# All human character sprites under public/sprites/lpc/ are derived from',
  '# real, human-drawn Liberated Pixel Cup (LPC) modular pixel art, filtered',
  `# from ${header ? 'CREDITS.csv' : 'source credits'} and color-baked offline by scripts/import_lpc_assets.mjs.`,
  '#',
  '# Please preserve this attribution notice in all distributions.',
  ''
];

for (const entry of [...matched.values()].sort((a, b) => a.files[0].localeCompare(b.files[0]))) {
  creditsOut.push(`Asset(s): ${entry.files.sort().join(', ')}`);
  creditsOut.push(`Authors:  ${entry.authors}`);
  creditsOut.push(`Licenses: ${entry.licenses}`);
  if (entry.notes) creditsOut.push(`Notes:    ${entry.notes}`);
  if (entry.urls) creditsOut.push(`URLs:     ${entry.urls}`);
  creditsOut.push('');
}

fs.writeFileSync(path.join(OUT_ROOT, 'CREDITS.txt'), creditsOut.join('\n'));

// Report summary
let totalBytes = 0;
function sumBytes(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) sumBytes(p);
    else totalBytes += fs.statSync(p).size;
  }
}
sumBytes(OUT_ROOT);
console.log(`Imported ${usedSources.size} unique ULPC source sheets -> ${writtenFiles} baked PNGs`);
console.log(`Matched ${matched.size} attribution groups -> public/sprites/lpc/CREDITS.txt`);
console.log(`Total public/sprites/lpc size: ${(totalBytes / 1024).toFixed(1)} KB (${(totalBytes / (1024 * 1024)).toFixed(2)} MB)`);
