import test from 'node:test';
import assert from 'node:assert/strict';

import { exercises, PATTERNS, EQUIPMENT, findExerciseById, getSmartSwaps, searchExercises } from '../src/data/exerciseDb.js';
import { PREMADE_REGIONS, DEFAULT_REGION_ID, getRegionById } from '../src/data/plans/index.js';
import { validateCartridge } from '../src/data/plans/cartridge.js';
import { FRONTIER_WORKOUTS } from '../src/data/frontier.js';
import { SAVE_KEY, SAVE_SCHEMA_VERSION, migrateSave, validateSaveBackup, sanitizeTrainerName } from '../src/state/schema.js';
import { createStore } from '../src/state/store.js';
import {
  frontierKey,
  getActiveRegion,
  getCount,
  getLevel,
  getStage,
  getLifts,
  getClears,
  isWeekCleared,
  totalSets,
  getBadgeRecord,
  getTotalBadges,
  getTrainerRank,
  hasStoryBeat
} from '../src/state/selectors.js';
import {
  createGroveCampMap,
  createIslandMap,
  canMoveTo,
  findPath,
  findApproachPath,
  getNearbyInteractable
} from '../src/world/maps.js';
import { getStoryBeat, storyBeatKey } from '../src/data/story.js';
import {
  createBuilderDraft,
  addBuilderSession,
  addExerciseToBuilderSession,
  buildCartridgeFromDraft
} from '../src/ui/builder.js';

function makeMemoryStorage(initial = null) {
  const map = new Map();
  if (initial !== null) map.set(SAVE_KEY, typeof initial === 'string' ? initial : JSON.stringify(initial));
  return {
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    dump: () => (map.has(SAVE_KEY) ? JSON.parse(map.get(SAVE_KEY)) : null)
  };
}

test('Exercise database covers >=60 lifts, all patterns & equipment, and all plan lifts', () => {
  assert.ok(exercises.length >= 60, `Expected >=60 exercises, got ${exercises.length}`);
  const ids = new Set();
  const seenPatterns = new Set();
  const seenEquipment = new Set();
  for (const ex of exercises) {
    assert.ok(!ids.has(ex.id), `Duplicate exercise id: ${ex.id}`);
    ids.add(ex.id);
    assert.ok(PATTERNS.includes(ex.pattern), `Invalid pattern ${ex.pattern} on ${ex.id}`);
    assert.ok(EQUIPMENT.includes(ex.equipment), `Invalid equipment ${ex.equipment} on ${ex.id}`);
    seenPatterns.add(ex.pattern);
    seenEquipment.add(ex.equipment);
    assert.ok(Array.isArray(ex.swapTags) && ex.swapTags.length > 0, `Missing swapTags on ${ex.id}`);
  }
  for (const p of PATTERNS) assert.ok(seenPatterns.has(p), `Missing pattern: ${p}`);
  for (const eq of EQUIPMENT) assert.ok(seenEquipment.has(eq), `Missing equipment: ${eq}`);

  for (const region of PREMADE_REGIONS) {
    const res = validateCartridge(region);
    assert.equal(res.ok, true, `Region ${region.id} invalid: ${res.errors.join(', ')}`);
    for (const wk of region.weeks) {
      for (const s of wk.sessions) {
        for (const ex of s.exercises) {
          if (ex.id === 'your-pick') continue;
          assert.ok(findExerciseById(ex.id), `Missing library lift "${ex.id}" from ${region.id} W${wk.week}${s.id}`);
        }
      }
    }
  }
  for (const f of FRONTIER_WORKOUTS) {
    for (const ex of f.exercises) {
      assert.ok(findExerciseById(ex.id), `Missing library lift "${ex.id}" from frontier ${f.id}`);
    }
  }
});

test('Smart swap prioritizes matching swapTags and supports search & custom fallback', () => {
  const swaps = getSmartSwaps('incline-machine-press');
  assert.ok(swaps.length >= 3);
  assert.equal(swaps.some(s => s.id === 'incline-machine-press'), false);
  assert.equal(swaps[0].isTagMatch, true);
  assert.ok(
    ['incline-cable-press', 'incline-dumbbell-press', 'incline-barbell-bench-press'].includes(swaps[0].id),
    `Unexpected top swap: ${swaps[0].id}`
  );

  const filtered = getSmartSwaps('chest-supported-t-bar-row', { query: 'cable' });
  assert.ok(filtered.length > 0);
  assert.equal(filtered[0].equipment, 'cable');

  const bwSearch = searchExercises({ equipment: 'bodyweight', pattern: 'hinge' });
  assert.ok(bwSearch.some(e => e.id === 'glute-bridge'));
});

test('Legacy liftlings.v1 save migrates cleanly to schemaVersion 3 without data loss', () => {
  const legacy = {
    pet: 1,
    sound: true,
    week: 2,
    start: '2026-12-28',
    hearts: 5,
    refs: { 0: 'Fun week!' },
    logs: {
      '0A': { sets: { '0.0': { lb: '30', rep: '10', done: true, name: 'Incline machine press' } }, short: true, time: 1700000000000 }
    },
    drafts: {
      '2A': { sets: { '0.0': { lb: '40', rep: '8', done: true, name: 'Incline machine press' } }, short: false, notes: 'keep', enjoy: 'Yes', names: {}, rest: 0 }
    },
    past: [
      { start: '2026-10-01', refs: { 0: 'Old' }, logs: { '0A': { sets: { '0.0': { lb: '20', rep: '10', done: true, name: 'Leg press' } }, short: true, time: 1690000000000 } } }
    ]
  };
  const storage = makeMemoryStorage(legacy);
  const store = createStore(storage);
  const db = store.getDb();

  assert.equal(db.schemaVersion, SAVE_SCHEMA_VERSION);
  assert.equal(db.activeRegionId, DEFAULT_REGION_ID);
  assert.equal(db.pet, 1);
  assert.equal(db.sound, true);
  assert.equal(db.week, 2);
  assert.equal(db.hearts, 5);
  assert.equal(db.refs[0], 'Fun week!');
  assert.equal(db.drafts['2A'].sets['0.0'].lb, '40');
  assert.equal(db.past.length, 1);
  assert.equal(getCount(db), 2);
  assert.equal(getLevel(db), 3);
  assert.equal(getClears(db), 6);
  assert.ok(migrateSave(legacy).frontierLogs.length === 0);
});

test('Validated JSON restore rejects corrupt, invalid, and duplicate backups safely', () => {
  const current = migrateSave({
    pet: 0,
    hearts: 3,
    week: 1,
    start: '2026-12-28',
    logs: {
      '0A': { sets: { '0.0': { lb: '25', rep: '10', done: true, name: 'Leg press' } }, short: true, time: 1700000000001 }
    }
  });
  const storage = makeMemoryStorage(current);
  const store = createStore(storage);

  assert.equal(validateSaveBackup(null, store.getDb()).ok, false);
  assert.equal(validateSaveBackup({ hello: 'world' }, store.getDb()).ok, false);
  assert.equal(validateSaveBackup({ ...current, schemaVersion: 99 }, store.getDb()).ok, false);
  assert.equal(validateSaveBackup({ ...current, pet: 7 }, store.getDb()).ok, false);
  assert.equal(validateSaveBackup({ ...current, start: '2026-02-30' }, store.getDb()).ok, false);
  assert.equal(validateSaveBackup({ ...current, hearts: -1 }, store.getDb()).ok, false);
  assert.equal(validateSaveBackup({
    ...current,
    logs: { '0A': { sets: { '0.0': { lb: '   ', rep: '10', done: true, name: 'Bad' } }, time: 1700000000002 } }
  }, store.getDb()).ok, false);
  assert.equal(validateSaveBackup({
    ...current,
    logs: { '0A': { sets: { '0.0': { lb: '20', rep: '2.5', done: true, name: 'Bad' } }, time: 1700000000002 } }
  }, store.getDb()).ok, false);

  // Duplicate check
  const dup = validateSaveBackup(JSON.parse(JSON.stringify(current)), store.getDb());
  assert.equal(dup.ok, false);
  assert.equal(dup.duplicate, true);
  assert.equal(store.getDb().hearts, 3);

  // Valid different backup
  const incoming = {
    ...current,
    hearts: 8,
    logs: {
      ...current.logs,
      '0B': { sets: { '0.0': { lb: '35', rep: '10', done: true, name: 'Flat machine chest press' } }, short: false, time: 1700000099999 }
    }
  };
  const ok = validateSaveBackup(incoming, store.getDb());
  assert.equal(ok.ok, true);
  assert.equal(ok.summary.visits, 2);
  assert.equal(ok.summary.hearts, 8);
  assert.equal(store.getDb().hearts, 3, 'Must not mutate before confirmation');
  store.replaceDb(ok.save);
  assert.equal(store.getDb().hearts, 8);
  assert.equal(getCount(store.getDb()), 2);
});

test('Region switching preserves logs, drafts, week, and total XP across all 4 Premade Regions', () => {
  assert.equal(PREMADE_REGIONS.length, 4);
  const store = createStore(makeMemoryStorage());
  store.getDb().pet = 2;

  // Complete Verdant 0A and keep draft on 0B
  store.getDb().drafts['0A'] = { sets: { '0.0': { lb: '40', rep: '10', done: true, name: 'Incline machine press' } }, short: true, notes: '', enjoy: '', names: {}, rest: 0 };
  store.finishWorkout('0A');
  store.getDb().drafts['0B'] = { sets: { '0.0': { lb: '50', rep: '9', done: true, name: 'Close-grip lat pulldown' } }, short: false, notes: 'draft', enjoy: '', names: {}, rest: 0 };
  // Also keep a Frontier draft
  store.getDb().drafts[frontierKey('frontier-push')] = { sets: { '0.0': { lb: '30', rep: '10', done: true, name: 'Flat machine chest press' } }, short: true, notes: '', enjoy: '', names: {}, rest: 0 };

  assert.equal(getLevel(store.getDb()), 2);

  // Switch to Cinderforge Peaks (PPL)
  assert.equal(store.switchRegion('cinderforge-ppl-v1').ok, true);
  assert.equal(getActiveRegion(store.getDb()).id, 'cinderforge-ppl-v1');
  assert.equal(store.getDb().logs['0A'], undefined);
  assert.ok(store.getDb().drafts[frontierKey('frontier-push')], 'Frontier draft stays active');
  assert.equal(getLevel(store.getDb()), 2, 'Level must be preserved on switch');

  store.getDb().drafts['0A'] = { sets: { '0.0': { lb: '25', rep: '10', done: true, name: 'Incline dumbbell press' } }, short: true, notes: '', enjoy: '', names: {}, rest: 0 };
  store.finishWorkout('0A');
  assert.equal(getLevel(store.getDb()), 3);

  // Switch to Gale Coast & Timber Trail then back to Verdant
  assert.equal(store.switchRegion('gale-coast-ul-v1').ok, true);
  assert.equal(store.switchRegion('timber-trail-bw-v1').ok, true);
  assert.equal(store.switchRegion('back-to-bodybuilding-v1').ok, true);
  assert.ok(store.getDb().logs['0A']);
  assert.equal(store.getDb().drafts['0B'].sets['0.0'].lb, '50');
  assert.equal(getLevel(store.getDb()), 3);
});

test('All 7 Wild Frontier workouts award +100 XP & Stamp (Short & Full) without disrupting Region week', () => {
  assert.equal(FRONTIER_WORKOUTS.length, 7);
  const store = createStore(makeMemoryStorage());
  store.getDb().pet = 0;
  store.getDb().week = 2;

  const shortKey = frontierKey('frontier-full-body');
  assert.equal(getLifts(store.getDb(), shortKey, true).length, 3);
  assert.equal(getLifts(store.getDb(), shortKey, false).length, 5);
  store.getDb().drafts[shortKey] = {
    sets: { '0.0': { lb: '0', rep: '10', done: true, name: 'Incline machine press' } },
    short: true, notes: '', enjoy: 'Yes', names: {}, rest: 0
  };
  const r1 = store.finishWorkout(shortKey);
  assert.equal(r1.kind, 'frontier');
  assert.equal(getLevel(store.getDb()), 2);
  assert.equal(store.getDb().frontierStamps.length, 1);
  assert.equal(store.getDb().week, 2);
  assert.equal(Object.keys(store.getDb().logs).length, 0);

  const fullKey = frontierKey('frontier-home-bodyweight');
  store.getDb().drafts[fullKey] = {
    sets: { '0.0': { lb: '0', rep: '12', done: true, name: 'Elevated push-up' }, '1.0': { lb: '0', rep: '10', done: true, name: 'Towel door-frame row' } },
    short: false, notes: '', enjoy: '', names: {}, rest: 0
  };
  const r2 = store.finishWorkout(fullKey);
  assert.equal(r2.kind, 'frontier');
  assert.equal(getLevel(store.getDb()), 3);
  assert.equal(store.getDb().frontierStamps.length, 2);
  assert.equal(totalSets(r2.record), 2);
  assert.equal(store.getDb().week, 2);
});

test('Custom Region builder creates, duplicates, validates, saves, and supports workout completion', () => {
  const store = createStore(makeMemoryStorage());
  store.getDb().pet = 1;

  // Build from scratch
  const draft = createBuilderDraft(null);
  draft.regionName = 'Harbor Iron';
  draft.theme = 'gale';
  draft.weightUnit = 'kg';
  draft.weekCount = 3;
  assert.equal(addBuilderSession(draft), true);
  assert.equal(addExerciseToBuilderSession(draft, 'goblet-squat'), true);
  assert.equal(addExerciseToBuilderSession(draft, 'Sled push'), true);

  const built = buildCartridgeFromDraft(draft);
  assert.equal(built.ok, true, built.errors.join(', '));
  assert.equal(built.cartridge.badges.length, 3);
  assert.equal(built.cartridge.shortVersion.exerciseCount, 3);

  const saved = store.saveCustomRegion(built.cartridge);
  assert.equal(saved.ok, true);
  assert.equal(store.switchRegion(saved.cartridge.id).ok, true);
  assert.equal(getActiveRegion(store.getDb()).weightUnit, 'kg');

  store.getDb().drafts['0A'] = { sets: { '0.0': { lb: '20', rep: '10', done: true, name: 'Incline machine press' } }, short: true, notes: '', enjoy: '', names: {}, rest: 0 };
  store.finishWorkout('0A');
  assert.equal(getLevel(store.getDb()), 2);

  // Duplicate existing premade region
  const dupDraft = createBuilderDraft(getRegionById('timber-trail-bw-v1'));
  assert.ok(dupDraft.regionName.includes('Copy'));
  const dupBuilt = buildCartridgeFromDraft(dupDraft);
  assert.equal(dupBuilt.ok, true);

  // Reject invalid cartridge
  assert.equal(validateCartridge({ id: 'bad', weeks: [] }).ok, false);
});

test('Full 6-week progression, no duplicate XP, evolution to Stage 2, optional C, and new cycle', () => {
  const store = createStore(makeMemoryStorage());
  store.getDb().pet = 0;

  for (let w = 0; w < 6; w++) {
    for (const s of ['A', 'B']) {
      const id = w + s;
      store.getDb().drafts[id] = { sets: { '0.0': { lb: '20', rep: '10', done: true, name: 'Test' } }, short: w === 0 && s === 'A', notes: '', enjoy: '', names: {}, rest: 0 };
      assert.ok(store.finishWorkout(id));
      // Duplicate completion must return null
      store.getDb().drafts[id] = { sets: { '0.0': { lb: '20', rep: '10', done: true, name: 'Test' } }, short: true, notes: '', enjoy: '', names: {}, rest: 0 };
      assert.equal(store.finishWorkout(id), null);
      delete store.getDb().drafts[id];
    }
    assert.equal(isWeekCleared(store.getDb(), w), true);
    if (w < 5) store.getDb().week++;
  }
  assert.equal(getLevel(store.getDb()), 13);
  assert.equal(getStage(store.getDb()), 2);
  assert.equal(getClears(store.getDb()), 6);

  assert.equal(store.startNewCycle(), true);
  assert.equal(getCount(store.getDb()), 12);
  assert.equal(store.getDb().week, 0);
  assert.equal(getClears(store.getDb()), 6);

  // Optional C visits on a fresh store
  const store2 = createStore(makeMemoryStorage());
  store2.getDb().pet = 2;
  const r = getActiveRegion(store2.getDb());
  for (let w = 0; w < 6; w++) {
    for (const sess of r.weeks[w].sessions) {
      const id = w + sess.id;
      store2.getDb().drafts[id] = { sets: { '0.0': { lb: '1', rep: '10', done: true, name: 'Test' } }, short: false, notes: '', enjoy: '', names: {}, rest: 0 };
      assert.ok(store2.finishWorkout(id));
    }
    if (w < 5) store2.getDb().week++;
  }
  assert.equal(getLevel(store2.getDb()), 17);
  assert.equal(getStage(store2.getDb()), 2);
});

test('Multi-tab storage event rejects bad JSON and preserves active draft', () => {
  const store = createStore(makeMemoryStorage());
  store.getDb().pet = 0;
  store.getDb().drafts['0A'] = { sets: { '0.0': { lb: '45', rep: '8', done: true, name: 'Incline machine press' } }, short: false, notes: '', enjoy: '', names: {}, rest: 0 };

  assert.equal(store.applyExternalStorage('{not valid json', '0A').ok, false);
  assert.equal(store.applyExternalStorage(JSON.stringify({ hello: 'world' }), '0A').ok, false);
  assert.equal(store.getDb().drafts['0A'].sets['0.0'].lb, '45');

  const ok = store.applyExternalStorage(JSON.stringify({ ...store.getDb(), hearts: 7, drafts: {} }), '0A');
  assert.equal(ok.ok, true);
  assert.equal(ok.preservedDraft, true);
  assert.equal(store.getDb().hearts, 7);
  assert.equal(store.getDb().drafts['0A'].sets['0.0'].lb, '45');
});

test('v2 save migrates cleanly to v3, preserves Phase 1 data, and backfills cleared badges', () => {
  const custom = buildCartridgeFromDraft(Object.assign(createBuilderDraft(null), { regionName: 'Sky Dock', weekCount: 2 }));
  assert.equal(custom.ok, true);
  const v2 = {
    schemaVersion: 2,
    pet: 2,
    sound: false,
    week: 1,
    start: '2026-12-28',
    hearts: 4,
    activeRegionId: 'back-to-bodybuilding-v1',
    logs: {
      '0A': { sets: { '0.0': { lb: '30', rep: '10', done: true, name: 'Incline machine press' } }, short: false, time: 1700000000100 },
      '0B': { sets: { '0.0': { lb: '40', rep: '10', done: true, name: 'Close-grip lat pulldown' } }, short: true, time: 1700000000200 }
    },
    drafts: {
      '1A': { sets: { '0.0': { lb: '35', rep: '9', done: true, name: 'Leg press' } }, short: false, notes: 'keep', enjoy: '', names: {}, rest: 0 }
    },
    frontierStamps: [{ id: 's1', frontierId: 'frontier-push', title: 'Push', stamp: 'Forge Stamp', time: 1700000000300 }],
    frontierLogs: [{ id: 's1', frontierId: 'frontier-push', title: 'Push', stamp: 'Forge Stamp', sets: { '0.0': { lb: '20', rep: '10', done: true, name: 'Flat machine chest press' } }, time: 1700000000300 }],
    customRegions: [custom.cartridge],
    regionProgress: {},
    past: []
  };
  const migrated = migrateSave(v2);
  assert.equal(migrated.schemaVersion, 3);
  assert.equal(migrated.trainerName, 'Trainer');
  assert.equal(migrated.activeMap, 'grove-camp');
  assert.deepEqual(migrated.seenStoryBeats, {});
  assert.equal(migrated.overworldPos['grove-camp'].x, 7);
  assert.equal(migrated.customRegions.length, 1);
  assert.equal(migrated.frontierStamps.length, 1);
  assert.equal(migrated.drafts['1A'].sets['0.0'].lb, '35');
  assert.equal(getBadgeRecord(migrated, 'back-to-bodybuilding-v1', 'dewdrop')?.tier, 'bronze');
  assert.equal(getTotalBadges(migrated), 1);

  const check = validateSaveBackup(v2, migrateSave({ logs: {} }));
  assert.equal(check.ok, true);
  assert.equal(check.save.schemaVersion, 3);
  assert.equal(check.summary.totalBadges, 1);
});

test('Overworld tile collision, BFS pathfinding, map transitions, and NPC interaction triggers', () => {
  const camp = createGroveCampMap();
  assert.equal(canMoveTo(camp, camp.spawn.x, camp.spawn.y), true);
  assert.equal(canMoveTo(camp, 0, 0), false, 'Border tree must be solid');
  assert.equal(canMoveTo(camp, 0, 9), false, 'South water must be solid');
  assert.equal(canMoveTo(camp, 3, 1), false, 'Training Hall wall must be solid');
  assert.equal(canMoveTo(camp, 11, 5), false, 'Rival Koa prop must be solid');
  assert.equal(canMoveTo(camp, 7, 8), true, 'Ferry pier must be walkable');

  const pathToFerry = findPath(camp, 7, 5, 7, 8);
  assert.ok(Array.isArray(pathToFerry) && pathToFerry.length > 0);
  assert.deepEqual(pathToFerry[pathToFerry.length - 1], { x: 7, y: 8 });

  const koa = camp.interactables.find(it => it.action === 'rival');
  const approachKoa = findApproachPath(camp, 7, 5, koa);
  assert.ok(Array.isArray(approachKoa) && approachKoa.length > 0);
  const nearHall = getNearbyInteractable(camp, 4, 3, 'up');
  assert.equal(nearHall?.action, 'train');
  const nearMatch = getNearbyInteractable(camp, 11, 4, 'up');
  assert.equal(nearMatch?.action, 'match');
  const nearBoard = getNearbyInteractable(camp, 8, 3, 'up');
  assert.equal(nearBoard?.action, 'board');

  const island = createIslandMap(getRegionById('cinderforge-ppl-v1'), 2);
  assert.equal(island.theme, 'cinder');
  assert.equal(island.name, 'Basalt Steps');
  assert.equal(canMoveTo(island, 0, 5), false, 'Island water edge must be solid');
  assert.equal(getNearbyInteractable(island, 7, 4, 'up')?.action, 'master');
  assert.equal(getNearbyInteractable(island, 12, 5, 'up')?.action, 'wild-route');
  assert.equal(getNearbyInteractable(island, 7, 8, 'down')?.action, 'return-camp');

  const store = createStore(makeMemoryStorage());
  assert.equal(store.setActiveMap('island', { x: 7, y: 7, dir: 'up' }), true);
  assert.equal(store.getDb().activeMap, 'island');
  assert.equal(store.setOverworldPos('island', 8, 5, 'right', true), true);
  assert.equal(store.getDb().overworldPos.island.x, 8);
  assert.equal(store.setActiveMap('grove-camp'), true);
  assert.equal(store.getDb().activeMap, 'grove-camp');
});

test('Story beats cover Region 1 arc, deduplicate seen beats, and provide fallbacks for all Regions', () => {
  const verdant = getRegionById('back-to-bodybuilding-v1');
  const welcome = getStoryBeat(verdant, 'welcome', 0);
  assert.ok(welcome.length >= 2);
  assert.ok(welcome.some(l => l.speaker.includes('Koa')));

  for (let w = 0; w < 6; w++) {
    const a = getStoryBeat(verdant, 'trailA', w);
    const b = getStoryBeat(verdant, 'dojoB', w);
    const r = getStoryBeat(verdant, 'rival', w);
    assert.ok(a.length >= 1 && a[0].speaker === verdant.badges[w].master);
    assert.ok(b.some(l => l.text.includes(verdant.badges[w].name)));
    assert.ok(r.length >= 1 && r[0].speaker === 'Rival Koa');
    if (w >= 2) {
      const c = getStoryBeat(verdant, 'optionalC', w);
      assert.ok(c.length >= 1);
    }
  }

  // Fallback story beats for other premade regions + custom region
  for (const reg of PREMADE_REGIONS.filter(r => r.id !== verdant.id)) {
    const m = getStoryBeat(reg, 'dojoB', 0);
    assert.ok(m[0].text.includes(reg.badges[0].name));
    assert.equal(m[0].speaker, reg.badges[0].master);
  }
  const customDraft = createBuilderDraft(null);
  customDraft.regionName = 'Coral Loft';
  const customReg = buildCartridgeFromDraft(customDraft).cartridge;
  const customBeat = getStoryBeat(customReg, 'dojoB', 0);
  assert.ok(customBeat[0].text.includes(customReg.badges[0].name));

  // Deduplication
  const store = createStore(makeMemoryStorage());
  const key = storyBeatKey(verdant.id, 'welcome');
  assert.equal(hasStoryBeat(store.getDb(), key), false);
  assert.equal(store.markStoryBeatSeen(key), true);
  assert.equal(hasStoryBeat(store.getDb(), key), true);
  assert.equal(store.markStoryBeatSeen(key), false);
});

test('Badge awarding, Master Circuit tier upgrades, Trainer Name, and Rank progression', () => {
  const store = createStore(makeMemoryStorage());
  store.getDb().pet = 1;
  assert.equal(sanitizeTrainerName('   '), 'Trainer');
  assert.equal(store.setTrainerName('  Milo  '), 'Milo');
  assert.equal(store.getDb().trainerName, 'Milo');
  assert.equal(getTrainerRank(store.getDb()).name, 'Rookie');

  const finishWeek = (wIdx, short = false) => {
    for (const s of ['A', 'B']) {
      const k = wIdx + s;
      store.getDb().drafts[k] = { sets: { '0.0': { lb: '20', rep: '10', done: true, name: 'Test' } }, short, notes: '', enjoy: '', names: {}, rest: 0 };
      const res = store.finishWorkout(k);
      assert.ok(res);
      if (s === 'B') return res;
    }
  };

  // Cycle 1 -> Bronze
  const w0Res = finishWeek(0, true);
  assert.equal(w0Res.badgeAward?.isNew, true);
  assert.equal(w0Res.badgeAward?.record.tier, 'bronze');
  for (let w = 1; w < 6; w++) {
    store.getDb().week = w;
    finishWeek(w);
  }
  assert.equal(getTotalBadges(store.getDb()), 6);
  assert.equal(getTrainerRank(store.getDb()).name, 'Regional Champion');

  // Cycle 2 -> Silver
  assert.equal(store.startNewCycle(), true);
  assert.equal(getTotalBadges(store.getDb()), 6, 'Badges remain after starting Master Circuit');
  const c2w0 = finishWeek(0);
  assert.equal(c2w0.badgeAward?.upgraded, true);
  assert.equal(c2w0.badgeAward?.record.tier, 'silver');

  // Cycle 3 -> Gold
  for (let w = 1; w < 6; w++) { store.getDb().week = w; finishWeek(w); }
  assert.equal(store.startNewCycle(), true);
  const c3w0 = finishWeek(0);
  assert.equal(c3w0.badgeAward?.record.tier, 'gold');

  // Cycle 4 -> Starlight
  for (let w = 1; w < 6; w++) { store.getDb().week = w; finishWeek(w); }
  assert.equal(store.startNewCycle(), true);
  const c4w0 = finishWeek(0);
  assert.equal(c4w0.badgeAward?.record.tier, 'starlight');
  assert.equal(getTrainerRank(store.getDb()).name, 'Grand Warden');
});
