#!/usr/bin/env node
/**
 * Offline Liftlings placeholder sprite importer (Tuxemon -> public/sprites/liftlings/).
 *
 * Strictly decoupled: Liftlings species IDs, names, types, stats, and lore live in
 * src/data/creatures.js and NEVER reference Tuxemon slugs.
 *
 * Zero runtime canvas readbacks: pre-bakes `<id>_silhouette.png` offline from the exact
 * alpha mask of `<id>_front.png` so `"???"` silhouettes use pure ctx.drawImage() / <img>.
 *
 * Usage:
 *   node scripts/import_liftlings_tuxemon.mjs [tuxemonRoot=/tmp/tuxemon]
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = process.cwd();
const TUXEMON_ROOT = process.argv[2] || '/tmp/tuxemon';
const BATTLE_DIR = path.join(TUXEMON_ROOT, 'mods/tuxemon/gfx/sprites/battle');
const ATTRIBUTIONS_PATH = path.join(TUXEMON_ROOT, 'ATTRIBUTIONS.md');
const OUT_DIR = path.join(ROOT, 'public/sprites/liftlings');
const SRC_MANIFEST = path.join(ROOT, 'src/data/liftlingsManifest.json');

// 36 unique Liftlings -> 36 unique Tuxemon placeholder slugs (100% explicitly attributed in ATTRIBUTIONS.md)
// Every entry maps a Liftlings species ID to a cohesive evolutionary placeholder & motion profile.
const CURATED = [
  // === Starter Line 1: Leaf (preserved IDs) ===
  { id: 'mossby',     slug: 'anoleaf',    attrKey: 'anoleaf',    motionProfile: 'bouncy',   element: 'Leaf' },
  { id: 'mossbell',   slug: 'gectile',    attrKey: 'gectile',    motionProfile: 'stride',   element: 'Leaf' },
  { id: 'grovecrest', slug: 'velocitile', attrKey: 'velocitile', motionProfile: 'grounded', element: 'Leaf' },

  // === Starter Line 2: Fire (preserved IDs) ===
  { id: 'cinder',     slug: 'agnite',     attrKey: 'agnite',     motionProfile: 'bouncy',   element: 'Fire' },
  { id: 'flintuff',   slug: 'agnidon',    attrKey: 'agnidon',    motionProfile: 'stride',   element: 'Fire' },
  { id: 'solram',     slug: 'agnigon',    attrKey: 'agnigon',    motionProfile: 'grounded', element: 'Fire' },

  // === Starter Line 3: Water (preserved IDs) ===
  { id: 'ripplet',    slug: 'tweesher',   attrKey: 'tweesher',   motionProfile: 'bouncy',   element: 'Water' },
  { id: 'tideroll',   slug: 'heronquak',  attrKey: 'heronquak',  motionProfile: 'stride',   element: 'Water' },
  { id: 'oceara',     slug: 'eaglace',    attrKey: 'eaglace',    motionProfile: 'float',    element: 'Water' },

  // === Wild Family 1: Daisy Lake (Water, preserved IDs) ===
  { id: 'dewkit',     slug: 'dollfin',    attrKey: 'dollfin',    motionProfile: 'float',    element: 'Water' },
  { id: 'dewmellow',  slug: 'bigfin',     attrKey: 'bigfin',     motionProfile: 'float',    element: 'Water' },

  // === Wild Family 2: Bramble Pass (Leaf, preserved IDs) ===
  { id: 'thornip',    slug: 'aardorn',    attrKey: 'aardorn',    motionProfile: 'bouncy',   element: 'Leaf' },
  { id: 'bramblet',   slug: 'aardart',    attrKey: 'arrdart',    motionProfile: 'grounded', element: 'Leaf' },

  // === Wild Family 3: Sunpool (Fire, preserved IDs) ===
  { id: 'baskit',     slug: 'merlicun',   attrKey: 'merlicun',   motionProfile: 'bouncy',   element: 'Fire' },
  { id: 'sunscutt',   slug: 'firomenis',  attrKey: 'firomenis',  motionProfile: 'stride',   element: 'Fire' },

  // === Wild Family 4: Stonefruit Hill (Stone, preserved IDs) ===
  { id: 'plumbit',    slug: 'selket',     attrKey: 'selket',     motionProfile: 'grounded', element: 'Stone' },
  { id: 'pebblord',   slug: 'selmatek',   attrKey: 'selmatek',   motionProfile: 'grounded', element: 'Stone' },

  // === Wild Family 5: Cloudberry Wood (Gale, preserved IDs) ===
  { id: 'breezow',    slug: 'flacono',    attrKey: 'falcono',    motionProfile: 'flutter',  element: 'Gale' },
  { id: 'galewing',   slug: 'corvix',     attrKey: 'corvix',     motionProfile: 'float',    element: 'Gale' },

  // === Wild Family 6: Starlit Shore (Glow, preserved IDs) ===
  { id: 'lumashell',  slug: 'cairfrey',   attrKey: 'cairfrey',   motionProfile: 'float',    element: 'Glow' },
  { id: 'lumaspire',  slug: 'possessun',  attrKey: 'possessun',  motionProfile: 'float',    element: 'Glow' },

  // === Wild Family 7: Mossdrake Line (Leaf, 3-stage) ===
  { id: 'sproutdrake', slug: 'chloragon',  attrKey: 'chloragon',  motionProfile: 'bouncy',   element: 'Leaf' },
  { id: 'fernwyrm',    slug: 'sapragon',   attrKey: 'sapragon',   motionProfile: 'stride',   element: 'Leaf' },
  { id: 'sylvancrest', slug: 'dragarbor',  attrKey: 'dragarbor',  motionProfile: 'grounded', element: 'Leaf' },

  // === Wild Family 8: Emberwing Line (Fire, 3-stage) ===
  { id: 'emberling',   slug: 'cardiling',  attrKey: 'cardiling',  motionProfile: 'flutter',  element: 'Fire' },
  { id: 'pyreplume',   slug: 'cardiwing',  attrKey: 'cardiwing',  motionProfile: 'flutter',  element: 'Fire' },
  { id: 'solarwing',   slug: 'cardinale',  attrKey: 'cardinale',  motionProfile: 'float',    element: 'Fire' },

  // === Wild Family 9: Ironscale Line (Stone, 3-stage) ===
  { id: 'rivetkit',    slug: 'wrougon',    attrKey: 'wrougon',    motionProfile: 'bouncy',   element: 'Stone' },
  { id: 'ironscale',   slug: 'allagon',    attrKey: 'allagon',    motionProfile: 'stride',   element: 'Stone' },
  { id: 'ferricrest',  slug: 'ferricran',  attrKey: 'ferricran',  motionProfile: 'grounded', element: 'Stone' },

  // === Wild Family 10: Briarkin Line (Leaf, 3-stage) ===
  { id: 'mossimp',     slug: 'lambert',    attrKey: 'lambert',    motionProfile: 'bouncy',   element: 'Leaf' },
  { id: 'briarkin',    slug: 'legko',      attrKey: 'legko',      motionProfile: 'stride',   element: 'Leaf' },
  { id: 'thornarch',   slug: 'moloch',     attrKey: 'moloch',     motionProfile: 'grounded', element: 'Leaf' },

  // === Wild Family 11: Starflutter Line (Glow, 3-stage) ===
  { id: 'duskgrub',    slug: 'vamporm',    attrKey: 'vamporm',    motionProfile: 'bouncy',   element: 'Glow' },
  { id: 'veilpupa',    slug: 'dracune',    attrKey: 'dracune',    motionProfile: 'float',    element: 'Glow' },
  { id: 'starflutter', slug: 'fluttaflap', attrKey: 'fluttaflap', motionProfile: 'flutter',  element: 'Glow' }
];

// Solid dark-ink silhouette color matching Liftlings UI ink
const SILHOUETTE_RGBA = [0x1a, 0x24, 0x36];

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let k = 0; k < 8; k++) {
      crc = (crc & 1) ? (0xedb88320 ^ (crc >>> 1)) : (crc >>> 1);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc(height * (stride + 1));
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter None
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0))
  ]);
}

function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function decodePng(filePath) {
  const buf = fs.readFileSync(filePath);
  if (buf.readUInt32BE(0) !== 0x89504e47 || buf.readUInt32BE(4) !== 0x0d0a1a0a) {
    throw new Error(`Not a valid PNG: ${filePath}`);
  }
  let pos = 8;
  let width = 0, height = 0, bitDepth = 0, colorType = 0;
  let palette = null, trns = null;
  const idats = [];
  while (pos < buf.length) {
    const length = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + length);
    pos += 12 + length;
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === 'PLTE') {
      palette = data;
    } else if (type === 'tRNS') {
      trns = data;
    } else if (type === 'IDAT') {
      idats.push(data);
    } else if (type === 'IEND') {
      break;
    }
  }
  const inflated = zlib.inflateSync(Buffer.concat(idats));
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[colorType];
  if (!channels || bitDepth !== 8) {
    throw new Error(`Unsupported PNG format (ct=${colorType}, bd=${bitDepth}) in ${filePath}`);
  }
  const bpp = channels;
  const stride = width * bpp;
  const unfilt = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y++) {
    const flt = inflated[y * (stride + 1)];
    const srcOff = y * (stride + 1) + 1;
    const dstOff = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? unfilt[dstOff + x - bpp] : 0;
      const b = y > 0 ? unfilt[dstOff - stride + x] : 0;
      const c = (y > 0 && x >= bpp) ? unfilt[dstOff - stride + x - bpp] : 0;
      const v = inflated[srcOff + x];
      if (flt === 0) unfilt[dstOff + x] = v;
      else if (flt === 1) unfilt[dstOff + x] = (v + a) & 0xff;
      else if (flt === 2) unfilt[dstOff + x] = (v + b) & 0xff;
      else if (flt === 3) unfilt[dstOff + x] = (v + ((a + b) >> 1)) & 0xff;
      else if (flt === 4) unfilt[dstOff + x] = (v + paeth(a, b, c)) & 0xff;
      else throw new Error(`Unknown PNG filter ${flt} in ${filePath}`);
    }
  }

  const rgba = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const di = i * 4;
    if (colorType === 6) {
      rgba[di] = unfilt[di];
      rgba[di + 1] = unfilt[di + 1];
      rgba[di + 2] = unfilt[di + 2];
      rgba[di + 3] = unfilt[di + 3];
    } else if (colorType === 2) {
      rgba[di] = unfilt[i * 3];
      rgba[di + 1] = unfilt[i * 3 + 1];
      rgba[di + 2] = unfilt[i * 3 + 2];
      rgba[di + 3] = 255;
    } else if (colorType === 3) {
      const idx = unfilt[i];
      rgba[di] = palette[idx * 3];
      rgba[di + 1] = palette[idx * 3 + 1];
      rgba[di + 2] = palette[idx * 3 + 2];
      rgba[di + 3] = trns && idx < trns.length ? trns[idx] : 255;
    } else if (colorType === 4) {
      const g = unfilt[i * 2];
      rgba[di] = g;
      rgba[di + 1] = g;
      rgba[di + 2] = g;
      rgba[di + 3] = unfilt[i * 2 + 1];
    } else if (colorType === 0) {
      const g = unfilt[i];
      rgba[di] = g;
      rgba[di + 1] = g;
      rgba[di + 2] = g;
      rgba[di + 3] = 255;
    }
  }
  return { width, height, rgba };
}

function cropRgba(img, sx, sy, sw, sh) {
  const out = Buffer.alloc(sw * sh * 4);
  for (let y = 0; y < sh; y++) {
    const srcRow = ((sy + y) * img.width + sx) * 4;
    img.rgba.copy(out, y * sw * 4, srcRow, srcRow + sw * 4);
  }
  return { width: sw, height: sh, rgba: out };
}

function trimAlpha(img) {
  let minX = img.width, minY = img.height, maxX = -1, maxY = -1;
  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      const a = img.rgba[(y * img.width + x) * 4 + 3];
      if (a > 0) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX) return { width: 1, height: 1, rgba: Buffer.alloc(4) };
  return cropRgba(img, minX, minY, maxX - minX + 1, maxY - minY + 1);
}

function hasOpaquePixels(img) {
  for (let i = 3; i < img.rgba.length; i += 4) {
    if (img.rgba[i] > 0) return true;
  }
  return false;
}

function bakeSilhouette(img) {
  const out = Buffer.alloc(img.rgba.length);
  for (let i = 0; i < img.rgba.length; i += 4) {
    const a = img.rgba[i + 3];
    if (a > 0) {
      out[i] = SILHOUETTE_RGBA[0];
      out[i + 1] = SILHOUETTE_RGBA[1];
      out[i + 2] = SILHOUETTE_RGBA[2];
      out[i + 3] = a >= 128 ? 255 : a;
    }
  }
  return { width: img.width, height: img.height, rgba: out };
}

function parseAttributionMap() {
  const raw = fs.readFileSync(ATTRIBUTIONS_PATH, 'utf8').replace(/\r\n/g, '\n');
  const start = raw.indexOf('### Tuxemon');
  const end = raw.indexOf('### Bubbles');
  const section = raw.slice(start, end);
  const bullets = section
    .split(/\n(?=\* )/)
    .map(b => b.replace(/^\*\s+/, '').replace(/\n+/g, ' ').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  return key => {
    const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pat = new RegExp(`["'/]${escaped}(?:["'-]|_|\\b)`, 'i');
    return bullets.find(b => pat.test(b)) || null;
  };
}

function main() {
  // Guard unique Liftling IDs and unique placeholder slugs
  const seenIds = new Set();
  const seenSlugs = new Set();
  for (const entry of CURATED) {
    if (seenIds.has(entry.id)) throw new Error(`Duplicate Liftling ID: ${entry.id}`);
    if (seenSlugs.has(entry.slug)) throw new Error(`Duplicate Tuxemon slug: ${entry.slug}`);
    seenIds.add(entry.id);
    seenSlugs.add(entry.slug);
  }

  fs.rmSync(OUT_DIR, { recursive: true, force: true });
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const findAttr = parseAttributionMap();
  const species = {};
  const creditsLines = [
    'LIFTLINGS — PLACEHOLDER CREATURE SPRITE CREDITS',
    '================================================',
    '',
    'The temporary creature sprites inside public/sprites/liftlings/ are sourced',
    'strictly as swappable placeholder art from the open-source Tuxemon project:',
    '  https://github.com/Tuxemon/Tuxemon',
    '',
    'All Liftlings species IDs, names, types, stats, movesets, evolution logic,',
    'and lore remain 100% original and decoupled from Tuxemon. Each placeholder',
    'PNG can be replaced with original Liftlings artwork with zero code changes.',
    '',
    'Per-sprite attribution extracted from Tuxemon ATTRIBUTIONS.md:',
    '--------------------------------------------------------------',
    ''
  ];

  let missingCredits = 0;
  for (const item of CURATED) {
    const sheetPath = path.join(BATTLE_DIR, `${item.slug}-sheet.png`);
    if (!fs.existsSync(sheetPath)) {
      throw new Error(`Missing Tuxemon sheet for ${item.id} (${item.slug}): ${sheetPath}`);
    }
    const sheet = decodePng(sheetPath);
    if (sheet.width !== 128 || sheet.height !== 88) {
      throw new Error(`Unexpected sheet dimensions ${sheet.width}x${sheet.height} for ${item.slug}`);
    }

    // Tuxemon 128x88 battle sheet layout:
    //   front:  (0, 0, 64, 64)
    //   back:   (64, 0, 64, 64)
    //   menu01: (0, 64, 24, 24)
    //   menu02: (24, 64, 24, 24)
    const front = trimAlpha(cropRgba(sheet, 0, 0, 64, 64));
    const back = trimAlpha(cropRgba(sheet, 64, 0, 64, 64));
    const menu1 = cropRgba(sheet, 0, 64, 24, 24);
    const menu2 = cropRgba(sheet, 24, 64, 24, 24);
    const menuStrip = Buffer.alloc(48 * 24 * 4);
    const m2 = hasOpaquePixels(menu2) ? menu2 : menu1;
    for (let y = 0; y < 24; y++) {
      menu1.rgba.copy(menuStrip, y * 48 * 4, y * 24 * 4, (y + 1) * 24 * 4);
      m2.rgba.copy(menuStrip, y * 48 * 4 + 24 * 4, y * 24 * 4, (y + 1) * 24 * 4);
    }
    const silhouette = bakeSilhouette(front);

    fs.writeFileSync(path.join(OUT_DIR, `${item.id}_front.png`), encodePng(front.width, front.height, front.rgba));
    fs.writeFileSync(path.join(OUT_DIR, `${item.id}_back.png`), encodePng(back.width, back.height, back.rgba));
    fs.writeFileSync(path.join(OUT_DIR, `${item.id}_menu.png`), encodePng(48, 24, menuStrip));
    fs.writeFileSync(path.join(OUT_DIR, `${item.id}_silhouette.png`), encodePng(silhouette.width, silhouette.height, silhouette.rgba));

    species[item.id] = {
      id: item.id,
      artSource: 'tuxemon-placeholder',
      front: `./sprites/liftlings/${item.id}_front.png`,
      back: `./sprites/liftlings/${item.id}_back.png`,
      menu: `./sprites/liftlings/${item.id}_menu.png`,
      overworld: null,
      silhouette: `./sprites/liftlings/${item.id}_silhouette.png`,
      width: front.width,
      height: front.height,
      backWidth: back.width,
      backHeight: back.height,
      anchor: { x: Math.round(front.width / 2), y: front.height },
      frames: { front: 1, back: 1, menu: 2 },
      menuFrameSize: { width: 24, height: 24 },
      motionProfile: item.motionProfile,
      element: item.element
    };

    const attr = findAttr(item.attrKey || item.slug);
    if (!attr) {
      missingCredits++;
      creditsLines.push(`${item.id} (placeholder: ${item.slug}): Attribution missing in ATTRIBUTIONS.md`);
    } else {
      creditsLines.push(`${item.id} (placeholder: ${item.slug}):`);
      creditsLines.push(`  ${attr}`);
    }
  }

  creditsLines.push('');
  creditsLines.push('License summary: Sprites are licensed by their respective artists under');
  creditsLines.push('CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/) or');
  creditsLines.push('CC BY-SA 3.0 (https://creativecommons.org/licenses/by-sa/3.0/) as noted above.');
  creditsLines.push('Adapted by cropping, trimming transparent borders, packing 2-frame menu strips,');
  creditsLines.push('and generating solid-ink silhouette masks for spoiler-free discovery UI.');
  creditsLines.push('');

  if (missingCredits > 0) {
    throw new Error(`Found ${missingCredits} placeholder(s) missing explicit attribution!`);
  }

  const manifest = {
    pack: 'liftlings-tuxemon-placeholder',
    schemaVersion: 1,
    count: Object.keys(species).length,
    defaultMotionProfile: 'bouncy',
    credits: './sprites/liftlings/CREDITS.txt',
    species
  };

  const manifestJson = JSON.stringify(manifest, null, 2) + '\n';
  fs.writeFileSync(path.join(OUT_DIR, 'manifest.json'), manifestJson);
  fs.writeFileSync(SRC_MANIFEST, manifestJson);
  fs.writeFileSync(path.join(OUT_DIR, 'CREDITS.txt'), creditsLines.join('\n'));

  console.log(`Imported ${manifest.count} unique Liftlings to ${OUT_DIR}`);
}

main();
