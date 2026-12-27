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
  hasStoryBeat,
  dayOffset,
  periodLabel,
  shortDateISO,
  getNextRecoveryDate
} from '../src/state/selectors.js';
import {
  isActivityBlockingUpdate,
  shouldShowUpdateBanner,
  isIosSafari,
  isStandaloneDisplay,
  computeRestRemaining,
  formatRestClock,
  createPwaController
} from '../src/state/pwa.js';
import {
  createGroveCampMap,
  createGrovePlazaMap,
  createIslandMap,
  canMoveTo,
  findPath,
  findApproachPath,
  getNearbyInteractable
} from '../src/world/maps.js';
import {
  RAID_BOSS_MAX_HP,
  RAID_STRIKE_DAMAGE,
  ROAMING_TITANS,
  applyRaidStrikeToBoss,
  buildTitanPracticeTeam,
  getIsoWeekKey,
  getWeeklyTitan
} from '../src/data/raids.js';
import { buildProfilePayload, compareSaves } from '../src/net/sync.js';
import { CHEER_COOLDOWN_MS, createPlazaSession, createPlazaStateReducer } from '../src/net/plaza.js';
import { getStoryBeat, storyBeatKey } from '../src/data/story.js';
import {
  ABILITIES,
  CAMP_DECOR,
  MANUALS,
  MOVES,
  SPECIES,
  STAB_MULTIPLIER,
  WILD_FAMILY_IDS,
  createLiftlingInstance,
  getEffectiveStats,
  getTypeMultiplier,
  getUnlockedMovesForLevel
} from '../src/data/creatures.js';
import {
  buildDojoTeam,
  buildWildEncounter,
  computeDamage,
  createBattle,
  createBattleUnit,
  getBefriendChance,
  resolveTurn,
  stageMultiplier
} from '../src/battle/engine.js';
import {
  createBuilderDraft,
  addBuilderSession,
  removeBuilderSession,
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
  assert.equal(PREMADE_REGIONS.length, 6);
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
  assert.equal(addExerciseToBuilderSession(draft, 'goblet-squat'), true);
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
  const skyDraft = Object.assign(createBuilderDraft(null), { regionName: 'Sky Dock', weekCount: 2 });
  addExerciseToBuilderSession(skyDraft, 'goblet-squat');
  const custom = buildCartridgeFromDraft(skyDraft);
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
  assert.equal(migrated.schemaVersion, SAVE_SCHEMA_VERSION);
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
  assert.equal(check.save.schemaVersion, SAVE_SCHEMA_VERSION);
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
  addExerciseToBuilderSession(customDraft, 'goblet-squat');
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

test('Phase 3: v3 -> v4 migration backfills roster, party, level-appropriate moves, inventory, decor & stickers', () => {
  const v3 = {
    schemaVersion: 3,
    pet: 0, // Leaf starter
    hearts: 5,
    week: 2,
    start: '2026-12-28',
    trainerName: 'Fern',
    logs: {
      '0A': { sets: { '0.0': { lb: '20', rep: '10', done: true, name: 'Test' } }, short: false, time: 1700000001 },
      '0B': { sets: { '0.0': { lb: '20', rep: '10', done: true, name: 'Test' } }, short: true, time: 1700000002 },
      '1A': { sets: { '0.0': { lb: '20', rep: '10', done: true, name: 'Test' } }, short: false, time: 1700000003 },
      '1B': { sets: { '0.0': { lb: '20', rep: '10', done: true, name: 'Test' } }, short: false, time: 1700000004 },
      '2A': { sets: { '0.0': { lb: '20', rep: '10', done: true, name: 'Test' } }, short: false, time: 1700000005 }
    }
  };
  const m = migrateSave(v3);
  assert.equal(m.schemaVersion, SAVE_SCHEMA_VERSION);
  assert.equal(getLevel(m), 6);
  assert.equal(m.roster.length, 1);
  assert.equal(m.roster[0].uid, 'starter-0');
  assert.equal(m.roster[0].speciesId, 'mossbell'); // Evolved at Lv.5
  assert.deepEqual(m.party, ['starter-0']);
  const expectedUnlocked = getUnlockedMovesForLevel('mossbell', 6);
  assert.deepEqual(m.roster[0].unlockedMoves, expectedUnlocked);
  assert.ok(m.roster[0].activeMoves.length <= 4 && m.roster[0].activeMoves.length >= 1);
  assert.equal(m.inventory.cloverDew, 2);
  assert.equal(m.inventory.warmTea, 1);
  assert.equal(m.inventory.groveTreat, 3);
  assert.deepEqual(m.inventory.manuals, []);
  assert.deepEqual(m.campDecor, { owned: [], placed: [] });
  assert.deepEqual(m.stickers, []);

  // Validation rejects invalid roster/party shapes
  assert.equal(validateSaveBackup({ ...m, party: ['a', 'b', 'c', 'd', 'e'] }).ok, false);
  assert.equal(validateSaveBackup({ ...m, roster: [{ uid: 'x', speciesId: 'not-real' }] }).ok, false);
  assert.equal(validateSaveBackup({ ...m, inventory: 'bad' }).ok, false);

  // Summary & fingerprint reflect v4 fields
  const diff = validateSaveBackup({ ...m, stickers: ['first-befriend'] }, m);
  assert.equal(diff.ok, true);
  assert.equal(diff.summary.stickersCount, 1);
  assert.equal(diff.summary.rosterCount, 1);
});

test('Phase 3: Elemental type chart, dual-type stacking, STAB, and deterministic stat formulas', () => {
  // Single-type matchups from docs/CREATURES.md
  assert.equal(getTypeMultiplier('Leaf', ['Water']), 2);
  assert.equal(getTypeMultiplier('Leaf', ['Stone']), 2);
  assert.equal(getTypeMultiplier('Leaf', ['Fire']), 0.5);
  assert.equal(getTypeMultiplier('Leaf', ['Glow']), 1);
  assert.equal(getTypeMultiplier('Fire', ['Leaf']), 2);
  assert.equal(getTypeMultiplier('Fire', ['Gale']), 2);
  assert.equal(getTypeMultiplier('Water', ['Fire']), 2);
  assert.equal(getTypeMultiplier('Water', ['Stone']), 2);
  assert.equal(getTypeMultiplier('Stone', ['Fire']), 2);
  assert.equal(getTypeMultiplier('Stone', ['Glow']), 2);
  assert.equal(getTypeMultiplier('Gale', ['Leaf']), 2);
  assert.equal(getTypeMultiplier('Gale', ['Glow']), 2);
  assert.equal(getTypeMultiplier('Glow', ['Water']), 2);
  assert.equal(getTypeMultiplier('Glow', ['Gale']), 2);
  assert.equal(getTypeMultiplier('Glow', ['Stone']), 0.5);

  // Dual-type stacking
  assert.equal(getTypeMultiplier('Leaf', ['Water', 'Stone']), 4);
  assert.equal(getTypeMultiplier('Leaf', ['Fire', 'Gale']), 0.25);
  assert.equal(getTypeMultiplier('Leaf', ['Water', 'Fire']), 1);

  // Exact stat formulas from docs/CREATURES.md
  const stats = getEffectiveStats('mossby', 5);
  assert.equal(stats.hp, Math.floor(((52 * 2) * 5) / 40) + 5 + 18);
  assert.equal(stats.atk, Math.floor(((48 * 2) * 5) / 45) + 6);
  assert.equal(stats.spe, Math.floor(((46 * 2) * 5) / 45) + 6);

  // Stage multiplier bounds (±20% per stage, clamped [0.5, 2.0])
  assert.equal(stageMultiplier(-4), 0.5);
  assert.equal(stageMultiplier(-2), 0.6);
  assert.equal(stageMultiplier(0), 1);
  assert.equal(stageMultiplier(4), 1.8);
  assert.equal(STAB_MULTIPLIER, 1.25);
});

test('Phase 3: Deterministic combat engine covers damage, crits, abilities, statuses, priority, switching, item caps & befriending', () => {
  // Always-high RNG vs no-crit RNG
  const noCritRng = () => 0.99;
  const alwaysCritRng = () => 0.0;

  const mossby = createBattleUnit(createLiftlingInstance({ uid: 'p1', speciesId: 'mossby', level: 5 }), 5, 'player');
  const dewkit = createBattleUnit(createLiftlingInstance({ uid: 'e1', speciesId: 'dewkit', level: 5 }), 5, 'enemy');
  const plumbit = createBattleUnit(createLiftlingInstance({ uid: 'e2', speciesId: 'plumbit', level: 5 }), 5, 'enemy');

  // Super effective Leaf vs Water with STAB
  const leafRes = computeDamage(mossby, dewkit, MOVES['vine-whip'], noCritRng);
  assert.equal(leafRes.typeMult, 2);
  assert.equal(leafRes.stab, true);
  assert.equal(leafRes.crit, false);
  assert.ok(leafRes.damage > 0);

  // Crit deals ~1.5x and ignores positive DEF buff
  const buffedFoe = { ...dewkit, stages: { ...dewkit.stages, def: 2 } };
  const normalHit = computeDamage(mossby, buffedFoe, MOVES['vine-whip'], () => 0.5);
  const critHit = computeDamage(mossby, buffedFoe, MOVES['vine-whip'], alwaysCritRng);
  assert.equal(critHit.crit, true);
  assert.ok(critHit.damage > normalHit.damage * 1.5);

  // Pebble Shell blocks critical hits
  const shellCrit = computeDamage(mossby, plumbit, MOVES['vine-whip'], alwaysCritRng);
  assert.equal(shellCrit.crit, false);

  // Rallied boosts next damaging move by 30%
  const rallied = { ...mossby, status: 'rallied' };
  const baseDmg = computeDamage(mossby, dewkit, MOVES['vine-whip'], noCritRng).damage;
  const ralDmg = computeDamage(rallied, dewkit, MOVES['vine-whip'], noCritRng).damage;
  assert.ok(ralDmg > baseDmg);

  // Soaked boosts incoming Leaf/Glow damage by 20%
  const soakedFoe = { ...dewkit, status: 'soaked' };
  const soakedDmg = computeDamage(mossby, soakedFoe, MOVES['vine-whip'], noCritRng).damage;
  assert.ok(soakedDmg > baseDmg);

  // Priority move moves first even if slower
  const slow = createBattleUnit(createLiftlingInstance({ uid: 's', speciesId: 'plumbit', level: 3 }), 3, 'player');
  slow.moves = ['quick-flutter'];
  slow.pp = { 'quick-flutter': 20 };
  const fast = createBattleUnit(createLiftlingInstance({ uid: 'f', speciesId: 'breezow', level: 3 }), 3, 'enemy');
  fast.moves = ['breeze-nip'];
  fast.pp = { 'breeze-nip': 20 };
  const priBattle = createBattle({ mode: 'wild', playerTeam: [slow], enemyTeam: [fast], rng: () => 0.99 });
  const priRes = resolveTurn(priBattle, { type: 'move', moveId: 'quick-flutter' }, { type: 'move', moveId: 'breeze-nip' });
  assert.equal(priRes.ok, true);
  assert.ok(priRes.logs[0].includes('Quick Flutter'), `Expected priority move first, got: ${priRes.logs[0]}`);

  // Scorch & Tangled end-of-turn + Briar Guard recoil (rng 0.5 hits 95% acc without crit)
  const thornip = createBattleUnit(createLiftlingInstance({ uid: 't', speciesId: 'thornip', level: 5 }), 5, 'enemy');
  const attacker = createBattleUnit(createLiftlingInstance({ uid: 'a', speciesId: 'cinder', level: 5 }), 5, 'player');
  attacker.moves = ['cinder-kick'];
  attacker.pp = { 'cinder-kick': 18 };
  const recoilBattle = createBattle({ mode: 'wild', playerTeam: [attacker], enemyTeam: [thornip], rng: () => 0.5 });
  const hpBefore = attacker.hp;
  const rRes = resolveTurn(recoilBattle, { type: 'move', moveId: 'cinder-kick' }, { type: 'move', moveId: 'clover-tap' });
  assert.ok(rRes.logs.some(l => l.includes('Briar Guard')));
  assert.ok(recoilBattle.playerTeam[0].hp < hpBefore);

  // Dojo heal item cap enforcement
  const dojoCfg = buildDojoTeam({ id: 'back-to-bodybuilding-v1', badges: [{ id: 'dewdrop', name: 'Dewdrop Badge', island: 'Daisy Lake', master: 'Master Lin' }] }, 0, 5);
  const dojoBtl = createBattle({ ...dojoCfg, mode: 'dojo', playerTeam: [mossby], rng: () => 0.99 });
  assert.equal(resolveTurn(dojoBtl, { type: 'item', itemId: 'cloverDew' }, { type: 'move', moveId: 'splash-pop' }).ok, true);
  assert.equal(resolveTurn(dojoBtl, { type: 'item', itemId: 'cloverDew' }, { type: 'move', moveId: 'splash-pop' }).ok, true);
  const capped = resolveTurn(dojoBtl, { type: 'item', itemId: 'cloverDew' }, { type: 'move', moveId: 'splash-pop' });
  assert.equal(capped.ok, false);

  // Befriend chance scales with lower HP & status
  const wildFull = createBattleUnit(createLiftlingInstance({ uid: 'w', speciesId: 'dewkit', level: 3 }), 3, 'enemy');
  const chanceFull = getBefriendChance(wildFull);
  wildFull.hp = 1;
  wildFull.status = 'tangled';
  const chanceWeak = getBefriendChance(wildFull);
  assert.ok(chanceWeak > chanceFull);

  // Successful Grove Treat befriend
  const wildCfg = buildWildEncounter({ id: 'back-to-bodybuilding-v1', badges: [{ island: 'Daisy Lake' }] }, 0, 3, () => 0.1);
  const wildBtl = createBattle({ ...wildCfg, mode: 'wild', playerTeam: [mossby], rng: () => 0.01 });
  const bef = resolveTurn(wildBtl, { type: 'item', itemId: 'groveTreat' });
  assert.equal(bef.ok, true);
  assert.equal(wildBtl.status, 'befriended');
  assert.ok(WILD_FAMILY_IDS.includes(wildBtl.befriendedSpecies));
});

test('Phase 3: Party Manager, Move Bench, Manual teaching, Level-Up prompts, Shop Decor & Battle Arena (no XP)', () => {
  const store = createStore(makeMemoryStorage());
  assert.equal(store.adoptStarter(0), true);
  assert.equal(store.getDb().party.length, 1);

  // Befriend wild Liftlings up to 5 total -> 4 max in party
  const added1 = store.addLiftlingToRoster('dewkit');
  const added2 = store.addLiftlingToRoster('baskit');
  const added3 = store.addLiftlingToRoster('plumbit');
  const added4 = store.addLiftlingToRoster('breezow');
  assert.equal(added1.addedToParty, true);
  assert.equal(added2.addedToParty, true);
  assert.equal(added3.addedToParty, true);
  assert.equal(added4.addedToParty, false); // Party cap 4!
  assert.equal(store.getDb().party.length, 4);
  assert.equal(store.getDb().roster.length, 5);
  assert.ok(store.getDb().stickers.includes('first-befriend'));
  assert.ok(store.getDb().stickers.includes('party-full'));

  // Set Lead Partner to wild Liftling & rename
  assert.equal(store.setLeadPartner(added1.instance.uid), true);
  assert.equal(store.getDb().party[0], added1.instance.uid);
  assert.equal(store.renameLiftling(added1.instance.uid, 'Puddle'), 'Puddle');
  assert.equal(store.getDb().roster.find(r => r.uid === added1.instance.uid).nickname, 'Puddle');

  // Move Bench: cannot drop below 1 move, can remove/equip/reorder/swap
  const starterUid = 'starter-0';
  const st = store.getDb().roster.find(r => r.uid === starterUid);
  assert.equal(st.activeMoves.length, 2); // clover-tap, canopy-tuck at Lv.1
  assert.equal(store.removeMove(starterUid, st.activeMoves[0]).ok, true);
  assert.equal(store.removeMove(starterUid, st.activeMoves[0]).ok, false); // min 1!
  assert.equal(store.equipMove(starterUid, 'clover-tap').ok, true);
  assert.equal(store.reorderMove(starterUid, 1, 0).ok, true);

  // Level up through workouts -> auto-equip until 4 moves, then prompt!
  for (const k of ['0A', '0B', '1A']) {
    store.getDb().drafts[k] = { sets: { '0.0': { lb: '20', rep: '10', done: true, name: 'Test' } }, short: true, notes: '', enjoy: '', names: {}, rest: 0 };
    const wRes = store.finishWorkout(k);
    assert.ok(wRes);
  }
  // At Lv.4 -> starter has 4 active moves (clover-tap, canopy-tuck, vine-whip, sprout-cheer)
  assert.equal(getLevel(store.getDb()), 4);
  assert.equal(st.activeMoves.length, 4);

  // Hit Lv.5 -> starter evolves to Mossbell; hit Lv.6 -> Bramble Bind prompts because 4 slots full!
  store.getDb().week = 1;
  store.getDb().drafts['1B'] = { sets: { '0.0': { lb: '20', rep: '10', done: true, name: 'Test' } }, short: true, notes: '', enjoy: '', names: {}, rest: 0 };
  const lv5Res = store.finishWorkout('1B');
  assert.equal(lv5Res.newLevel, 5);
  assert.ok(lv5Res.evolutions.some(e => e.toName === 'Mossbell'));
  assert.equal(st.speciesId, 'mossbell');

  store.getDb().week = 2;
  store.getDb().drafts['2A'] = { sets: { '0.0': { lb: '20', rep: '10', done: true, name: 'Test' } }, short: true, notes: '', enjoy: '', names: {}, rest: 0 };
  const lv6Res = store.finishWorkout('2A');
  assert.equal(lv6Res.newLevel, 6);
  assert.ok(lv6Res.movePrompts.some(p => p.uid === starterUid && p.moveId === 'bramble-bind'));
  assert.equal(store.swapMove(starterUid, 0, 'bramble-bind').ok, true);
  assert.ok(st.activeMoves.includes('bramble-bind'));
  assert.ok(st.unlockedMoves.includes('clover-tap')); // old move kept safely in Bench!

  // Camp Shop: buy & teach Training Manual + buy & toggle Camp Decor
  const xpBeforeArena = getCount(store.getDb()) * 100;
  for (let i = 0; i < 3; i++) {
    const rw = store.recordBattleResult('arena', 'won');
    assert.equal(rw.hearts, 1);
  }
  assert.equal(getCount(store.getDb()) * 100, xpBeforeArena, 'Battle Arena must grant ZERO workout XP');
  assert.ok(store.getDb().stickers.includes('arena-champ'));
  assert.ok(store.getDb().inventory.manuals.length >= 1, 'Arena awards a Training Manual on win #2');

  const firstManual = store.getDb().inventory.manuals[0];
  assert.equal(store.teachManual(starterUid, firstManual).ok, true);
  assert.ok(store.getDb().stickers.includes('manual-pro'));

  assert.equal(store.buyShopItem('decor', CAMP_DECOR[0].id).ok, true);
  assert.ok(store.getDb().campDecor.owned.includes(CAMP_DECOR[0].id));
  assert.ok(store.getDb().campDecor.placed.includes(CAMP_DECOR[0].id));
  const campWithDecor = createGroveCampMap(store.getDb().campDecor.placed);
  assert.ok(campWithDecor.props.some(p => p.type === `decor-${CAMP_DECOR[0].id}`));
  assert.equal(store.toggleDecorPlaced(CAMP_DECOR[0].id).placed, false);
  assert.equal(store.toggleDecorPlaced(CAMP_DECOR[0].id).placed, true);
  assert.ok(store.getDb().stickers.includes('camp-stylist'));
});

test('Phase 4: DST spring-forward and fall-back date stability across 6-week schedules and recovery days', () => {
  // US Spring-forward 2026 starts March 8 (week starts March 2 -> crosses Mar 8)
  const springStart = '2026-03-02';
  const expectedSpringPeriods = [
    '3.2-3.8',
    '3.9-3.15',
    '3.16-3.22',
    '3.23-3.29',
    '3.30-4.5',
    '4.6-4.12'
  ];
  for (let w = 0; w < 6; w++) {
    assert.equal(periodLabel(springStart, w), expectedSpringPeriods[w]);
    const startD = dayOffset(springStart, w * 7);
    assert.equal(startD.getHours(), 12, `Week ${w} spring-forward start should remain noon local`);
  }
  assert.equal(shortDateISO(dayOffset('2026-03-07', 1)), '2026-03-08');
  assert.equal(shortDateISO(dayOffset('2026-03-07', 2)), '2026-03-09');

  // US Fall-back 2026 occurs November 1 (week starts Oct 26 -> crosses Nov 1)
  const fallStart = '2026-10-26';
  const expectedFallPeriods = [
    '10.26-11.1',
    '11.2-11.8',
    '11.9-11.15',
    '11.16-11.22',
    '11.23-11.29',
    '11.30-12.6'
  ];
  for (let w = 0; w < 6; w++) {
    assert.equal(periodLabel(fallStart, w), expectedFallPeriods[w]);
    const startD = dayOffset(fallStart, w * 7);
    assert.equal(startD.getHours(), 12, `Week ${w} fall-back start should remain noon local`);
  }
  assert.equal(shortDateISO(dayOffset('2026-10-31', 1)), '2026-11-01');
  assert.equal(shortDateISO(dayOffset('2026-10-31', 2)), '2026-11-02');

  // Recovery-day gate across DST boundaries lands cleanly on local midnight +2 calendar days
  const springVisit = new Date(2026, 2, 7, 23, 30, 0).getTime(); // Sat Mar 7 11:30pm
  const springRec = getNextRecoveryDate({ logs: { '0A': { time: springVisit } } });
  assert.equal(shortDateISO(springRec), '2026-03-09');
  assert.equal(springRec.getHours(), 0);
  assert.equal(springRec.getMinutes(), 0);

  const fallVisit = new Date(2026, 9, 31, 23, 30, 0).getTime(); // Sat Oct 31 11:30pm
  const fallRec = getNextRecoveryDate({ logs: { '0A': { time: fallVisit } } });
  assert.equal(shortDateISO(fallRec), '2026-11-02');
  assert.equal(fallRec.getHours(), 0);
  assert.equal(fallRec.getMinutes(), 0);
});

test('Phase 4: Rest timer recovery from wall-clock timestamps after phone lock / long tab sleep', () => {
  const start = 1_700_000_000_000;
  const restEnd = start + 120_000; // 2:00 rest

  assert.equal(computeRestRemaining(restEnd, start), 120);
  assert.equal(formatRestClock(120), 'Rest 2:00');

  // Mid-countdown wakeup after 45.2s sleep -> 75s remaining (1:15)
  const mid = computeRestRemaining(restEnd, start + 45_200);
  assert.equal(mid, 75);
  assert.equal(formatRestClock(mid), 'Rest 1:15');

  // Just before finish
  assert.equal(computeRestRemaining(restEnd, start + 119_001), 1);
  assert.equal(formatRestClock(1), 'Rest 0:01');

  // Past end after 15-minute phone lock -> clamps cleanly to 0
  assert.equal(computeRestRemaining(restEnd, start + 900_000), 0);
  assert.equal(computeRestRemaining(0, start), 0);
  assert.equal(computeRestRemaining(null, start), 0);
});

test('Phase 4: Update-deferral guard never interrupts active workouts or battles, plus iOS/standalone detection', () => {
  assert.equal(isActivityBlockingUpdate({ activeWorkoutId: null, battleActive: false }), false);
  assert.equal(isActivityBlockingUpdate({ activeWorkoutId: '0A', battleActive: false }), true);
  assert.equal(isActivityBlockingUpdate({ activeWorkoutId: null, battleActive: true }), true);

  assert.equal(shouldShowUpdateBanner({ updateReady: false, activeWorkoutId: null, battleActive: false }), false);
  assert.equal(shouldShowUpdateBanner({ updateReady: true, activeWorkoutId: null, battleActive: false }), true);
  assert.equal(shouldShowUpdateBanner({ updateReady: true, activeWorkoutId: '0A', battleActive: false }), false);
  assert.equal(shouldShowUpdateBanner({ updateReady: true, activeWorkoutId: null, battleActive: true }), false);

  // Controller refuses to post SKIP_WAITING while busy
  let busy = true;
  const posted = [];
  const pwa = createPwaController({
    win: { addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false }), location: { reload() {} } },
    nav: { onLine: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1', platform: 'iPhone', maxTouchPoints: 5 },
    isProd: false,
    isBusy: () => busy
  });
  assert.equal(pwa.getState().showIosHint, true);
  assert.equal(isIosSafari('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) CriOS/130.0 Safari/604.1', 'iPhone', 5), false);
  assert.equal(isStandaloneDisplay({ matchMedia: () => ({ matches: true }) }, {}), true);

  pwa._setWaitingForTest({ postMessage: msg => posted.push(msg) });
  assert.equal(pwa.shouldShowUpdate(), false);
  assert.deepEqual(pwa.applyUpdate(), { ok: false, reason: 'busy' });
  assert.equal(posted.length, 0);

  busy = false;
  assert.equal(pwa.shouldShowUpdate(), true);
  assert.deepEqual(pwa.applyUpdate(), { ok: true });
  assert.deepEqual(posted, [{ type: 'SKIP_WAITING' }]);
});

test('Phase 4: Legacy v1, v2, v3, and v4 liftlings.v1 saves migrate and load cleanly', () => {
  const v1 = {
    pet: 0,
    week: 0,
    start: '2026-03-02',
    hearts: 2,
    logs: { '0A': { sets: { '0.0': { lb: '20', rep: '10', done: true, name: 'Leg press' } }, short: true, time: 1700000001 } }
  };
  const v2 = { ...v1, schemaVersion: 2, activeRegionId: 'back-to-bodybuilding-v1', frontierLogs: [], frontierStamps: [], customRegions: [] };
  const v3 = { ...v2, schemaVersion: 3, trainerName: 'KoaFan', activeMap: 'island', seenStoryBeats: { b: 1 } };
  const v4 = migrateSave(v3);

  for (const [label, sample] of [['v1', v1], ['v2', v2], ['v3', v3], ['v4', v4]]) {
    const store = createStore(makeMemoryStorage(sample));
    const db = store.getDb();
    assert.equal(db.schemaVersion, SAVE_SCHEMA_VERSION, `${label} should migrate to v${SAVE_SCHEMA_VERSION}`);
    assert.equal(getCount(db), 1, `${label} visit count preserved`);
    assert.equal(getLevel(db), 2, `${label} level preserved`);
    assert.equal(db.hearts, 2, `${label} hearts preserved`);
    assert.equal(db.party.length, 1, `${label} party initialized`);
    assert.equal(db.roster.length, 1, `${label} roster initialized`);
    assert.ok(db.roster[0].activeMoves.length >= 1, `${label} starter has active moves`);
  }
});

test('Phase 5: v1-v4 -> v5 migration adds offline raid strike queue, titles & grove-plaza position', () => {
  const v1 = {
    pet: 1,
    week: 0,
    start: '2026-03-02',
    hearts: 4,
    logs: { '0A': { sets: { '0.0': { lb: '50', rep: '8', done: true, name: 'Bench' } }, short: false, time: 1700000010 } }
  };
  const v2 = { ...v1, schemaVersion: 2, activeRegionId: 'back-to-bodybuilding-v1', frontierLogs: [], frontierStamps: [], customRegions: [] };
  const v3 = { ...v2, schemaVersion: 3, trainerName: 'Aria', activeMap: 'grove-camp', seenStoryBeats: { intro: 1 } };
  const v4 = { ...v3, schemaVersion: 4, stickers: ['first-befriend'], arenaWins: 2 };

  for (const [label, sample] of [['v1', v1], ['v2', v2], ['v3', v3], ['v4', v4]]) {
    const migrated = migrateSave(sample);
    assert.equal(migrated.schemaVersion, SAVE_SCHEMA_VERSION, `${label} migrates to the current version`);
    assert.equal(migrated.hearts, 4, `${label} preserves hearts`);
    assert.equal(migrated.pet, 1, `${label} preserves starter`);
    assert.equal(getCount(migrated), 1, `${label} preserves visits`);
    assert.deepEqual(migrated.raidState.pendingStrikes, []);
    assert.deepEqual(migrated.raidState.submittedFingerprints, []);
    assert.equal(migrated.plazaTitle, 'newcomer');
    assert.deepEqual(migrated.unlockedTitles, ['newcomer']);
    assert.ok(migrated.overworldPos['grove-plaza'], `${label} gets grove-plaza spawn`);
    const validCheck = validateSaveBackup(sample, migrateSave({ logs: {} }));
    assert.equal(validCheck.ok, true, `${label} remains valid backup`);
  }

  // Migrated v5 save with pending offline strikes survives round-trip safely
  const v5WithQueue = migrateSave({
    ...v4,
    schemaVersion: 5,
    activeMap: 'grove-plaza',
    unlockedTitles: ['newcomer', 'titan-striker'],
    plazaTitle: 'titan-striker',
    raidState: {
      pendingStrikes: [{ weekKey: '2026-W52', visitFingerprint: 'full:bb:0A:123', sessionKind: 'full', label: 'Workout A', damage: 9999, createdAt: 1700000020 }],
      submittedFingerprints: ['short:bb:0B:100'],
      strikesByWeek: { '2026-W52': 1 }
    }
  });
  assert.equal(v5WithQueue.activeMap, 'grove-plaza');
  assert.equal(v5WithQueue.plazaTitle, 'titan-striker');
  assert.equal(v5WithQueue.raidState.pendingStrikes[0].damage, RAID_STRIKE_DAMAGE, 'Client damage sanitized to flat equal 100');
});

test('Phase 5: Deterministic weekly Titan selection across dates, year rollover & DST boundaries', () => {
  assert.equal(ROAMING_TITANS.length, 6);
  const uniqueTypes = new Set(ROAMING_TITANS.map(t => t.type));
  assert.equal(uniqueTypes.size, 6, 'One unique Titan per elemental type');

  // Same ISO week produces identical weekKey & Titan across DST spring-forward and fall-back
  const preDst = new Date(2026, 2, 7, 10, 0, 0);   // Sat Mar 7 2026
  const postDst = new Date(2026, 2, 8, 22, 0, 0);  // Sun Mar 8 2026 (DST spring forward)
  assert.equal(getIsoWeekKey(preDst), getIsoWeekKey(postDst));
  assert.equal(getWeeklyTitan(preDst).id, getWeeklyTitan(postDst).id);

  const preFall = new Date(2026, 9, 31, 9, 0, 0);  // Sat Oct 31 2026
  const postFall = new Date(2026, 10, 1, 21, 0, 0); // Sun Nov 1 2026 (DST fall back)
  assert.equal(getIsoWeekKey(preFall), getIsoWeekKey(postFall));
  assert.equal(getWeeklyTitan(preFall).id, getWeeklyTitan(postFall).id);

  // Consecutive weeks cycle cleanly across all 6 Titans
  const seen = new Set();
  for (let d = 0; d < 6; d++) {
    const dt = new Date(2026, 0, 5 + d * 7, 12, 0, 0);
    seen.add(getWeeklyTitan(dt).id);
  }
  assert.equal(seen.size, 6, '6 consecutive weeks rotate through all 6 Roaming Titans');

  // Practice Spar builds valid battle team with no workout XP tie-in
  const spar = buildTitanPracticeTeam(getWeeklyTitan('2026-W52'), 4);
  assert.equal(spar.enemyTeam.length, 1);
  assert.equal(spar.allowBefriend, false);
});

test('Phase 5: Flat equal Raid Strike power across Full, Short, Frontier & Custom + idempotent dedupe', () => {
  const store = createStore(makeMemoryStorage());
  assert.equal(store.adoptStarter(0), true);

  // 1) Full workout (heavy weight, 2 sets)
  store.getDb().drafts['0A'] = {
    sets: {
      '0.0': { lb: '300', rep: '12', done: true, name: 'Squat' },
      '0.1': { lb: '300', rep: '12', done: true, name: 'Squat' }
    },
    short: false, notes: '', enjoy: '', names: {}, rest: 0
  };
  const rFull = store.finishWorkout('0A');
  assert.equal(rFull.raidStrike.applied, true);
  assert.equal(rFull.raidStrike.damage, RAID_STRIKE_DAMAGE);
  assert.ok(store.getDb().stickers.includes('raid-first-strike'));
  assert.ok(store.getDb().unlockedTitles.includes('titan-striker'));

  // 2) Short workout (bodyweight 0 lb, 1 set)
  store.getDb().drafts['0B'] = {
    sets: { '0.0': { lb: '0', rep: '5', done: true, name: 'Push-up' } },
    short: true, notes: '', enjoy: '', names: {}, rest: 0
  };
  const rShort = store.finishWorkout('0B');
  assert.equal(rShort.raidStrike.applied, true);
  assert.equal(rShort.raidStrike.damage, RAID_STRIKE_DAMAGE, 'Short bodyweight workout deals EQUAL raid damage');

  // 3) Frontier quick-pick
  const fKey = frontierKey(FRONTIER_WORKOUTS[0].id);
  store.getDb().drafts[fKey] = {
    sets: { '0.0': { lb: '25', rep: '10', done: true, name: 'Press' } },
    short: true, notes: '', enjoy: '', names: {}, rest: 0
  };
  const rFrontier = store.finishWorkout(fKey);
  assert.equal(rFrontier.raidStrike.applied, true);
  assert.equal(rFrontier.raidStrike.damage, RAID_STRIKE_DAMAGE, 'Frontier session deals EQUAL raid damage');
  assert.ok(store.getDb().stickers.includes('raid-co-op-regular'), '3rd strike unlocks Guild Regular sticker');
  assert.ok(store.getDb().unlockedTitles.includes('guild-defender'), '3rd strike unlocks Guild Defender title');

  // 4) Custom Region session
  const draft = createBuilderDraft(null);
  draft.regionName = 'Echo Ridge';
  addExerciseToBuilderSession(draft, 'goblet-squat');
  const customReg = buildCartridgeFromDraft(draft).cartridge;
  assert.equal(store.saveCustomRegion(customReg).ok, true);
  assert.equal(store.switchRegion(customReg.id).ok, true);
  const cKey = '0' + customReg.weeks[0].sessions[0].id;
  store.getDb().drafts[cKey] = {
    sets: { '0.0': { lb: '10', rep: '8', done: true, name: 'Row' } },
    short: false, notes: '', enjoy: '', names: {}, rest: 0
  };
  const rCustom = store.finishWorkout(cKey);
  assert.equal(rCustom.raidStrike.applied, true);
  assert.equal(rCustom.raidStrike.damage, RAID_STRIKE_DAMAGE, 'Custom session deals EQUAL raid damage');

  // Idempotent dedupe: re-queuing same visitFingerprint does NOT double-strike!
  const dup = store.queueRaidStrike({
    sessionKind: 'custom',
    sessionKey: `${customReg.id}:${cKey}`,
    uniqueToken: String(rCustom.record.time),
    label: 'Dup Test',
    now: rCustom.record.time
  });
  assert.equal(dup.applied, false);
  assert.equal(dup.duplicate, true);

  // Pure boss reducer also deduplicates and resets cleanly on defeat
  let boss = { weekKey: '2026-W52', maxHp: RAID_BOSS_MAX_HP, currentHp: 100, defeats: 0, strikes: [] };
  const hit1 = applyRaidStrikeToBoss(boss, { weekKey: '2026-W52', visitFingerprint: 'unique-fp-1', trainerName: 'Lin' });
  assert.equal(hit1.applied, true);
  assert.equal(hit1.defeated, true);
  assert.equal(hit1.boss.defeats, 1);
  assert.equal(hit1.boss.currentHp, RAID_BOSS_MAX_HP);
  const hitDup = applyRaidStrikeToBoss(hit1.boss, { weekKey: '2026-W52', visitFingerprint: 'unique-fp-1', trainerName: 'Lin' });
  assert.equal(hitDup.applied, false);
  assert.equal(hitDup.duplicate, true);

  // Marking strikes submitted clears pending queue and blocks future replays
  const pending = store.getPendingRaidStrikes();
  assert.equal(pending.length, 4);
  store.markRaidStrikesSubmitted([pending[0].visitFingerprint]);
  assert.equal(store.getPendingRaidStrikes().length, 3);
  assert.ok(store.getDb().raidState.submittedFingerprints.includes(pending[0].visitFingerprint));

  // Equipping unlocked Plaza title works; locked title rejected
  assert.equal(store.setPlazaTitle('guild-defender'), true);
  assert.equal(store.getDb().plazaTitle, 'guild-defender');
  assert.equal(store.setPlazaTitle('plaza-friend'), false);

  // Raid Practice Spar grants Hearts only — zero workout XP
  const xpBefore = getCount(store.getDb()) * 100;
  const sparRes = store.recordRaidPracticeWin();
  assert.equal(sparRes.hearts, 1);
  assert.equal(getCount(store.getDb()) * 100, xpBefore);
});

test('Phase 5: Cloud sync conflict detection, validation guards & private-data profile projection', () => {
  const mkSave = (visits, tsBase, extra = {}) => {
    const logs = {};
    for (let i = 0; i < visits; i++) {
      logs[`${Math.floor(i / 2)}${i % 2 === 0 ? 'A' : 'B'}`] = {
        sets: { '0.0': { lb: '45', rep: '10', done: true, name: 'Press' } },
        short: false,
        time: tsBase + i * 1000
      };
    }
    return migrateSave({ pet: 0, trainerName: 'Kai', logs, ...extra });
  };

  const baseTs = 1700000000000;
  const local2 = mkSave(2, baseTs);
  assert.equal(compareSaves(local2, null).status, 'upload-local');
  assert.equal(compareSaves(local2, { save_json: JSON.parse(JSON.stringify(local2)) }).status, 'in-sync');
  assert.equal(compareSaves(local2, { save_json: mkSave(1, baseTs) }).status, 'upload-local');
  assert.equal(compareSaves(local2, { save_json: mkSave(4, baseTs + 50000) }).status, 'download-cloud');
  assert.equal(compareSaves(local2, { save_json: mkSave(2, baseTs + 90000) }).status, 'conflict');
  assert.equal(compareSaves(local2, { save_json: { broken: true } }).status, 'invalid-cloud');

  // Public Plaza profile never exposes workout logs, weights, or drafts
  const pub = buildProfilePayload(local2, 'user-123');
  assert.equal(pub.user_id, 'user-123');
  assert.equal(pub.total_visits, 2);
  assert.equal('logs' in pub, false);
  assert.equal('drafts' in pub, false);
  assert.equal('sets' in pub, false);
});

test('Phase 5: Grove Plaza map, Camp->Plaza walkability, state reducer & mock realtime transport', () => {
  const camp = createGroveCampMap();
  const plazaGate = camp.interactables.find(it => it.action === 'plaza');
  assert.ok(plazaGate, 'Grove Camp has Plaza Gate interactable');
  const walkToGate = findApproachPath(camp, camp.spawn.x, camp.spawn.y, plazaGate);
  assert.ok(Array.isArray(walkToGate) && walkToGate.length > 0, 'Trainer can walk from Camp spawn to Plaza Gate');

  const plazaMap = createGrovePlazaMap(getWeeklyTitan('2026-W52'));
  assert.equal(canMoveTo(plazaMap, 7, 8), true, 'Plaza spawn walkable');
  assert.equal(canMoveTo(plazaMap, 7, 5), false, 'Central fountain solid');
  assert.equal(canMoveTo(plazaMap, 7, 2), false, 'Raid Shrine solid');
  assert.equal(getNearbyInteractable(plazaMap, 7, 3, 'up')?.action, 'raid');
  assert.equal(getNearbyInteractable(plazaMap, 3, 4, 'up')?.action, 'account');
  assert.equal(getNearbyInteractable(plazaMap, 7, 8, 'down')?.action, 'return-camp');

  // Pure reducer tests: presence sync, join, move, emote, cheer cooldown, inspect, leave
  const r = createPlazaStateReducer('self-1');
  r.syncPresence({
    'peer-a': [{ id: 'peer-a', trainerName: 'Lin', x: 4, y: 4, dir: 'down', badgeCount: 5, totalVisits: 10 }],
    'self-1': [{ id: 'self-1', trainerName: 'Me', x: 7, y: 8 }]
  });
  assert.equal(r.listPeers().length, 1, 'Self filtered out of peers list');

  r.join({ id: 'peer-b', trainerName: 'Sol', x: 10, y: 6, dir: 'left' });
  assert.equal(r.listPeers().length, 2);

  r.move({ id: 'peer-a', x: 5, y: 4, dir: 'right' });
  assert.equal(r.getPeer('peer-a').x, 5);
  assert.equal(r.getPeer('peer-a').dir, 'right');

  r.emote({ id: 'peer-b', emoteId: 'wave' }, 1000);
  assert.equal(r.listPeers(1500).find(p => p.id === 'peer-b').emote, 'wave');
  assert.equal(r.listPeers(6000).find(p => p.id === 'peer-b').emote, null, 'Emote expires cleanly');

  const cheer1 = r.recordCheerSent('peer-a', 1000);
  assert.equal(cheer1.ok, true);
  const cheerBlocked = r.recordCheerSent('peer-a', 1000 + 2000);
  assert.equal(cheerBlocked.ok, false, 'Cheer cooldown prevents spamming');
  assert.equal(r.recordCheerSent('peer-a', 1000 + CHEER_COOLDOWN_MS + 10).ok, true);

  assert.equal(r.selectPeer('peer-a').trainerName, 'Lin');
  assert.equal(r.leave('peer-a'), true);
  assert.equal(r.getSelectedPeer(), null, 'Leaving peer clears selection');

  // Mock Supabase Realtime transport verifies presence track + broadcast wiring
  const handlers = {};
  const sent = [];
  let tracked = null;
  const mockChannel = {
    on(type, filter, cb) {
      handlers[`${type}:${filter.event}`] = cb;
      return mockChannel;
    },
    presenceState: () => ({ 'peer-z': [{ id: 'peer-z', trainerName: 'Rowan', x: 6, y: 6 }] }),
    subscribe(cb) { cb('SUBSCRIBED'); return mockChannel; },
    track: async payload => { tracked = payload; },
    send: async msg => { sent.push(msg); },
    untrack() {},
    unsubscribe() {}
  };
  const mockClient = { channel: () => mockChannel };
  const session = createPlazaSession({
    client: mockClient,
    map: plazaMap,
    selfProfile: { id: 'me-1', trainerName: 'Milo' },
    moveThrottleMs: 100
  });
  assert.equal(session.getMode(), 'live');
  assert.equal(tracked.trainerName, 'Milo');
  handlers['presence:sync']();
  assert.equal(session.getPeers().length, 1);
  session.broadcastMove(8, 7, 'right');
  session.sendEmote('flex');
  assert.ok(sent.some(m => m.event === 'move' && m.payload.x === 8));
  assert.ok(sent.some(m => m.event === 'emote' && m.payload.emoteId === 'flex'));
  session.destroy();
});

test('Exercise library exposes complete metadata and uncapped sorted builder results', async () => {
  const { renderBuilderResults } = await import('../src/ui/builder.js');
  assert.equal(searchExercises({ pattern: '', equipment: '' }).length, exercises.length);
  for (const ex of exercises) {
    assert.ok(ex.name && ex.primaryMuscle && Array.isArray(ex.secondaryMuscles));
    assert.ok(ex.pattern && ex.equipment && ex.difficulty && ex.cue && ex.defaultRepRange.length === 2);
  }
  const html = renderBuilderResults({});
  assert.match(html, new RegExp(`Showing ${exercises.length} of ${exercises.length} exercises`));
  assert.equal((html.match(/data-act="baddex:/g) || []).length, exercises.length);
  for (const sort of ['muscle', 'pattern', 'equipment']) {
    const sorted = renderBuilderResults({ sort });
    const first = [...exercises].sort((a, b) => a[({muscle:'primaryMuscle',pattern:'pattern',equipment:'equipment'})[sort]].localeCompare(b[({muscle:'primaryMuscle',pattern:'pattern',equipment:'equipment'})[sort]]) || a.name.localeCompare(b.name))[0];
    assert.ok(sorted.indexOf(`baddex:${first.id}`) < sorted.indexOf('data-act="baddex:', sorted.indexOf(`baddex:${first.id}`) + 1));
  }
});

test('Region previews include sessions introduced after week one', async () => {
  const { renderRegionsModal } = await import('../src/ui/modals.js');
  const html = renderRegionsModal({ activeRegionId: DEFAULT_REGION_ID, customRegions: [], logs: {}, week: 0 });
  assert.doesNotMatch(html, /Overview \/ Preview/);
  assert.match(html, /<details><summary>/);
  assert.match(html, /Session C[^<]*Week 3/);
  assert.match(html, /Estimated session/);
});


test('Blank builder sessions reindex and add exercises to the selected session', () => {
  const draft = createBuilderDraft();
  assert.equal(draft.regionName, '');
  assert.deepEqual(draft.sessions.map(s => [s.id, s.name, s.exercises.length]), [['A', 'Session A', 0]]);
  assert.equal(removeBuilderSession(draft, 0), false);
  addBuilderSession(draft);
  assert.equal(removeBuilderSession(draft, 0), true);
  assert.deepEqual(draft.sessions.map(s => [s.id, s.name]), [['A', 'Session A']]);
  assert.equal(draft.activeSessionIdx, 0);
  addBuilderSession(draft);
  assert.deepEqual(draft.sessions.map(s => s.id), ['A', 'B']);
  draft.sessions[1].name = 'Push Day';
  assert.equal(addExerciseToBuilderSession(draft, 'goblet-squat'), true);
  assert.equal(addExerciseToBuilderSession(draft, 'Sled push', { sets: 3, minReps: 5, maxReps: 9 }), true);
  assert.equal(draft.sessions[0].exercises.length, 0);
  assert.deepEqual(draft.sessions[1].exercises.map(e => e.name), ['Goblet squat', 'Sled push']);
  assert.deepEqual(draft.sessions[1].exercises[1].repRange, [5, 9]);
  assert.equal(draft.sessions[1].exercises[1].sets, 3);
  removeBuilderSession(draft, 0);
  assert.equal(draft.sessions[0].id, 'A');
  assert.equal(draft.sessions[0].name, 'Push Day');
  draft.regionName = 'My Training';
  const saved = buildCartridgeFromDraft(draft).cartridge;
  const copy = createBuilderDraft(saved, { duplicate: true });
  assert.equal(copy.isEditingExisting, false);
  assert.notEqual(copy.id, saved.id);
  assert.equal(copy.sessions[0].exercises.length, 2);
});

test('Region hub separates custom and premade programs', async () => {
  const { renderRegionsModal } = await import('../src/ui/modals.js');
  const { createBuilderDraft, addExerciseToBuilderSession, buildCartridgeFromDraft } = await import('../src/ui/builder.js');
  const draft = createBuilderDraft(); draft.regionName = 'My Test Island'; addExerciseToBuilderSession(draft, 'incline-machine-press');
  const built = buildCartridgeFromDraft(draft); assert.equal(built.ok, true);
  const html = renderRegionsModal({ activeRegionId: 'back-to-bodybuilding-v1', customRegions: [built.cartridge], logs: {} });
  assert.match(html, /My Regions \(1\)/); assert.match(html, /Premade Regions \(6\)/);
  assert.ok(html.indexOf('My Test Island') < html.indexOf('Premade Regions (6)'));
  for (const name of ['The Verdant Archipelago', 'Cinderforge Peaks', 'Gale Coast', 'Timber Trail']) assert.ok(html.includes(name));
});

test('Picker shows the entire catalog, supports multiple additions and migrates custom exercises', async () => {
  const { pickerExercises, exercises } = await import('../src/data/exerciseDb.js');
  const { createBuilderDraft, addExerciseToBuilderSession, renderExercisePicker } = await import('../src/ui/builder.js');
  assert.ok(exercises.length >= 120); assert.equal(pickerExercises([], {}).length, exercises.length);
  const draft = createBuilderDraft(); draft.selectedExercises = [exercises[0].id, exercises[1].id];
  assert.match(renderExercisePicker(draft), /Add \(2\)/);
  for (const id of draft.selectedExercises) addExerciseToBuilderSession(draft, id);
  assert.equal(draft.sessions[0].exercises.length, 2);
  const custom = { id: 'custom-ex-fixture', name: 'Fixture lift', bodyPart: 'Arms', category: 'Cable', primaryMuscle: 'arms', secondaryMuscles: [], equipment: 'cable', pattern: 'pull', difficulty: 'Custom', defaultRepRange: [8, 12], swapTags: [], cue: 'Move smoothly.' };
  const old = { schemaVersion: 5, logs: {}, customExercises: [custom] };
  const migrated = migrateSave(old); assert.deepEqual(migrated.customExercises, [custom]);
  assert.equal(pickerExercises(migrated.customExercises, { bodyPart: 'Arms', category: 'Cable' }).some(ex => ex.id === custom.id), true);
  assert.deepEqual(migrateSave({ schemaVersion: 5, logs: {} }).customExercises, []);
});


test('Six premade regions have explicit splits and valid sessions', () => {
  assert.deepEqual(PREMADE_REGIONS.map(r => r.splitType), ['Full Body', 'Push / Pull / Legs', 'Upper / Lower', 'Bodyweight / Travel', 'Arnold Split', 'Chest & Bi / Back & Tri / Legs & Shoulders']);
  for (const r of PREMADE_REGIONS) { assert.equal(r.weeks.length, 6); assert.equal(r.badges.length, 6); for (const week of r.weeks) for (const session of week.sessions) assert.ok(session.exercises.length); }
});


test('Modal history returns to existing views without loops and resets on close', async () => {
  const { createModalHistory } = await import('../src/ui/modalHistory.js');
  const history = createModalHistory();
  history.navigate('regions'); assert.deepEqual(history.keys, ['regions']); assert.equal(history.depth, 1);
  history.navigate('build-region', { scroll: 120 }); assert.deepEqual(history.keys, ['regions', 'build-region']);
  assert.equal(history.back().scroll, 120); assert.deepEqual(history.keys, ['regions']);
  history.navigate('workout-plan', { scroll: 5 }); history.navigate('regions', {});
  assert.deepEqual(history.keys, ['regions']); assert.equal(history.back(), null);
  history.navigate('build-region', {}); history.reset(); assert.equal(history.depth, 0);
});

test('Region cards expose native keyboard-operable expandable summaries and no preview link', async () => {
  const { renderRegionsModal } = await import('../src/ui/modals.js');
  const html = renderRegionsModal({ activeRegionId: DEFAULT_REGION_ID, customRegions: [], logs: {} });
  assert.equal((html.match(/<details><summary>/g) || []).length, 6);
  assert.doesNotMatch(html, /Overview \/ Preview/);
  assert.equal((html.match(/class="region-menu"/g) || []).length, 6);
});


test('Modal headers provide one pixel Back and one Close with builder Save', async () => {
  const { renderModalHeader } = await import('../src/ui/modalHeader.js');
  const root = renderModalHeader('Regions');
  assert.doesNotMatch(root, /data-act="modalback"/);
  const builder = renderModalHeader('New Region', { canGoBack: true, saveAction: 'bsave' });
  assert.equal((builder.match(/data-act="modalback"/g) || []).length, 1);
  assert.equal((builder.match(/data-act="close"/g) || []).length, 1);
  assert.match(builder, /class="square" title="Back" aria-label="Back"/);
  assert.match(builder, /data-act="bsave"/);
  assert.doesNotMatch(builder, /data-act="regions"/);
});
