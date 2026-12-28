import assert from 'node:assert/strict';
import test from 'node:test';
import { CHARACTERS } from '../src/data/sprites.js';
import { EYES, GEAR, HAIR, SKIN, appearance } from '../src/data/wardrobe.js';
import { createDefaultSave, migrateSave } from '../src/state/schema.js';
import { mergeSaveProgress } from '../src/state/mergeSave.js';
import { createStore } from '../src/state/store.js';
import { buildProfilePayload } from '../src/net/sync.js';
import { plazaLook } from '../src/net/plaza.js';
import { renderIntro, renderCustomization } from '../src/ui/campaign.js';
import { renderTrainerCardModal } from '../src/ui/trainerCard.js';
import { readLook } from '../src/ui/wardrobe.js';
import { paintDoll } from '../src/world/doll.js';
import { dressed } from '../src/world/sprites.js';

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
    for (const key of ['eyeColor','pantsColor','hairColor','accentColor','skinTone','hairStyle']) {
      assert.ok(html.includes('name="' + step + '.' + key + '"'));
    }
    assert.match(html, /Previous Hair[\s\S]*Next Hair/);
    if (step === 'trainer') {
      assert.match(html, /name="trainer.hat">\s*<option value="none" selected>/);
      assert.doesNotMatch(html, /Champion Crown|Knight Helm/);
      for (const id of ['cap','band','round','bandage','scarf','pack']) assert.ok(html.includes(GEAR[id].label));
    } else assert.match(html, /name="rival.bodyType"/);
  }
  const save = migrateSave({ logs: {}, pet: 0 });
  assert.doesNotMatch(renderCustomization(save), /name="trainerName"|name="nickname"|data-panel="style"|Trainer style/i);
  assert.match(renderTrainerCardModal(save), /Appearance &amp; Rival/);
});

test('short and long style IDs migrate once, keeping explicit gear and older Plaza appearances', () => {
  for (const [old, id, hair, hat] of [['trail-cap','cap','spikes','cap'],['field-band','band','spikes','band'],['wind-tuft','tuft','tuft','none']]) {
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
    'rival.gender': 'boy', 'rival.bodyType': 'lean', 'rival.eyeColor': 'blue', 'rival.pantsColor': 'pine',
    archetype: 'monk'
  };
  const look = readLook(fields, 'trainer');
  const rival = readLook(fields, 'rival');
  assert.ok(store.updateIdentity({ appearance: look }, { archetype: 'monk', appearance: rival }, { finishIntro: true, petIdx: 2 }));
  const before = structuredClone(store.getDb());
  store.updateIdentity({ name: 'Sky' });
  const merged = mergeSaveProgress(before, store.getDb());
  assert.equal(merged.trainer.name, 'Sky');
  assert.equal(merged.trainer.appearance.gender, 'girl');
  assert.equal(merged.rival.appearance.bodyType, 'lean');
  assert.equal(merged.rival.appearance.gender, 'boy');
  assert.deepEqual(merged.rival.appearance, rival);
  const profile = buildProfilePayload(merged, 'sky');
  assert.equal(profile.appearance.hat, 'band');
  assert.equal(profile.appearance.presentation, 'girl');
  assert.equal(profile.appearance.pantsColor, 'wine');
  assert.equal(profile.appearance.eyeColor, 'jade');
  assert.deepEqual(appearance(plazaLook(profile).appearance), look);
});

// Exercise the real compositor on a lossless integer grid, without a DOM.
function pixels(raw, dir = 'down', pose = 0, step = 0, archetype) {
  const data = Array(4096).fill('');
  const ctx = {
    fillRect(x,y,w,h) {
      if (![x,y,w,h].every(Number.isInteger) || x < 0 || y < 0 || x+w > 64 || y+h > 64) throw Error('Out of bounds');
      for (let j = y; j < y+h; j++) data.fill(this.fillStyle, 64*j + x, 64*j + x + w);
    }
  };
  const look = appearance(raw, { archetype });
  paintDoll(ctx, dressed(CHARACTERS[archetype || 'cap-fern'], look), dir, pose, step);
  return data;
}

const directions = ['down','right','up','left'];

test('both eyes stay centered with matching upper-left highlights under every fringe and hat', () => {
  const hats = ['none', ...Object.keys(GEAR).filter(id => GEAR[id].slot === 'hat')];
  for (const gender of ['boy','girl']) for (const [index, hairStyle] of Object.keys(HAIR).entries()) {
    const eyeColor = Object.keys(EYES)[index % Object.keys(EYES).length];
    for (const hat of hats) for (const eyewear of ['none','round']) {
      const label = [gender,hairStyle,hat,eyewear].join(' ');
      const frame = pixels({ gender, hairStyle, hat, eyewear, eyeColor });
      for (const x of [26,37]) {
        const top = gender === 'girl' ? 22 : 23;
        assert.equal(frame[top*64+x-1], '#ffffff', label);
        assert.equal(frame[top*64+x], '#230f1c', label);
        const row = 26*64+x;
        assert.deepEqual(frame.slice(row-3,row+4), [
          '#fffdf7', EYES[eyeColor], EYES[eyeColor], '#230f1c', EYES[eyeColor], EYES[eyeColor], '#fffdf7'
        ], label);
      }
    }
  }
});

test('Espresso Rival looks forward in profile and blinks without losing the glasses-free front gaze', () => {
  const look = { skinTone: 'espresso', hairStyle: 'fade', bodyType: 'lean', eyeColor: 'rose' };
  for (const role of ['sprinter','lifter','monk']) {
    for (const [dir,centers] of [['down',[26,37]],['left',[23]],['right',[40]]]) {
      for (const [pose,step] of [[0,0],[1,0],[0,1],[0,2]]) {
        const frame = pixels(look,dir,pose,step,role);
        const y = pose || step ? 25 : 26;
        for (const x of centers) {
          assert.equal(frame[y*64+x], '#230f1c');
          assert.equal(frame[y*64+x-1], EYES.rose);
          assert.equal(frame[y*64+x+1], EYES.rose);
        }
      }
      assert.ok(!pixels(look,dir,2,0,role).includes(EYES.rose));
    }
  }
});

test('Trail Cap has a solid brim and keeps its insignia when changing uniforms', () => {
  const look = { hat: 'cap', hairStyle: 'spikes' };
  const front = pixels(look);
  for (const y of [16,17]) assert.ok(front.slice(64*y+25,64*y+39).every(Boolean));
  for (const dir of directions) {
    const cap = pixels(look,dir).slice(0,64*24);
    for (const outfit of ['track','armor','gi','cloak']) {
      assert.deepEqual(pixels({ ...look, outfit },dir).slice(0,64*24),cap);
    }
  }
});

test('upper hat pixels stay identical for every cut and color across all four directions, blinks, idle and steps', () => {
  for (const hat of ['cap','beanie','helm','crown','ears']) {
    for (const dir of directions) for (const [pose,step] of [[0,0],[1,0],[2,0],[0,1],[0,2]]) {
      const end = 64 * (18 - Number(Boolean(step || pose === 1)));
      const cap = pixels({ hat, hairStyle: 'fade' },dir,pose,step).slice(0,end);
      assert.ok(cap.some(Boolean));
      for (const hairStyle of Object.keys(HAIR)) {
        const frame = pixels({ hat, hairStyle, hairColor: 'lagoon' },dir,pose,step);
        assert.deepEqual(frame.slice(0,end),cap, [hat,dir,hairStyle,pose,step].join(' '));
      }
    }
  }
});

test('Field Band is forehead-only and Round Glasses preserve iris and white pixels on every skin tone', () => {
  for (const gender of ['boy','girl']) for (const skinTone of Object.keys(SKIN)) {
    const look = { gender, skinTone, hairStyle: 'bun', eyeColor: 'jade' };
    const base = pixels(look);
    const band = pixels({ ...look, hat: 'band' });
    assert.deepEqual(base.slice(0,16*64), band.slice(0,16*64));
    assert.deepEqual(base.slice(21*64), band.slice(21*64));
    assert.notDeepEqual(base,band);
    for (const dir of ['down','left','right']) {
      const bare = pixels(look,dir);
      const glasses = pixels({ ...look, eyewear: 'round' },dir);
      for (const color of [EYES.jade,'#fffdf7']) {
        const indices = bare.flatMap((c,i) => c === color ? [i] : []);
        assert.ok(indices.length > 0);
        for (const i of indices) assert.equal(glasses[i],color);
      }
    }
  }
});

test('Boy and Girl have distinct faces and shoulder contours with identical hair, on both Trainer and Rival', () => {
  for (const role of [undefined,'sprinter','lifter','monk']) {
    const frame = gender => pixels({ gender, hairStyle: 'fade', bodyType: 'balanced' },'down',0,0,role);
    const girl = frame('girl'), boy = frame('boy');
    assert.notDeepEqual(girl.slice(64*21,64*34),boy.slice(64*21,64*34));
    const shoulder = p => p.slice(64*37,64*38).filter(Boolean).length;
    assert.ok(shoulder(girl) < shoulder(boy));
  }
});

test('collar accessories stay attached, tucked behind shoulders, and mirror as one layer when walking', () => {
  for (const back of ['pack','scarf']) for (const step of [0,1,2]) {
    const a = { back, hairStyle: 'bun', hat: 'band', outfit: 'track' };
    const front = pixels(a,'down',0,step);
    const empty = pixels({ ...a, back: 'none' },'down',0,step);
    const changes = front.flatMap((c,i) => c !== empty[i] ? [i] : []);
    assert.ok(changes.length);
    assert.ok(changes.every(i => i % 64 >= 23 && i % 64 <= 41 && i >= 32*64 && i < 44*64));
    const left = pixels(a,'left',0,step), right = pixels(a,'right',0,step);
    assert.ok(left.every((c,i) => c === right[(i & ~63) + 63 - i%64]));
  }
});
