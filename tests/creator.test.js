import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync, existsSync } from 'node:fs';
import zlib from 'node:zlib';
import { CHARACTERS } from '../src/data/sprites.js';
import { ARCHETYPE_BY_BUILD, EYES, GEAR, HAIR, HAIR_COLORS, OUTFITS, PANTS, SKIN, ACCENTS, appearance, hairFor } from '../src/data/wardrobe.js';
import { createDefaultSave, migrateSave, SAVE_SCHEMA_VERSION } from '../src/state/schema.js';
import { mergeSaveProgress } from '../src/state/mergeSave.js';
import { createStore } from '../src/state/store.js';
import { buildProfilePayload } from '../src/net/sync.js';
import { plazaLook } from '../src/net/plaza.js';
import { renderIntro, renderCustomization } from '../src/ui/campaign.js';
import { renderTrainerCardModal } from '../src/ui/trainerCard.js';
import { readLook, updatePreview } from '../src/ui/wardrobe.js';
import { paintDoll } from '../src/world/doll.js';
import { npcFacing } from '../src/world/engine.js';
import {
  CELL, MANA_SEED_COLS, MANA_SEED_DIRS, MANA_SEED_MANIFEST, MANA_SEED_ROWS, NPC_DIRECTIONS, NPC_FILES,
  manaSeedCol, manaSeedRow, resolveManaSeedLayers
} from '../src/data/humanSprites.js';
import { actorFrame } from '../src/world/sprites.js';

function collectManifestPaths(node, out = new Set()) {
  if (!node) return out;
  if (typeof node === 'string') {
    if (node.startsWith('./sprites/mana-seed/') && node.endsWith('.png')) out.add(node);
    return out;
  }
  if (Array.isArray(node)) {
    for (const item of node) collectManifestPaths(item, out);
    return out;
  }
  if (typeof node === 'object') {
    for (const value of Object.values(node)) collectManifestPaths(value, out);
  }
  return out;
}

function decodeRgbaPng(bytes) {
  const w = bytes.readUInt32BE(16);
  const h = bytes.readUInt32BE(20);
  let off = 8;
  const idat = [];
  while (off < bytes.length) {
    const len = bytes.readUInt32BE(off);
    const type = bytes.toString('ascii', off + 4, off + 8);
    if (type === 'IDAT') idat.push(bytes.subarray(off + 8, off + 8 + len));
    off += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const px = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w * 4; x++) px[y * w * 4 + x] = raw[y * (1 + w * 4) + 1 + x];
  }
  return { w, h, px };
}

test('single panel creator starts bare, offers two gender buttons, unlocked steppers, rotation and dice', () => {
  const db = createDefaultSave();
  assert.equal(db.trainer.appearance.equipped.hat, 'none');
  assert.equal(db.trainer.appearance.equipped.back, 'none');
  for (const step of ['trainer', 'rival']) {
    const html = renderIntro({ ...db, step, line: 0, existingStarter: null });
    assert.doesNotMatch(html, /Trainer style|data-panel|name="style"|data-style|neutral/i);
    assert.match(html, /data-roll/);
    assert.match(html, /Rotate left[\s\S]*Rotate right[\s\S]*Gender/);
    for (const gender of ['boy', 'girl']) assert.ok(html.includes('name="' + step + '.gender" value="' + gender + '"'));
    for (const key of ['eyeColor', 'pantsColor', 'hairColor', 'shirtColor', 'accentColor', 'skinTone', 'hairStyle']) {
      assert.ok(html.includes('name="' + step + '.' + key + '"'));
    }
    assert.match(html, /Previous Hair[\s\S]*Next Hair/);
    if (step === 'trainer') {
      assert.match(html, /name="trainer.hat">\s*<option value="none" selected>/);
      assert.doesNotMatch(html, />Crown<|Knight Helm|Bandage|Round Glasses/);
      for (const id of ['cap', 'band', 'blush', 'shades', 'freckles', 'glasses', 'scarf', 'pack']) assert.ok(html.includes(GEAR[id].label), id);
    } else {
      assert.match(html, /name="rival.bodyType"/);
      assert.match(html, />Style<\/label>/);
      assert.match(html, /Powerhouse/);
      assert.match(html, /name="rivalName"[\s\S]*creator-name-chips[\s\S]*>Koa<[\s\S]*>Milo<[\s\S]*>Sable<[\s\S]*>Maya</);
      assert.doesNotMatch(html, /Archetype|name="archetype"/i);
      assert.doesNotMatch(html, />Build<\/label>|Broad Lifter/);
    }
  }
  const save = migrateSave({ logs: {}, pet: 0 });
  assert.doesNotMatch(renderCustomization(save), /name="trainerName"|name="nickname"|data-panel="style"|Trainer style/i);
  assert.match(renderTrainerCardModal(save), /Appearance &amp; Rival/);
});

test('short and long style IDs migrate once, keeping explicit gear and older Plaza appearances', () => {
  for (const [old, id, hair, hat] of [['trail-cap', 'cap', 'spikes', 'cap'], ['field-band', 'band', 'spikes', 'band'], ['wind-tuft', 'tuft', 'spikes', 'none']]) {
    for (const style of [old, id]) {
      const db = migrateSave({ schemaVersion: 7, logs: {}, pet: 0, trainer: { style, accent: 'plum' } });
      assert.equal(db.trainer.appearance.hairStyle, hair);
      assert.equal(db.trainer.appearance.equipped.hat, hat);
      assert.equal(db.trainer.appearance.accentColor, 'plum');
      assert.equal(plazaLook({ style }).appearance.equipped.hat, hat);
      assert.deepEqual(migrateSave(db), db);
    }
  }
  const old = { presentation: 'girl', hairStyle: 'bob', hat: 'none', eyewear: 'round', back: 'pack' };
  const save = migrateSave({ schemaVersion: 8, logs: {}, pet: 0, trainer: { style: 'cap', appearance: old } });
  assert.equal(save.trainer.appearance.gender, 'girl');
  assert.equal(save.trainer.appearance.equipped.hat, 'none');
  assert.equal(save.trainer.appearance.equipped.eyewear, 'glasses');
  assert.equal(plazaLook({ appearance: old }).appearance.equipped.eyewear, 'glasses');
  const oldBandage = { presentation: 'boy', eyewear: 'bandage' };
  assert.equal(migrateSave({ schemaVersion: 8, logs: {}, pet: 0, trainer: { appearance: oldBandage } }).trainer.appearance.equipped.eyewear, 'blush');
  assert.equal(plazaLook({ appearance: oldBandage }).appearance.equipped.eyewear, 'blush');
});

test('creator to save, rename, cloud merge and Plaza retain gender, colors and equipped gear', () => {
  const store = createStore(null);
  const fields = {
    'trainer.gender': 'girl', 'trainer.hat': 'band', 'trainer.hairStyle': 'bun', 'trainer.back': 'pack',
    'trainer.eyeColor': 'jade', 'trainer.pantsColor': 'wine', 'trainer.eyewear': 'round',
    'trainer.shirtColor': 'tide', 'trainer.accentColor': 'rose',
    'rival.gender': 'boy', 'rival.bodyType': 'lean', 'rival.eyeColor': 'blue', 'rival.pantsColor': 'pine'
  };
  const look = readLook(fields, 'trainer');
  const rival = readLook(fields, 'rival');
  assert.ok(store.updateIdentity({ appearance: look }, { archetype: ARCHETYPE_BY_BUILD[rival.bodyType], appearance: rival }, { finishIntro: true, petIdx: 2 }));
  const before = structuredClone(store.getDb());
  store.updateIdentity({ name: 'Sky' });
  const merged = mergeSaveProgress(before, store.getDb());
  assert.equal(merged.trainer.name, 'Sky');
  assert.equal(merged.trainer.appearance.gender, 'girl');
  assert.equal(merged.rival.appearance.bodyType, 'lean');
  assert.equal(merged.rival.archetype, 'sprinter');
  assert.equal(merged.rival.appearance.gender, 'boy');
  assert.deepEqual(merged.rival.appearance, rival);
  const profile = buildProfilePayload(merged, 'sky');
  assert.equal(profile.appearance.hat, 'band');
  assert.equal(profile.appearance.presentation, 'girl');
  assert.equal(profile.appearance.eyewear, 'glasses');
  assert.equal(profile.appearance.pantsColor, 'wine');
  assert.equal(profile.appearance.eyeColor, 'jade');
  assert.equal(profile.appearance.shirtColor, 'tide');
  assert.equal(profile.appearance.accentColor, 'rose');
  assert.deepEqual(appearance(plazaLook(profile).appearance), look);
});

test('legacy v9 saves and Plaza rows migrate every old cut into the correct gender pool', () => {
  const legacy = ['spikes', 'pony', 'bob', 'braids', 'waves', 'twintails', 'halfup', 'tuft', 'fade', 'bun', 'curls', 'invalid'];
  for (const gender of ['boy', 'girl']) {
    assert.equal(Object.keys(HAIR[gender]).length, 5);
    assert.equal(Object.keys(OUTFITS[gender]).length, 5);
    for (const id of legacy) {
      const raw = { presentation: gender, hairStyle: id, accentColor: 'rose', outfit: 'track' };
      const migrated = migrateSave({ logs: {}, schemaVersion: 9, trainer: { appearance: raw } });
      const remote = plazaLook({ appearance: raw }).appearance;
      const expected = hairFor(gender, id);
      assert.ok(Object.hasOwn(HAIR[gender], expected), id);
      assert.equal(migrated.schemaVersion, SAVE_SCHEMA_VERSION);
      assert.equal(migrated.trainer.appearance.hairStyle, expected);
      assert.equal(remote.hairStyle, expected);
      assert.equal(remote.outfit, 'track');
      assert.equal(remote.shirtColor, 'rose');
      assert.equal(migrated.trainer.appearance.shirtColor, 'rose');
      assert.deepEqual(migrateSave(migrated), migrated);
    }
  }
  assert.deepEqual(Object.keys(HAIR.boy).filter(id => id in HAIR.girl), []);
  assert.deepEqual(HAIR.girl, { bob: 'Bob', straight: 'Long Flowing', pony: 'High Ponytail', bun: 'Messy Bun', pixie: 'Short Pixie' });
  assert.deepEqual(HAIR.boy, { part: 'Side Part', spikes: 'Short Spikes', fade: 'Buzz Cut', fringe: 'Swept Fringe', topknot: 'Topknot' });
});

test('changing gender updates the selected cut, outfit labels and rendered body together', t => {
  class OptionStub {
    constructor(textContent, value, _, selected) { Object.assign(this, { textContent, value, selected }); }
  }
  let gender = 'boy';
  const hair = {
    name: 'trainer.hairStyle', value: 'part', nextElementSibling: {},
    replaceChildren(...options) {
      this.options = options;
      this.selectedIndex = options.findIndex(option => option.selected);
      this.value = options[this.selectedIndex].value;
      this.length = options.length;
    }
  };
  const outfit = {
    name: 'trainer.outfit', value: 'track', nextElementSibling: {}, selectedIndex: 1, length: 2,
    options: [new OptionStub('Guild Jacket', 'jacket'), new OptionStub('Track Suit', 'track')]
  };
  const model = { dataset: {} };
  const nodes = { '.fitting-model canvas': model, 'select[name$=".hairStyle"]': hair, 'select[name$=".outfit"]': outfit };
  const area = { dataset: { editor: 'trainer' }, querySelector: selector => nodes[selector],
    querySelectorAll: selector => selector === '.look-step select' ? [hair, outfit] : [] };
  const original = { Option: globalThis.Option, FormData: globalThis.FormData };
  globalThis.Option = OptionStub;
  globalThis.FormData = class {
    [Symbol.iterator]() {
      return [['trainer.gender', gender], [hair.name, hair.value], [outfit.name, outfit.value]][Symbol.iterator]();
    }
  };
  t.after(() => Object.assign(globalThis, original));
  for (const next of ['girl', 'boy']) {
    gender = next;
    updatePreview({}, { name: 'trainer.gender', value: next, closest: () => area, matches: () => false });
    assert.deepEqual(hair.options.map(option => option.value), Object.keys(HAIR[next]));
    assert.deepEqual(outfit.options.map(option => option.textContent), [OUTFITS[next].jacket, OUTFITS[next].track]);
    assert.match(hair.nextElementSibling.textContent, /^[1-5] \/ 5$/);
    const look = JSON.parse(model.dataset.look);
    assert.equal(look.gender, next);
    assert.equal(look.equipped.outfit, 'track');
    assert.ok(Object.hasOwn(HAIR[next], look.hairStyle));
  }
});

test('every Mana Seed manifest layer exists on disk as a valid 252x144 transparent PNG and CREDITS.txt is non-empty', () => {
  const publicManifest = JSON.parse(readFileSync(new URL('../public/sprites/mana-seed/manifest.json', import.meta.url), 'utf8'));
  assert.deepEqual(publicManifest, MANA_SEED_MANIFEST);
  assert.equal(CELL, 36);
  assert.equal(MANA_SEED_COLS, 7);
  assert.equal(MANA_SEED_ROWS, 4);
  assert.deepEqual(MANA_SEED_DIRS, { down: 0, up: 1, right: 2, left: 3 });

  const creditsPath = new URL('../public/sprites/mana-seed/CREDITS.txt', import.meta.url);
  assert.ok(existsSync(creditsPath));
  const credits = readFileSync(creditsPath, 'utf8');
  assert.ok(credits.length > 200, 'CREDITS.txt must contain attribution entries');
  assert.match(credits, /Seliel the Shaper/);
  assert.match(credits, /seliel-the-shaper\.itch\.io/);

  const paths = collectManifestPaths(publicManifest);
  assert.ok(paths.size >= 150);
  for (const rel of paths) {
    const fileUrl = new URL('../public/' + rel.replace(/^\.\//, ''), import.meta.url);
    assert.ok(existsSync(fileUrl), 'missing Mana Seed strip: ' + rel);
    const bytes = readFileSync(fileUrl);
    assert.equal(bytes.toString('ascii', 1, 4), 'PNG', rel);
    assert.equal(bytes.readUInt32BE(16), MANA_SEED_COLS * CELL, rel + ' width');
    assert.equal(bytes.readUInt32BE(20), MANA_SEED_ROWS * CELL, rel + ' height');
    const colorType = bytes[25];
    assert.equal(colorType, 6, rel + ' must be RGBA PNG');
  }
});

test('doll.js and humanSprites.js contain zero ctx.getImageData calls', () => {
  for (const rel of ['../src/world/doll.js', '../src/data/humanSprites.js']) {
    const src = readFileSync(new URL(rel, import.meta.url), 'utf8');
    // Strip comments so only code is checked
    const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    assert.doesNotMatch(code, /getImageData/, rel + ' must never call getImageData');
  }
});

test('all 6 steppers and all 5 color bars resolve to distinct Mana Seed layer files and zPos is strictly sorted', () => {
  const base = {
    gender: 'girl', hairStyle: 'pony', hairColor: 'midnight', eyeColor: 'hazel',
    skinTone: 'honey', outfit: 'gi', shirtColor: 'tide', pantsColor: 'denim',
    accentColor: 'tide', hat: 'cap', eyewear: 'glasses', back: 'pack'
  };
  const baseLayers = resolveManaSeedLayers(base);
  for (let i = 1; i < baseLayers.length; i++) {
    assert.ok(baseLayers[i].zPos >= baseLayers[i - 1].zPos, 'layers must be sorted by zPos');
  }
  const basePaths = new Set(baseLayers.map(l => l.path));

  const swaps = {
    skinTone: 'espresso',
    hairStyle: 'bob',
    outfit: 'jacket',
    hat: 'band',
    eyewear: 'blush',
    back: 'scarf',
    eyeColor: 'aqua',
    hairColor: 'gold',
    shirtColor: 'sun',
    pantsColor: 'wine',
    accentColor: 'mint'
  };
  for (const [key, val] of Object.entries(swaps)) {
    const swapped = resolveManaSeedLayers({ ...base, [key]: val });
    const diff = swapped.filter(l => !basePaths.has(l.path));
    assert.ok(diff.length >= 1, key + ' swap must select distinct Mana Seed PNG(s)');
  }

  // Every swatch in every palette maps to an existing manifest entry
  for (const gender of ['boy', 'girl']) {
    for (const skinTone of Object.keys(SKIN)) assert.ok(resolveManaSeedLayers({ gender, skinTone }).length >= 5);
    for (const eyeColor of Object.keys(EYES)) assert.ok(resolveManaSeedLayers({ gender, eyeColor }).length >= 5);
    for (const hairStyle of Object.keys(HAIR[gender])) {
      for (const hairColor of Object.keys(HAIR_COLORS)) {
        assert.ok(resolveManaSeedLayers({ gender, hairStyle, hairColor }).some(l => l.kind === 'hair'));
      }
    }
    for (const outfit of Object.keys(OUTFITS[gender])) {
      for (const shirtColor of Object.keys(ACCENTS)) {
        for (const pantsColor of Object.keys(PANTS)) {
          assert.ok(resolveManaSeedLayers({ gender, outfit, shirtColor, pantsColor }).length >= 5);
        }
      }
    }
  }
  // High Ponytail includes both bg (z=4), fg (z=40), and Acc. Color hair tie (z=42)
  const ponyLayers = resolveManaSeedLayers({ gender: 'girl', hairStyle: 'pony', accentColor: 'rose' });
  assert.ok(ponyLayers.some(l => l.zPos === 4 && l.kind === 'bg'));
  assert.ok(ponyLayers.some(l => l.zPos === 40 && l.kind === 'hair'));
  assert.ok(ponyLayers.some(l => l.zPos === 42 && l.kind === 'hairTie'));
  // Every Rival style resolves distinct Shirt/Pants/Acc. Color layers
  for (const role of ['sprinter', 'lifter', 'monk']) {
    const rBase = resolveManaSeedLayers({ gender: 'boy', shirtColor: 'fern', pantsColor: 'coal', accentColor: 'ember' }, role);
    const rPaths = new Set(rBase.map(l => l.path));
    for (const swap of [{ shirtColor: 'sky' }, { pantsColor: 'sand' }, { accentColor: 'sun' }]) {
      const rNext = resolveManaSeedLayers({ gender: 'boy', shirtColor: 'fern', pantsColor: 'coal', accentColor: 'ember', ...swap }, role);
      assert.ok(rNext.some(l => !rPaths.has(l.path)), role + ' must respond to ' + Object.keys(swap)[0]);
    }
  }
});

test('Face overlays draw at z=45 above bangs on Front/Left/Right and hide on Back', () => {
  for (const id of ['blush', 'freckles', 'shades', 'glasses']) {
    assert.equal(MANA_SEED_MANIFEST.eyewear[id].zPos, 45, id + ' must draw above bangs at z=45');
    const bytes = readFileSync(new URL('../public/sprites/mana-seed/eyewear/' + id + '.png', import.meta.url));
    const { w, px } = decodeRgbaPng(bytes);
    const opaqueInRow = dir => {
      const row = MANA_SEED_DIRS[dir];
      let count = 0;
      for (let y = row * CELL; y < (row + 1) * CELL; y++) {
        for (let x = 0; x < w; x++) if (px[(y * w + x) * 4 + 3] > 0) count++;
      }
      return count;
    };
    assert.ok(opaqueInRow('down') > 0, id + ' must render on Front');
    assert.ok(opaqueInRow('left') > 0, id + ' must render on Left');
    assert.ok(opaqueInRow('right') > 0, id + ' must render on Right');
    assert.equal(opaqueInRow('up'), 0, id + ' must be hidden on Back');
  }
  assert.equal(MANA_SEED_MANIFEST.eyewear.round, undefined);
  assert.equal(MANA_SEED_MANIFEST.eyewear.bandage, undefined);
});

test('legacy liftlings.v1 saves with unknown keys fall back safely to valid Mana Seed layers', () => {
  const garbage = {
    gender: 'alien', hairStyle: 'nonexistent', hairColor: 'neon',
    skinTone: 'rainbow', eyeColor: 'laser', outfit: 'spacesuit',
    shirtColor: 'gold', pantsColor: 'chrome', accentColor: 'void',
    hat: 'jetpack', eyewear: 'scouter', back: 'wings'
  };
  const layers = resolveManaSeedLayers(garbage);
  assert.ok(layers.length >= 5);
  for (const layer of layers) {
    assert.ok(existsSync(new URL('../public/' + layer.path.replace(/^\.\//, ''), import.meta.url)), layer.path);
  }
});

test('directions map directly to Mana Seed rows without horizontal mirroring and walk cycles cols 1-6', () => {
  assert.equal(manaSeedRow('down'), 0);
  assert.equal(manaSeedRow('up'), 1);
  assert.equal(manaSeedRow('right'), 2);
  assert.equal(manaSeedRow('left'), 3);
  assert.equal(manaSeedCol(0), 0);
  for (let s = 1; s <= 6; s++) assert.equal(manaSeedCol(s), s);
  assert.equal(manaSeedCol(7), 1);

  for (const actor of Object.values(CHARACTERS)) {
    for (const dir of NPC_DIRECTIONS) {
      assert.equal(actor.facing[dir].flip, false, actor.id + ' ' + dir + ' must not mirror');
      assert.equal(actor.facing[dir].y, MANA_SEED_DIRS[dir] * CELL);
    }
  }
});

test('Trainer, Rival and NPC frames render via pure drawImage without getImageData or partial caching', t => {
  const original = globalThis.Image;
  const loaded = new Map();
  let isComplete = true;
  globalThis.Image = class {
    constructor() {
      this._src = '';
    }
    set src(v) { this._src = v; loaded.set(v, this); }
    get src() { return this._src; }
    get complete() { return isComplete; }
    get naturalWidth() { return isComplete ? MANA_SEED_COLS * CELL : 0; }
    addEventListener() {}
  };
  t.after(() => {
    if (original === undefined) delete globalThis.Image;
    else globalThis.Image = original;
  });

  // First test incomplete image never caches
  isComplete = false;
  const incompleteActor = { ...CHARACTERS['cap-fern'], look: { gender: 'boy', hairStyle: 'spikes' } };
  const dummyCtx = {
    getImageData() { assert.fail('must never call getImageData'); },
    clearRect() {},
    drawImage() { assert.fail('must not draw incomplete layers'); }
  };
  assert.equal(paintDoll(dummyCtx, incompleteActor, 'down', 0), false);
  let cachedCount = 0;
  const noCacheAtlas = (key, w, h, paint) => {
    const res = paint(dummyCtx);
    if (res !== false) cachedCount++;
    return res === false ? null : {};
  };
  assert.equal(actorFrame(noCacheAtlas, incompleteActor, 'down', 0), null);
  assert.equal(cachedCount, 0);

  // Now verify all loaded characters render pure drawImage calls
  isComplete = true;
  const roles = ['cap-fern', ...Object.values(ARCHETYPE_BY_BUILD)];
  const people = Object.entries(HAIR).flatMap(([gender, cuts]) => Object.keys(cuts).flatMap(hairStyle =>
    roles.map(id => ({ ...CHARACTERS[id], look: { gender, hairStyle } }))));
  people.push(...Object.keys(NPC_FILES).map(id => CHARACTERS[id]));

  for (const actor of people) {
    for (const dir of NPC_DIRECTIONS) {
      for (const step of [0, 1, 4, 6]) {
        const draws = [];
        const ctx = {
          getImageData() { assert.fail('Human sprites must never call getImageData'); },
          clearRect() {},
          drawImage(image, sx, sy, sw, sh, dx, dy, dw, dh) {
            draws.push({ src: image.src, sx, sy, sw, sh, dx, dy, dw, dh });
          }
        };
        assert.equal(paintDoll(ctx, actor, dir, step), true);
        assert.equal(ctx.imageSmoothingEnabled, false);
        assert.ok(draws.length >= 5, actor.id + ' ' + dir);
        for (const d of draws) {
          assert.equal(d.sx, manaSeedCol(step) * CELL);
          assert.equal(d.sy, manaSeedRow(dir) * CELL);
          assert.equal(d.sw, CELL);
          assert.equal(d.sh, CELL);
          assert.equal(d.dw, CELL);
          assert.equal(d.dh, CELL);
        }
      }
    }
  }
});

test('all 4 relative player to NPC tile positions face directly toward the player', () => {
  const npc = { x: 7, y: 5 };
  assert.equal(npcFacing(npc, { x: 8, y: 5 }), 'right');
  assert.equal(npcFacing(npc, { x: 6, y: 5 }), 'left');
  assert.equal(npcFacing(npc, { x: 7, y: 6 }), 'down');
  assert.equal(npcFacing(npc, { x: 7, y: 4 }), 'up');
  assert.equal(npcFacing(npc, { x: 10, y: 5 }, true), 'right');
  assert.equal(npcFacing(npc, { x: 4, y: 5 }, true), 'left');
  assert.equal(npcFacing(npc, { x: 7, y: 8 }, true), 'down');
  assert.equal(npcFacing(npc, { x: 7, y: 2 }, true), 'up');
});
