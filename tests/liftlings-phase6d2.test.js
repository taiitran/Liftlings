import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SPECIES, getStarterSpeciesId, WILD_FAMILY_IDS, getSpeciesFamilyIds } from '../src/data/creatures.js';
import { LIFTLINGS_MANIFEST } from '../src/data/liftlingSprites.js';
import { LIFTLINGS } from '../src/data/sprites.js';
import { migrateSave, SAVE_SCHEMA_VERSION } from '../src/state/schema.js';
import { createStore } from '../src/state/store.js';
import { maskSpeciesInfo, speciesPreviewImage } from '../src/ui/kit.js';
import { createEvolutionStateMachine, EVO_TIMING } from '../src/ui/evolution.js';
import { createDialogueController } from '../src/ui/dialogue.js';
import { computeMotionTransform, drawLiftling, getOverworldPartnerSrc } from '../src/world/partnerArt.js';
import { createFollowerTrail } from '../src/world/followerTrail.js';
import { createGroveCampMap, canMoveTo } from '../src/world/maps.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC_DIR = path.join(ROOT, 'public');
const SPRITES_DIR = path.join(PUBLIC_DIR, 'sprites/liftlings');

function isValidPng(filePath) {
  const bytes = fs.readFileSync(filePath);
  return bytes.length > 24 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
}

function makeMemoryStorage() {
  const map = new Map();
  return {
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: k => map.delete(k)
  };
}

test('Phase 6D.2 manifest contains >=30 unique Liftlings with valid front, back, menu, and silhouette PNGs + CREDITS.txt', () => {
  const manifestPath = path.join(SPRITES_DIR, 'manifest.json');
  assert.ok(fs.existsSync(manifestPath), 'public/sprites/liftlings/manifest.json missing');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const ids = Object.keys(manifest.species);
  assert.ok(ids.length >= 30, `expected >= 30 Liftlings, got ${ids.length}`);
  assert.equal(ids.length, Object.keys(SPECIES).length, 'manifest matches SPECIES registry exactly');

  // Verify existing starter lines including Cinder's line are preserved
  for (const starter of ['mossby', 'mossbell', 'grovecrest', 'cinder', 'flintuff', 'solram', 'ripplet', 'tideroll', 'oceara']) {
    assert.ok(manifest.species[starter], `missing starter ${starter}`);
    assert.ok(SPECIES[starter], `missing SPECIES.${starter}`);
  }

  // Verify all files exist as valid PNGs and manifest stays decoupled from Tuxemon slugs
  for (const [id, entry] of Object.entries(manifest.species)) {
    assert.equal(entry.id, id);
    assert.equal(entry.artSource, 'tuxemon-placeholder');
    assert.ok(entry.motionProfile, `${id} missing motionProfile`);
    for (const field of ['front', 'back', 'menu', 'silhouette']) {
      const rel = entry[field].replace(/^\.\//, '');
      const full = path.join(PUBLIC_DIR, rel);
      assert.ok(fs.existsSync(full), `missing ${field} PNG for ${id}: ${full}`);
      assert.ok(isValidPng(full), `invalid PNG header for ${full}`);
    }
    assert.equal(entry.overworld, null);
    assert.equal(Object.hasOwn(entry, 'slug'), false, 'manifest must stay decoupled from Tuxemon slugs');
  }

  const creditsPath = path.join(SPRITES_DIR, 'CREDITS.txt');
  assert.ok(fs.existsSync(creditsPath), 'CREDITS.txt missing');
  const credits = fs.readFileSync(creditsPath, 'utf8');
  assert.ok(credits.length > 500, 'CREDITS.txt should contain full artist attribution');
  assert.match(credits, /CC[- ]BY[- ]SA/i);
  assert.match(credits, /Tuxemon/i);

  // Check bundled manifest mirrors public manifest
  assert.equal(LIFTLINGS_MANIFEST.count, ids.length);
  // Check wild families resolve cleanly
  assert.ok(WILD_FAMILY_IDS.length >= 10);
  for (const baseId of WILD_FAMILY_IDS) {
    const fam = getSpeciesFamilyIds(baseId);
    assert.ok(fam.length >= 2 && fam.length <= 3, `family ${baseId} length ${fam.length}`);
  }
});

test('Zero ctx.getImageData() calls in Liftling rendering, silhouette masking, or evolution cutscene', () => {
  const files = [
    'src/world/partnerArt.js',
    'src/world/followerTrail.js',
    'src/ui/evolution.js',
    'src/ui/kit.js',
    'src/data/liftlingSprites.js'
  ];
  for (const rel of files) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    // Strip comments so JSDoc notes mentioning "zero getImageData" do not false-positive.
    const codeOnly = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    assert.equal(/\.getImageData\s*\(/.test(codeOnly), false, `forbidden getImageData() in ${rel}`);
  }
});

test('Motion profiles produce distinct idle stances, energetic walk hops, and honor reduced motion', () => {
  const bouncy = computeMotionTransform('bouncy', 0.48);
  const float = computeMotionTransform('float', 0.65);
  const grounded = computeMotionTransform('grounded', 0.8);
  const flutter = computeMotionTransform('flutter', 0.3);
  const stride = computeMotionTransform('stride', 0.5);

  assert.notDeepEqual(bouncy, grounded);
  assert.notDeepEqual(float, grounded);
  assert.notDeepEqual(flutter, bouncy);
  assert.ok(float.offsetY <= 0, 'float should hover');
  assert.ok(stride.scaleX >= 0.9 && stride.scaleX <= 1.2);

  const walking = computeMotionTransform('grounded', 0.13, { moving: true });
  assert.ok(walking.offsetY < 0, 'walking hop lifts partner upward');
  assert.ok(walking.shadowScale < 1, 'shadow scales down during walk hop');

  const reduced = computeMotionTransform('bouncy', 0.48, { moving: true, reduced: true });
  assert.deepEqual(reduced, { offsetX: 0, offsetY: 0, scaleX: 1, scaleY: 1, shadowScale: 1, particleAlpha: 0 });
});

test('Legacy liftlings.v1 saves migrate discoveredSpecies without spoiling unseen evolutions', () => {
  const lv1Save = migrateSave({
    schemaVersion: 9,
    pet: 1, // Cinder
    logs: {},
    roster: []
  });
  assert.equal(lv1Save.schemaVersion, SAVE_SCHEMA_VERSION);
  assert.deepEqual(lv1Save.discoveredSpecies, ['cinder']);
  assert.deepEqual(lv1Save.pendingEvolutions, []);

  // Lv. 6 save discovers Cinder + Flintuff, keeps Solram masked
  const lv6Logs = {};
  for (let i = 0; i < 5; i++) lv6Logs[`${i}A`] = { time: 1000 + i, sets: { '0.0': { done: true, lb: '10', rep: '8' } } };
  const lv6Save = migrateSave({ schemaVersion: 10, pet: 1, logs: lv6Logs });
  assert.ok(lv6Save.discoveredSpecies.includes('cinder'));
  assert.ok(lv6Save.discoveredSpecies.includes('flintuff'));
  assert.equal(lv6Save.discoveredSpecies.includes('solram'), false);

  // Masking helper returns pre-baked silhouette PNG and "???" until discovered
  const hidden = maskSpeciesInfo('solram', lv6Save.discoveredSpecies);
  assert.equal(hidden.discovered, false);
  assert.equal(hidden.name, '???');
  assert.equal(hidden.typeLabel, '???');
  assert.equal(hidden.sprite, './sprites/liftlings/solram_silhouette.png');
  assert.ok(speciesPreviewImage('solram', lv6Save.discoveredSpecies).includes('solram_silhouette.png'));

  const revealed = maskSpeciesInfo('flintuff', lv6Save.discoveredSpecies);
  assert.equal(revealed.discovered, true);
  assert.equal(revealed.name, 'Flintuff');
  assert.equal(revealed.sprite, './sprites/liftlings/flintuff_front.png');
});

test('HGSS Following Partner trail follows 1 tile behind across corners, snaps safely, and faces player', () => {
  const map = createGroveCampMap();
  const trail = createFollowerTrail(map, 7, 5, 'down');
  assert.deepEqual(trail.getState(), { x: 7, y: 4, fromX: 7, fromY: 4, dir: 'down' });

  // Walk right, down, left, up
  trail.advance(7, 5, 8, 5, 'right');
  assert.deepEqual({ x: trail.getState().x, y: trail.getState().y, dir: trail.getState().dir }, { x: 7, y: 5, dir: 'down' });
  trail.advance(8, 5, 8, 6, 'down');
  assert.deepEqual({ x: trail.getState().x, y: trail.getState().y, dir: trail.getState().dir }, { x: 8, y: 5, dir: 'right' });
  trail.advance(8, 6, 7, 6, 'left');
  assert.deepEqual({ x: trail.getState().x, y: trail.getState().y, dir: trail.getState().dir }, { x: 8, y: 6, dir: 'down' });

  // Turn to face player on interact
  const faced = trail.faceTile(7, 6);
  assert.equal(faced, 'left');

  // Exceed leash threshold -> snaps safely to open adjacent tile
  const snapped = trail.advance(7, 6, 2, 7, 'left');
  assert.ok(canMoveTo(map, snapped.x, snapped.y));
  assert.equal(Math.abs(snapped.x - 2) + Math.abs(snapped.y - 7), 1);
});

test('Evolution cutscene state machine transitions cleanly and honors prefers-reduced-motion', () => {
  const entry = { uid: 'starter-0', fromSpeciesId: 'cinder', toSpeciesId: 'flintuff', nickname: 'Ember' };

  const normal = createEvolutionStateMachine(entry, { reducedMotion: false });
  assert.equal(normal.getState().phase, 'setup');
  assert.match(normal.getState().message, /What\? Ember is evolving!/);

  normal.tick(EVO_TIMING.setupMs + 10);
  assert.equal(normal.getState().phase, 'flash');
  normal.tick(EVO_TIMING.flashMs / 2);
  assert.equal(normal.getState().phase, 'flash');
  normal.tick(EVO_TIMING.flashMs);
  assert.equal(normal.getState().phase, 'reveal');
  assert.equal(normal.getState().canDismiss, true);
  assert.match(normal.getState().message, /Congratulations! Your Cinder evolved into Flintuff!/);
  normal.advance();
  assert.equal(normal.getState().phase, 'done');

  // Reduced motion uses smooth crossfade instead of rapid flashing
  const reduced = createEvolutionStateMachine(entry, { reducedMotion: true });
  reduced.tick(EVO_TIMING.setupMs + 10);
  assert.equal(reduced.getState().phase, 'crossfade');
  reduced.tick(EVO_TIMING.crossfadeMs + 10);
  assert.equal(reduced.getState().phase, 'reveal');
});

test('Store persists pendingEvolutions across reload and discovers species once completed', () => {
  const storage = makeMemoryStorage();
  const store = createStore(storage);
  assert.ok(store.adoptStarter(1, 'Blaze')); // Cinder at Lv.1

  // Log 4 workouts (total visits = 4 -> level = 5, triggers Cinder -> Flintuff!)
  for (let i = 0; i < 4; i++) {
    const key = `${i}A`;
    store.getDb().drafts[key] = {
      sets: { '0.0': { done: true, lb: '20', rep: '8', name: 'Squat' } },
      short: true, notes: '', enjoy: 'Yes', names: {}, rest: 0
    };
    const res = store.finishWorkout(key);
    assert.ok(res, `workout ${key} should finish`);
    if (i === 3) {
      assert.equal(res.newLevel, 5);
      assert.equal(res.evolutions.length, 1);
      assert.equal(res.evolutions[0].toSpeciesId, 'flintuff');
    }
  }

  // Reload store from storage -> pending evolution survives refresh!
  const reloaded = createStore(storage);
  const pending = reloaded.getPendingEvolutions();
  assert.equal(pending.length, 1);
  assert.equal(pending[0].fromSpeciesId, 'cinder');
  assert.equal(pending[0].toSpeciesId, 'flintuff');
  assert.equal(reloaded.isSpeciesDiscovered('flintuff'), false);

  // Completing cutscene reveals species and clears queue without double-triggering
  const done = reloaded.completePendingEvolution(pending[0].uid);
  assert.equal(done.toSpeciesId, 'flintuff');
  assert.equal(reloaded.getPendingEvolutions().length, 0);
  assert.equal(reloaded.isSpeciesDiscovered('flintuff'), true);
  assert.equal(reloaded.completePendingEvolution(pending[0].uid), null);
  assert.equal(getStarterSpeciesId(1, 1), 'flintuff');
});

test('Overworld Following Partner never selects _back.png when overworld is null (keeps _back.png for Phase 6E)', t => {
  const originalImage = Object.getOwnPropertyDescriptor(globalThis, 'Image');
  globalThis.Image = class {
    complete = true;
    naturalWidth = 48;
    addEventListener() {}
  };
  t.after(() => originalImage ? Object.defineProperty(globalThis, 'Image', originalImage) : delete globalThis.Image);

  const dirs = ['up', 'down', 'left', 'right'];
  for (const [id, meta] of Object.entries(LIFTLINGS_MANIFEST.species)) {
    // _back.png stays intact on disk for Phase 6E battles
    const backPath = path.join(PUBLIC_DIR, meta.back.replace(/^\.\//, ''));
    assert.ok(fs.existsSync(backPath), `expected _back.png on disk for ${id}`);
    assert.ok(isValidPng(backPath), `invalid _back.png for ${id}`);
    assert.equal(LIFTLINGS[id].back.src, meta.back);

    if (meta.overworld === null) {
      for (const dir of dirs) {
        const owSrc = getOverworldPartnerSrc(id, dir);
        assert.equal(owSrc, meta.front, `${id} dir=${dir} should use full-body front sprite`);
        assert.equal(owSrc.includes('_back.png'), false, `${id} dir=${dir} must never use _back.png in overworld`);
        assert.equal(LIFTLINGS[id].facing[dir].src.includes('_back.png'), false, `LIFTLINGS.${id}.facing.${dir} must never use _back.png`);
      }

      const drawn = [];
      const ctx = {
        imageSmoothingEnabled: true,
        save() {}, restore() {}, translate() {}, scale() {}, fillRect() {},
        drawImage(img) { drawn.push(img.src); }
      };
      const ok = drawLiftling(ctx, id, { x: 0, y: 0, size: 46, dir: 'up' });
      assert.equal(ok, true);
      assert.equal(drawn[0], meta.front, `drawLiftling(${id}, up) should draw _front.png`);
      assert.equal(drawn[0].includes('_back.png'), false);
    }
  }
});

test('Mid-evolution cancel reverts species, keeps evolved form undiscovered, and clears pending queue', () => {
  const entry = { uid: 'starter-0', fromSpeciesId: 'cinder', toSpeciesId: 'flintuff', nickname: 'Ember' };

  // State machine cancel during setup
  const smSetup = createEvolutionStateMachine(entry);
  assert.equal(smSetup.getState().canCancel, true);
  smSetup.cancel();
  assert.equal(smSetup.getState().phase, 'cancelled');
  assert.equal(smSetup.getState().canCancel, false);
  assert.equal(smSetup.getState().canDismiss, true);
  assert.equal(smSetup.getState().message, 'Huh? Ember stopped evolving!');
  smSetup.advance();
  assert.equal(smSetup.getState().phase, 'done');

  // State machine cancel during flash
  const smFlash = createEvolutionStateMachine(entry);
  smFlash.tick(EVO_TIMING.setupMs + 10);
  assert.equal(smFlash.getState().phase, 'flash');
  smFlash.cancel();
  assert.equal(smFlash.getState().phase, 'cancelled');

  // Store cancel restores original species & keeps flintuff masked
  const storage = makeMemoryStorage();
  const store = createStore(storage);
  assert.ok(store.adoptStarter(1, 'Ember'));
  for (let i = 0; i < 4; i++) {
    const key = `${i}A`;
    store.getDb().drafts[key] = { sets: { '0.0': { done: true, lb: '10', rep: '8' } }, short: true, notes: '', enjoy: '', names: {}, rest: 0 };
    store.finishWorkout(key);
  }
  assert.equal(store.getPendingEvolutions().length, 1);
  const cancelled = store.cancelPendingEvolution('starter-0');
  assert.equal(cancelled.cancelled, true);
  assert.equal(store.getPendingEvolutions().length, 0);
  assert.equal(store.getDb().roster[0].speciesId, 'cinder');
  assert.equal(store.getDb().roster[0].nickname, 'Ember');
  assert.equal(store.isSpeciesDiscovered('flintuff'), false);

  // Survives reload without re-evolving or spoiling
  const reloaded = createStore(storage);
  assert.equal(reloaded.isSpeciesDiscovered('flintuff'), false);
  assert.equal(reloaded.getPendingEvolutions().length, 0);
});

test('preventEvolution persists, migrates safely, blocks auto-evolution, and unlocks Evolve Now', () => {
  // Legacy save defaults preventEvolution to false
  const legacy = migrateSave({ schemaVersion: 10, pet: 1, logs: {} });
  assert.equal(legacy.roster[0].preventEvolution, false);

  const storage = makeMemoryStorage();
  const store = createStore(storage);
  assert.ok(store.adoptStarter(1, 'Spark'));
  assert.ok(store.setPreventEvolution('starter-0', true));
  assert.equal(store.getDb().roster[0].preventEvolution, true);

  // Reach Lv. 5 while evolution is locked -> stays Cinder, no pending evolution
  for (let i = 0; i < 4; i++) {
    const key = `${i}A`;
    store.getDb().drafts[key] = { sets: { '0.0': { done: true, lb: '10', rep: '8' } }, short: true, notes: '', enjoy: '', names: {}, rest: 0 };
    const res = store.finishWorkout(key);
    assert.equal(res.evolutions.length, 0);
  }
  assert.equal(store.getDb().roster[0].speciesId, 'cinder');
  assert.equal(store.getPendingEvolutions().length, 0);
  assert.equal(store.isSpeciesDiscovered('flintuff'), false);

  // Reload keeps lock intact and does NOT auto-evolve on migration
  const reloaded = createStore(storage);
  assert.equal(reloaded.getDb().roster[0].preventEvolution, true);
  assert.equal(reloaded.getDb().roster[0].speciesId, 'cinder');

  // Unlocking allows triggerEvolutionNow() to queue the cutscene
  assert.ok(reloaded.setPreventEvolution('starter-0', false));
  const triggered = reloaded.triggerEvolutionNow('starter-0');
  assert.ok(triggered);
  assert.equal(triggered.fromSpeciesId, 'cinder');
  assert.equal(triggered.toSpeciesId, 'flintuff');
  assert.equal(reloaded.getPendingEvolutions().length, 1);
  reloaded.completePendingEvolution('starter-0');
  assert.equal(reloaded.getDb().roster[0].speciesId, 'flintuff');
  assert.equal(reloaded.isSpeciesDiscovered('flintuff'), true);
});

test('Dialogue Space/Enter advances pages, closes on final page, and suppresses re-trigger', t => {
  const listeners = new Map();
  const rootEl = {
    hidden: true,
    innerHTML: '',
    addEventListener() {},
    removeEventListener() {},
    querySelector() { return null; }
  };
  const origWin = Object.getOwnPropertyDescriptor(globalThis, 'window');
  globalThis.window = {
    matchMedia: () => ({ matches: true }), // reduced motion -> instant typing
    addEventListener: (type, fn, capture) => listeners.set(`${type}:${!!capture}`, fn),
    removeEventListener: (type, fn, capture) => {
      if (listeners.get(`${type}:${!!capture}`) === fn) listeners.delete(`${type}:${!!capture}`);
    }
  };
  t.after(() => origWin ? Object.defineProperty(globalThis, 'window', origWin) : delete globalThis.window);

  let doneCount = 0;
  const dlg = createDialogueController({ rootEl });
  dlg.play([
    { speaker: 'Master Rowan', portrait: 'master', text: 'First page.' },
    { speaker: 'Master Rowan', portrait: 'master', text: 'Second page.' }
  ], { onDone: () => { doneCount++; } });

  const keyHandler = listeners.get('keydown:true');
  assert.ok(keyHandler, 'dialogue listens on capture phase to stop re-triggering');

  const makeEv = key => {
    let prevented = false, stopped = false;
    return {
      key,
      preventDefault() { prevented = true; },
      stopImmediatePropagation() { stopped = true; },
      get prevented() { return prevented; },
      get stopped() { return stopped; }
    };
  };

  // First Space advances 1/2 -> 2/2
  const ev1 = makeEv(' ');
  keyHandler(ev1);
  assert.equal(ev1.prevented, true);
  assert.equal(ev1.stopped, true);
  assert.equal(dlg.isOpen(), true);
  assert.ok(rootEl.innerHTML.includes('2/2'));

  // Second Space closes dialogue on final page & sets justClosed() guard
  const ev2 = makeEv(' ');
  keyHandler(ev2);
  assert.equal(ev2.prevented, true);
  assert.equal(ev2.stopped, true);
  assert.equal(dlg.isOpen(), false);
  assert.equal(doneCount, 1);
  assert.equal(dlg.justClosed(), true);
  dlg.destroy();
});

test('Dialogue portrait CSS sizes avatar inside frame without overflow clipping', () => {
  const css = fs.readFileSync(path.join(ROOT, 'src/styles/main.css'), 'utf8');
  assert.match(css, /\.dlg-portrait\s*\{[^}]*width:\s*64px;\s*height:\s*64px/);
  assert.match(css, /\.dlg-portrait\s+\.creator-avatar\s*\{\s*width:\s*100%;\s*height:\s*100%/);
});
