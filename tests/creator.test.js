import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { CHARACTERS } from '../src/data/sprites.js';
import { ARCHETYPE_BY_BUILD, EYES, GEAR, HAIR, OUTFITS, appearance, hairFor } from '../src/data/wardrobe.js';
import { createDefaultSave, migrateSave, SAVE_SCHEMA_VERSION } from '../src/state/schema.js';
import { mergeSaveProgress } from '../src/state/mergeSave.js';
import { createStore } from '../src/state/store.js';
import { buildProfilePayload } from '../src/net/sync.js';
import { plazaLook } from '../src/net/plaza.js';
import { renderIntro, renderCustomization } from '../src/ui/campaign.js';
import { renderTrainerCardModal } from '../src/ui/trainerCard.js';
import { readLook, updatePreview } from '../src/ui/wardrobe.js';
import { humanLayer, paintDoll } from '../src/world/doll.js';
import {
  CELL, HUMAN_SHEET, LAYER_COLUMNS, NPC_FILES, NPC_DIRECTIONS, TOKENS, TOKEN_GROUPS, TOKEN_KEYS,
  compositeDoll, rgb
} from '../src/data/humanSprites.js';
import { actorFrame } from '../src/world/sprites.js';
import compiledLayers from '../src/data/humanLayers.json' with { type: 'json' };

test('single panel creator starts bare, offers two gender buttons, unlocked steppers, rotation and dice', () => {
  const db = createDefaultSave();
  assert.equal(db.trainer.appearance.equipped.hat, 'none');
  assert.equal(db.trainer.appearance.equipped.back, 'none');
  for (const step of ['trainer','rival']) {
    const html = renderIntro({ ...db, step, line: 0, existingStarter: null });
    assert.doesNotMatch(html, /Trainer style|data-panel|name="style"|data-style|neutral/i);
    assert.match(html, /data-roll/);
    assert.match(html, /Rotate left[\s\S]*Rotate right[\s\S]*Gender/);
    for (const gender of ['boy','girl']) assert.ok(html.includes('name="' + step + '.gender" value="' + gender + '"'));
    for (const key of ['eyeColor','pantsColor','hairColor','shirtColor','accentColor','skinTone','hairStyle']) {
      assert.ok(html.includes('name="' + step + '.' + key + '"'));
    }
    assert.match(html, /Previous Hair[\s\S]*Next Hair/);
    if (step === 'trainer') {
      assert.match(html, /name="trainer.hat">\s*<option value="none" selected>/);
      assert.doesNotMatch(html, />Crown<|Knight Helm/);
      for (const id of ['cap','band','round','bandage','scarf','pack']) assert.ok(html.includes(GEAR[id].label));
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
  for (const [old, id, hair, hat] of [['trail-cap','cap','spikes','cap'],['field-band','band','spikes','band'],['wind-tuft','tuft','spikes','none']]) {
    for (const style of [old,id]) {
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
  assert.equal(plazaLook({ appearance: old }).appearance.equipped.eyewear, 'round');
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
  assert.equal(profile.appearance.pantsColor, 'wine');
  assert.equal(profile.appearance.eyeColor, 'jade');
  assert.equal(profile.appearance.shirtColor, 'tide');
  assert.equal(profile.appearance.accentColor, 'rose');
  assert.deepEqual(appearance(plazaLook(profile).appearance), look);
});

test('legacy v9 saves and Plaza rows migrate every old cut into the correct gender pool', () => {
  const legacy = ['spikes', 'pony', 'bob', 'braids', 'waves', 'twintails', 'halfup', 'tuft', 'fade', 'bun', 'curls', 'invalid'];
  for (const gender of ['boy', 'girl']) {
    assert.equal(Object.keys(HAIR[gender]).length, 3);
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
  assert.deepEqual(HAIR.girl, { straight: 'Long Straight', bob: 'Bob', pony: 'Ponytail' });
  assert.deepEqual(HAIR.boy, { spikes: 'Short Spikes', part: 'Side Part', fade: 'Buzz Cut' });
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
    assert.match(hair.nextElementSibling.textContent, /^[1-3] \/ 3$/);
    const look = JSON.parse(model.dataset.look);
    assert.equal(look.gender, next);
    assert.equal(look.equipped.outfit, 'track');
    assert.ok(Object.hasOwn(HAIR[next], look.hairStyle));
  }
});

function readIndexed(src) {
  const bytes = readFileSync(new URL('../public/' + src, import.meta.url));
  assert.equal(bytes.toString('ascii', 1, 4), 'PNG');
  const width = bytes.readUInt32BE(16), height = bytes.readUInt32BE(20);
  assert.equal(width % CELL, 0);
  assert.equal(height % CELL, 0);
  assert.equal(bytes[24], 8);
  assert.equal(bytes[25], 3);
  assert.equal(bytes[28], 0);
  const chunks = new Map();
  for (let start = 8; start < bytes.length;) {
    const length = bytes.readUInt32BE(start);
    chunks.set(bytes.toString('ascii', start + 4, start + 8), bytes.subarray(start + 8, start + 8 + length));
    start += length + 12;
  }
  assert.deepEqual([...chunks.get('tRNS')], [0]);
  const decoded = inflateSync(chunks.get('IDAT'));
  const frame = (col, row) => Buffer.concat(Array.from({ length: CELL }, (_, y) => {
    const start = (row * CELL + y) * (width + 1);
    assert.equal(decoded[start], 0);
    return decoded.subarray(start + 1 + col * CELL, start + 1 + (col + 1) * CELL);
  }));
  return { width, height, frame, colors: chunks.get('PLTE') };
}

const atlas = readIndexed(HUMAN_SHEET);
const layers = Object.fromEntries(Object.keys(compiledLayers).map((id, index) =>
  [id, atlas.frame(index % LAYER_COLUMNS, Math.floor(index / LAYER_COLUMNS))]));
const lookup = id => layers[id];
const tokens = (raw, dir, step = 0, archetype) =>
  compositeDoll(lookup, appearance(raw, { archetype }), archetype, dir, step);

function rendered(raw, dir) {
  const actor = { ...CHARACTERS['cap-fern'], look: raw };
  let result;
  const ctx = {
    createImageData: (width, height) => ({ data: new Uint8ClampedArray(width * height * 4) }),
    putImageData: ({ data }) => { result = data; }
  };
  paintDoll(ctx, actor, dir, 0);
  assert.equal(ctx.imageSmoothingEnabled, false);
  return result;
}

const row = (pixels, y) => pixels.slice(y * CELL, (y + 1) * CELL);
function width(pixels, y) {
  const scanline = row(pixels, y);
  return scanline.findLastIndex(Boolean) - scanline.findIndex(Boolean) + 1;
}
const glyphs = pixels => Array.from(pixels, value => TOKENS[value]).join('');

test('indexed PNG cells are grid aligned, populated, and use a distinct key for every material token', () => {
  assert.deepEqual([...atlas.colors], TOKEN_KEYS.flatMap(rgb));
  assert.equal(new Set(TOKEN_KEYS).size, TOKENS.length);
  assert.equal(atlas.width, LAYER_COLUMNS * CELL);
  assert.equal(atlas.height, Math.ceil(Object.keys(layers).length / LAYER_COLUMNS) * CELL);
  for (const [id, frame] of Object.entries(layers)) {
    assert.ok(frame.some(Boolean), id);
    assert.ok(frame.every(value => value < TOKENS.length), id);
    assert.deepEqual(humanLayer(id), new Uint8Array(frame), id);
  }
  for (const [id, src] of Object.entries(NPC_FILES)) {
    const sheet = readIndexed(src);
    assert.equal(sheet.width, CELL * 3);
    assert.equal(sheet.height, CELL * 4);
    for (const [index, dir] of NPC_DIRECTIONS.entries()) {
      const steps = [0, 1, 2].map(step => sheet.frame(step, index));
      assert.equal(new Set(steps.map(glyphs)).size, 3, id + dir);
      assert.ok(steps.every(frame => frame.some(Boolean)), id + dir);
    }
  }
});

test('each of the six controls recolors only pixels in its own group, even after channels share display colors', () => {
  const raw = { gender: 'girl', hairStyle: 'pony', hairColor: 'midnight', eyeColor: 'hazel', skinTone: 'honey',
    shirtColor: 'tide', accentColor: 'tide', pantsColor: 'denim', back: 'pack', hat: 'none' };
  const choices = { skinTone: 'espresso', eyeColor: 'aqua', hairColor: 'gold',
    shirtColor: 'sun', pantsColor: 'wine', accentColor: 'mint' };
  assert.ok(EYES[choices.eyeColor]);
  for (const dir of ['down', 'left', 'right', 'up']) {
    const mask = tokens(raw, dir);
    const base = rendered(raw, dir);
    for (const [key, value] of Object.entries(choices)) {
      const swapped = rendered({ ...raw, [key]: value }, dir);
      let changed = 0;
      for (const [i, token] of mask.entries()) {
        const changedPixel = base.subarray(i * 4, i * 4 + 4).some((component, offset) => component !== swapped[i * 4 + offset]);
        assert.equal(changedPixel, TOKEN_GROUPS[key].includes(TOKENS[token]), [dir, key, TOKENS[token], i].join(' '));
        changed += Number(changedPixel);
      }
      assert.ok(changed || dir === 'up' && ['eyeColor', 'skinTone'].includes(key), dir + key);
    }
  }
});

test('Bandage changes Front and Left cheeks only and Right is a true mirror of the unbandaged Left', () => {
  for (const gender of ['boy', 'girl']) for (const hairStyle of Object.keys(HAIR[gender])) {
    for (const dir of NPC_DIRECTIONS) for (const step of [0, 1, 2]) {
      const look = { gender, hairStyle, hat: 'none', back: 'none' };
      const bare = tokens(look, dir, step);
      const bandaged = tokens({ ...look, eyewear: 'bandage' }, dir, step);
      const differs = bare.some((pixel, i) => pixel !== bandaged[i]);
      assert.equal(differs, ['down', 'left'].includes(dir));
      if (dir === 'right') {
        const left = tokens(look, 'left', step);
        assert.deepEqual(bare, Uint8Array.from(left, (_, i) => row(left, Math.floor(i / CELL))[31 - i % CELL]));
        const irisLeft = row(left, 13).indexOf(TOKENS.indexOf('E'));
        if (irisLeft >= 0) assert.ok(irisLeft < CELL / 2, 'the profile eye is on the left side');
      }
    }
  }
});

test('all uniforms and Rival styles have three grounded steps and compact side torsos', () => {
  for (const gender of ['boy', 'girl']) for (const id of [...Object.keys(OUTFITS[gender]), ...Object.values(ARCHETYPE_BY_BUILD)]) {
    const archetype = Object.values(ARCHETYPE_BY_BUILD).includes(id) ? id : undefined;
    const look = { gender, outfit: id, hairStyle: gender === 'boy' ? 'fade' : 'pony', hat: 'none', back: 'none' };
    const front = tokens(look, 'down', 0, archetype);
    const side = tokens(look, 'left', 0, archetype);
    assert.ok(width(side, 22) >= 7 && width(side, 22) <= 12, id + gender);
    assert.ok(width(side, 22) <= width(front, 22), id + gender);
    for (const dir of NPC_DIRECTIONS) {
      const steps = [0, 1, 2].map(step => tokens(look, dir, step, archetype));
      assert.equal(new Set(steps.map(glyphs)).size, 3, dir + id + gender);
      for (const frame of steps) {
        assert.ok(row(frame, 30).some(Boolean), dir + id);
        assert.ok(!row(frame, 31).some(Boolean), dir + id);
      }
    }
  }
});

test('Powerhouse shoulder outline, Bob ear coverage and Buzz Cut collar stay intact', () => {
  const boy = tokens({ gender: 'boy', hairStyle: 'fade' }, 'down', 0, 'lifter');
  const girl = tokens({ gender: 'girl', hairStyle: 'pony' }, 'down', 0, 'lifter');
  assert.ok(width(girl, 21) < width(boy, 21));
  assert.equal(glyphs(row(boy, 20)).replaceAll('.', ''), 'KKSSTTttssKK');
  assert.equal(glyphs(row(boy, 21)).replaceAll('.', ''), 'KSSSKtttuKsssK');
  const bob = tokens({ gender: 'girl', hairStyle: 'bob' }, 'left');
  const pony = tokens({ gender: 'girl', hairStyle: 'pony' }, 'left');
  assert.match(glyphs(row(bob, 13).slice(16, 22)), /^[HhmK]+$/);
  assert.match(glyphs(row(pony, 13).slice(16, 21)), /[Ssd]/);
  const buzz = tokens({ hairStyle: 'fade', hat: 'none' }, 'up');
  for (const y of [16, 17, 18, 19]) assert.ok(row(buzz, y).slice(14, 18).every(Boolean));
});

test('Professor Tansy’s lab coat and green scarf share a centered, connected neck', () => {
  const sheet = readIndexed(NPC_FILES.professor);
  const front = sheet.frame(0, 0);
  assert.equal(glyphs(row(front, 18)).slice(14, 18), 'KsdK');
  assert.equal(glyphs(row(front, 19)).slice(14, 18), 'AAav');
  const green = front[19 * CELL + 15] * 3;
  assert.ok(sheet.colors[green + 1] > sheet.colors[green] + 20);
  assert.equal(glyphs(row(front, 20)).slice(12, 14), 'WW');
});

test('Trainer, Rival and NPC frames render without canvas readbacks in any direction or pose', t => {
  const original = globalThis.Image;
  globalThis.Image = class { complete = true; naturalWidth = 96; };
  t.after(() => {
    if (original === undefined) delete globalThis.Image;
    else globalThis.Image = original;
  });
  const roles = ['cap-fern', ...Object.values(ARCHETYPE_BY_BUILD)];
  const people = Object.entries(HAIR).flatMap(([gender, cuts]) => Object.keys(cuts).flatMap(hairStyle =>
    roles.map(id => ({ ...CHARACTERS[id], look: { gender, hairStyle } }))));
  people.push(...Object.keys(NPC_FILES).map(id => CHARACTERS[id]));

  for (const actor of people) for (const dir of NPC_DIRECTIONS) for (const step of [0, 1, 2]) {
    let painted = false;
    const atlas = (_, width, height, paint) => {
      assert.equal(width, CELL);
      assert.equal(height, CELL);
      paint({
        getImageData() { assert.fail('Human sprites must never read pixels back from a canvas'); },
        createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
        putImageData({ data }) {
          painted = data.some((byte, index) => index % 4 === 3 && byte === 255);
        },
        drawImage(image, x, y) {
          assert.ok(actor.npc);
          assert.equal(image.src, NPC_FILES[actor.id]);
          assert.equal(x, step * CELL);
          assert.equal(y, NPC_DIRECTIONS.indexOf(dir) * CELL);
          painted = true;
        }
      });
    };
    actorFrame(atlas, actor, dir, step);
    assert.ok(painted, [actor.id, dir, step].join(' '));
  }
});

test('a missing layer or invalid token leaves valid layers visible', () => {
  const look = appearance({ hat: 'none', back: 'none' });
  const base = humanLayer('legs/down/idle');
  const head = humanLayer('head/spikes/down');
  const protectedPixel = base.findIndex(Boolean);
  const corrupt = head.slice();
  corrupt[protectedPixel] = 255;
  const pixels = compositeDoll(id => {
    if (id === 'head/spikes/down') return corrupt;
    if (id === 'legs/down/idle') return base;
    return undefined; // Missing uniform
  }, look, undefined, 'down');
  assert.equal(pixels[protectedPixel], base[protectedPixel]);
  const headPixel = head.findIndex(Boolean);
  assert.equal(pixels[headPixel], head[headPixel]);
});
