import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SPECIES, getStarterSpeciesId } from '../src/data/creatures.js';
import { GEAR } from '../src/data/wardrobe.js';
import { SAVE_KEY, SAVE_SCHEMA_VERSION } from '../src/state/schema.js';
import { createStore } from '../src/state/store.js';
import { wardrobe } from '../src/state/wardrobe.js';
import { getLevel, getLeadLiftling } from '../src/state/selectors.js';
import {
  DEV_STORAGE_KEY,
  buildDevEvolutionEntry,
  createDevModeController,
  getDevDialogueLines,
  renderDevDrawer,
  renderDevToggleSection
} from '../src/ui/devMode.js';
import { renderJournalModal, renderResetSection } from '../src/ui/modals.js';
import { renderTrainerCardModal } from '../src/ui/trainerCard.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function makeMemoryStorage() {
  const map = new Map();
  return {
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: k => map.delete(k),
    has: k => map.has(k)
  };
}

function seedEnrolledStore() {
  const storage = makeMemoryStorage();
  const store = createStore(storage);
  store.updateIdentity(
    { name: 'Aria', title: 'scout', appearance: { gender: 'girl', skinTone: 'warm', hairStyle: 'bob' } },
    { name: 'Sable', archetype: 'monk' },
    { finishIntro: true, petIdx: 0, nickname: 'Clover' }
  );
  // Earn a chapter + buy a wardrobe unlock + add a wild Liftling
  store.devAddLevels(2);
  store.claimChapter('first-footstep');
  store.buyGear('ribbon');
  store.addLiftlingToRoster('dewkit', { nickname: 'Dewy' });
  return { store, storage };
}

test('Choose New Partner preserves Trainer, Rival, and Wardrobe unlocks while replacing starter slot cleanly', () => {
  const { store } = seedEnrolledStore();
  const before = store.getDb();
  const trainerName = before.trainer.name;
  const rivalName = before.rival.name;
  const levelBefore = getLevel(before);
  assert.ok(before.purchases.ribbon, 'expected purchased wardrobe item before reset');
  assert.equal(before.pet, 0);

  // Reset partner keeping level/XP
  assert.equal(store.resetPartner({ resetLevel: false }), true);
  const mid = store.getDb();
  assert.equal(mid.pet, null);
  assert.equal(mid.story.introComplete, true);
  assert.equal(mid.trainer.name, trainerName);
  assert.equal(mid.rival.name, rivalName);
  assert.ok(mid.purchases.ribbon, 'wardrobe purchase must remain intact');
  assert.equal(getLevel(mid), levelBefore, 'XP/level preserved when resetLevel is false');
  assert.equal(mid.roster.some(r => r.uid === 'starter-0'), false, 'old starter removed');
  assert.equal(mid.roster.some(r => r.speciesId === 'dewkit'), true, 'non-starter wild kept');

  // Adopt a new starter (Cinder, petIdx = 1) -> becomes lead slot 0 immediately
  assert.equal(store.adoptStarter(1, 'Ember'), true);
  const after = store.getDb();
  assert.equal(after.pet, 1);
  assert.equal(getLeadLiftling(after).uid, 'starter-0');
  assert.equal(getLeadLiftling(after).speciesId, getStarterSpeciesId(1, 0));
  assert.equal(getLeadLiftling(after).nickname, 'Ember');
  assert.equal(after.discoveredSpecies.includes('cinder'), true);

  // Now reset partner WITH resetLevel: true -> resets back to Lv. 1 while keeping Trainer/Rival/Wardrobe
  assert.equal(store.resetPartner({ resetLevel: true }), true);
  const resetLv = store.getDb();
  assert.equal(getLevel(resetLv), 1);
  assert.equal(resetLv.trainer.name, trainerName);
  assert.equal(resetLv.rival.name, rivalName);
  assert.ok(resetLv.purchases.ribbon);
  assert.deepEqual(resetLv.pendingEvolutions, []);
});

test('Full Reset clears liftlings.v1 and restores fresh enrollment defaults with zero leftover state', () => {
  const { store, storage } = seedEnrolledStore();
  store.devDiscoverAll();
  store.devAddLevels(5);
  assert.equal(storage.has(SAVE_KEY), true);
  assert.ok(store.getDb().discoveredSpecies.length === 36);

  const fresh = store.fullReset();
  assert.equal(storage.has(SAVE_KEY), false, 'liftlings.v1 must be cleared from storage');
  assert.equal(fresh.schemaVersion, SAVE_SCHEMA_VERSION);
  assert.equal(fresh.pet, null);
  assert.equal(fresh.story.introComplete, false);
  assert.equal(fresh.trainer.name, 'Trainer');
  assert.deepEqual(fresh.roster, []);
  assert.deepEqual(fresh.party, []);
  assert.deepEqual(fresh.discoveredSpecies, []);
  assert.deepEqual(fresh.pendingEvolutions, []);
  assert.equal(fresh.devUnlockWardrobe, false);
  assert.equal(getLevel(fresh), 1);
});

test('Dev Mode is hidden by default, activates via ?dev=1 or 5 version taps, and persists in sessionStorage', () => {
  const mem = makeMemoryStorage();
  const prodOff = createDevModeController({ storage: mem, location: { search: '', hostname: 'liftlings.app' } });
  assert.equal(prodOff.isEnabled(), false);
  assert.equal(prodOff.getState().canShowToggle, false);
  assert.equal(renderDevDrawer(createStore(makeMemoryStorage()).getDb(), prodOff.getState()), '');
  assert.doesNotMatch(renderDevToggleSection(prodOff.getState()), /data-act="devtoggle"/);

  // Tapping version label 4 times stays locked; 5th tap unlocks the Settings toggle
  for (let i = 0; i < 4; i++) assert.equal(prodOff.tapVersion().unlocked, false);
  assert.equal(prodOff.tapVersion().unlocked, true);
  assert.match(renderDevToggleSection(prodOff.getState()), /data-act="devtoggle"/);

  // Localhost shows toggle directly in Settings while keeping Dev Mode hidden by default
  const localMem = makeMemoryStorage();
  const localOff = createDevModeController({ storage: localMem, location: { search: '', hostname: 'localhost' } });
  assert.equal(localOff.isEnabled(), false);
  assert.equal(localOff.getState().canShowToggle, true);

  // ?dev=1 enables + opens drawer and persists to sessionStorage
  const devMem = makeMemoryStorage();
  const devOn = createDevModeController({ storage: devMem, location: { search: '?dev=1', hostname: 'liftlings.app' } });
  assert.equal(devOn.isEnabled(), true);
  assert.equal(devOn.isOpen(), true);
  assert.ok(devMem.getItem(DEV_STORAGE_KEY));

  // Reloading without ?dev=1 restores from sessionStorage
  const reloaded = createDevModeController({ storage: devMem, location: { search: '', hostname: 'liftlings.app' } });
  assert.equal(reloaded.isEnabled(), true);
  assert.equal(reloaded.isOpen(), true);
});

test('Dev Mode actions (+1/+5 Level, Jump Evo, preventEvolution, Switch Partner, Discovery, Unlock Wardrobe) work cleanly', () => {
  const { store } = seedEnrolledStore();
  // Start fresh starter at Lv. 1 for clean evolution assertions
  const storage = makeMemoryStorage();
  const s = createStore(storage);
  s.updateIdentity({ name: 'Dev' }, { name: 'Koa' }, { finishIntro: true, petIdx: 0 });
  assert.equal(getLevel(s.getDb()), 1);

  // +1 Level (no evolution yet)
  const lv1 = s.devAddLevels(1);
  assert.equal(lv1.level, 2);
  assert.equal(lv1.evolutions.length, 0);

  // Lock evolution, jump to Lv. 5 -> stays Mossby with no pending evolution
  s.setPreventEvolution('starter-0', true);
  const lockedJump = s.devJumpToEvoLevel();
  assert.equal(lockedJump.ok, true);
  assert.equal(lockedJump.level, 5);
  assert.equal(getLeadLiftling(s.getDb()).speciesId, 'mossby');
  assert.equal(s.getPendingEvolutions().length, 0);

  // Unlock evolution and +5 Levels -> evolves to Mossbell (and hits Lv. 10)
  s.setPreventEvolution('starter-0', false);
  const lv10 = s.devAddLevels(5);
  assert.equal(lv10.level, 10);
  assert.equal(getLeadLiftling(s.getDb()).speciesId, 'mossbell');
  assert.ok(s.getPendingEvolutions().length >= 1);

  // Discover All 36 vs Reset Discovery (Starter Only)
  assert.equal(s.devDiscoverAll(), 36);
  assert.equal(s.getDb().discoveredSpecies.length, 36);
  const resetDisc = s.devResetDiscovery();
  assert.equal(resetDisc.length, 1);
  assert.equal(s.getDb().discoveredSpecies.length, 1);

  // Switch Active Partner to any of the 36 Liftlings
  for (const id of Object.keys(SPECIES)) {
    const updated = s.devSwitchActivePartner(id);
    assert.ok(updated);
    assert.equal(getLeadLiftling(s.getDb()).speciesId, id);
  }

  // Unlock All Wardrobe Items
  assert.ok(Object.keys(wardrobe(s.getDb()).locks).length > 0);
  assert.equal(s.devUnlockAllWardrobe(), true);
  assert.deepEqual(wardrobe(s.getDb()).locks, {});
  assert.ok(Object.keys(GEAR).length > 10);

  // Drawer renders all 36 Liftling options when enabled & open
  const html = renderDevDrawer(s.getDb(), { enabled: true, open: true });
  assert.equal((html.match(/<option value="/g) || []).length, 36);
  assert.match(html, /Force Evo Cutscene/);
  assert.match(html, /Professor Tansy/);
  assert.match(html, /Master Rowan/);
  assert.match(html, /Captain/);
  assert.match(html, /Full Reset/);

  // Force evolution helper works on final stage too (no crash)
  s.devSwitchActivePartner('grovecrest');
  const evoEntry = buildDevEvolutionEntry(s.getDb());
  assert.equal(evoEntry.fromSpeciesId, 'mossbell');
  assert.equal(evoEntry.toSpeciesId, 'grovecrest');

  // Test dialogues return crisp 2-line arrays with expected portraits
  assert.equal(getDevDialogueLines('professor', s.getDb())[0].portrait, 'professor');
  assert.equal(getDevDialogueLines('rowan', s.getDb())[0].portrait, 'master');
  assert.equal(getDevDialogueLines('captain', s.getDb())[0].portrait, 'captain');

  // Reset controls render inside Journal & Trainer Card
  assert.match(renderResetSection(), /resetpartner:confirm/);
  assert.match(renderResetSection(), /resetfull:confirm/);
  assert.match(renderJournalModal(store.getDb(), { regionName: 'Test', weeks: [] }, null, { isOffline: false, isStandalone: false, swReady: false }, { canShowToggle: true, enabled: false }), /Reset &amp; Save Data/);
  assert.match(renderTrainerCardModal(store.getDb()), /data-act="resetmenu"/);
});

test('Zero ctx.getImageData() calls in Dev Mode and edited UI files', () => {
  for (const rel of ['src/ui/devMode.js', 'src/ui/modals.js', 'src/ui/trainerCard.js', 'src/state/store.js', 'src/state/wardrobe.js']) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    const codeOnly = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    assert.equal(/\.getImageData\s*\(/.test(codeOnly), false, `forbidden getImageData() in ${rel}`);
  }
});
