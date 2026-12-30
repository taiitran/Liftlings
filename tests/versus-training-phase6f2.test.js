import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  SANITY_CAPS,
  buildQaPresetWorkout,
  calculateSessionTotals,
  createWorkoutLogEntry,
  localDateKey,
  sanitizeExerciseEntry,
  summarizeRollingWindow
} from '../src/training/workoutLog.js';
import {
  applyTrainingPowerToUnit,
  compareTrainingPower,
  computeTrainingPower,
  volumeAttackBonus
} from '../src/training/versusPower.js';
import {
  buildVersusBattleConfig,
  createFallbackVersusChallengers,
  fetchPlazaChallengers,
  mapPlazaProfileToChallenger
} from '../src/data/colosseum.js';
import { createLiftlingInstance } from '../src/data/creatures.js';
import { computeDamage, createBattle, createBattleUnit, resolveTurn } from '../src/battle/engine.js';
import { renderBattleModal } from '../src/ui/battle.js';
import { renderColosseumLobby } from '../src/ui/colosseum.js';
import { createWorkoutDraft, renderWorkoutLoggerModal } from '../src/ui/workoutLogger.js';
import { renderDevDrawer } from '../src/ui/devMode.js';
import { buildProfilePayload } from '../src/net/sync.js';
import { SAVE_SCHEMA_VERSION, migrateSave, validateSaveBackup } from '../src/state/schema.js';
import { mergeSaveProgress } from '../src/state/mergeSave.js';
import { createStore } from '../src/state/store.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function makeMemoryStorage() {
  const map = new Map();
  return {
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: k => map.delete(k)
  };
}

test('Zero ctx.getImageData() calls anywhere in Phase 6F.2 modules', () => {
  const files = [
    'src/training/workoutLog.js',
    'src/training/versusPower.js',
    'src/ui/workoutLogger.js',
    'src/data/colosseum.js',
    'src/ui/colosseum.js',
    'src/battle/engine.js',
    'src/ui/battle.js',
    'src/ui/devMode.js'
  ];
  for (const rel of files) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    const codeOnly = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    assert.equal(/\.getImageData\s*\(/.test(codeOnly), false, `forbidden getImageData() in ${rel}`);
  }
});

test('Workout logger calculates tonnage, supports cardio/BW, enforces sanity caps, and migrates legacy saves', () => {
  const ex = sanitizeExerciseEntry({ name: 'Bench Press', mode: 'weighted', sets: 4, reps: 8, weight: 135 });
  assert.equal(ex.tonnage, 4320);
  assert.equal(ex.capped, false);

  // Anti-cheat sanity caps: million-pound fake lift gets clamped
  const cheat = sanitizeExerciseEntry({ name: 'Fake Lift', mode: 'weighted', sets: 99, reps: 999, weight: 1000000 });
  assert.equal(cheat.weight, SANITY_CAPS.maxWeightLb);
  assert.equal(cheat.reps, SANITY_CAPS.maxRepsPerSet);
  assert.equal(cheat.sets, SANITY_CAPS.maxSetsPerExercise);
  assert.equal(cheat.capped, true);

  // Cardio / Bodyweight modes count without fake barbell weight
  const totals = calculateSessionTotals([
    { name: 'Push-ups', mode: 'bodyweight', sets: 3, reps: 20, weight: 0 },
    { name: 'Hill Sprints', mode: 'cardio', minutes: 30, intensity: 'hard' }
  ]);
  assert.equal(totals.tonnage, 0);
  assert.equal(totals.cardioMinutes, 30);
  assert.ok(totals.effectiveVolume > 0, 'cardio/bodyweight counts toward effective training volume');

  // Daily cap: max 2 logged sessions per calendar day counted toward Versus power
  const now = Date.UTC(2026, 11, 29, 12, 0, 0);
  const dKey = localDateKey(now);
  const logs = [
    createWorkoutLogEntry({ split: 'push', timestamp: now - 3600000, dateKey: dKey, exercises: [{ name: 'A', sets: 3, reps: 10, weight: 100 }] }),
    createWorkoutLogEntry({ split: 'pull', timestamp: now - 1800000, dateKey: dKey, exercises: [{ name: 'B', sets: 3, reps: 10, weight: 100 }] }),
    createWorkoutLogEntry({ split: 'legs', timestamp: now, dateKey: dKey, exercises: [{ name: 'C', sets: 3, reps: 10, weight: 200 }] })
  ];
  const summary = summarizeRollingWindow(logs, { now, days: 7 });
  assert.equal(summary.workouts7d, 2, 'caps counted sessions per day at 2');
  assert.equal(summary.ignoredForDailyCap, 1);
  assert.equal(summary.tonnage7d, 6000);

  // Legacy v12 save migrates cleanly to current SAVE_SCHEMA_VERSION
  const legacy = migrateSave({ schemaVersion: 12, pet: 0, logs: {}, hearts: 5, colosseum: { bestStreak: 2 } });
  assert.equal(legacy.schemaVersion, SAVE_SCHEMA_VERSION);
  assert.deepEqual(legacy.workoutLogs, []);
  assert.deepEqual(legacy.versusRecords, {});
  assert.equal(legacy.trainingSnapshot.workouts7d, 0);

  // QA preset workouts match exact advertised tonnage
  const qPush = buildQaPresetWorkout('quick-push', now);
  const qLegs = buildQaPresetWorkout('heavy-legs', now);
  assert.equal(qPush.tonnage, 12000);
  assert.equal(qLegs.tonnage, 28000);

  // Backup validation & merge keep workout logs and W/L records
  const storage = makeMemoryStorage();
  const store = createStore(storage);
  store.adoptStarter(0);
  store.addWorkoutLog(qPush);
  store.recordVersusResult({ challengerId: 'guild-rival', trainerName: 'Rival Koa', outcome: 'won' });
  const check = validateSaveBackup(store.getDb());
  assert.equal(check.ok, true);
  const merged = mergeSaveProgress(legacy, store.getDb());
  assert.equal(merged.workoutLogs.length, 1);
  assert.equal(merged.versusRecords['guild-rival'].wins, 1);
});

test('versusPower.js scales HP/ATK/SPD monotonically with diminishing returns, PR Surge, and league modes', () => {
  const zero = computeTrainingPower({ workouts7d: 0, volume7d: 0, sets7d: 0 });
  const light = computeTrainingPower({ workouts7d: 2, volume7d: 12000, sets7d: 18, splitCounts: { push: 1, cardio: 1 } });
  const heavy = computeTrainingPower({ workouts7d: 5, volume7d: 45000, sets7d: 42, splitCounts: { push: 2, legs: 2, pull: 1 } });

  assert.ok(light.hpMult > zero.hpMult, 'more workouts increase HP multiplier');
  assert.ok(heavy.hpMult > light.hpMult, '5 workouts beats 2 workouts on HP');
  assert.ok(light.atkMult > zero.atkMult, 'more volume increases ATK multiplier');
  assert.ok(heavy.atkMult > light.atkMult, '45k volume beats 12k volume on ATK');
  assert.ok(light.speMult > zero.speMult, 'cardio split boosts Speed');
  assert.ok(heavy.powerRating > light.powerRating && light.powerRating > zero.powerRating);

  // Smooth diminishing returns check
  const earlyGain = volumeAttackBonus(20000) - volumeAttackBonus(10000);
  const lateGain = volumeAttackBonus(60000) - volumeAttackBonus(50000);
  assert.ok(earlyGain > lateGain && lateGain > 0, 'diminishing returns remain strictly positive');

  // PR Surge triggers when beating previous 7-day block
  const prPower = computeTrainingPower({ workouts7d: 4, volume7d: 32000, prevVolume7d: 28000 });
  assert.equal(prPower.prSurge, true);
  assert.ok(prPower.critBonus > 0);
  assert.ok(prPower.dmgMult > 1);

  // Consistency League lets a consistent lighter lifter beat/close in on a sporadic heavy lifter
  const consistent = { workouts7d: 5, volume7d: 15000, sets7d: 50, splitCounts: { push: 2, legs: 2, pull: 1 } };
  const sporadic = { workouts7d: 2, volume7d: 45000, sets7d: 18, splitCounts: { push: 1, legs: 1 } };
  const openCons = computeTrainingPower(consistent, { leagueMode: 'open' });
  const openSpor = computeTrainingPower(sporadic, { leagueMode: 'open' });
  const clCons = computeTrainingPower(consistent, { leagueMode: 'consistency' });
  const clSpor = computeTrainingPower(sporadic, { leagueMode: 'consistency' });
  assert.ok(
    (clCons.powerRating - clSpor.powerRating) > (openCons.powerRating - openSpor.powerRating),
    'Consistency League rewards workout frequency & sets more heavily than Open Weight'
  );
  assert.ok(clCons.powerRating > clSpor.powerRating, 'consistent 5w lifter wins in Consistency League');

  // Tale of the Tape comparator reports exact HP/ATK/SPD edge
  const cmp = compareTrainingPower(heavy, light);
  assert.equal(cmp.overall, 'player');
  assert.equal(cmp.hp, 'player');
  assert.equal(cmp.atk, 'player');
});

test('Workout-scaled Versus battle boosts real player stats, keeps Treat guarded, and persists W/L records', () => {
  const storage = makeMemoryStorage();
  const store = createStore(storage);
  store.adoptStarter(0);

  // Log 4 heavy workouts over the last 7 days
  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;
  store.addWorkoutLog(buildQaPresetWorkout('quick-push', now - 3 * dayMs));
  store.addWorkoutLog(buildQaPresetWorkout('heavy-legs', now - 2 * dayMs));
  store.addWorkoutLog(buildQaPresetWorkout('quick-push', now - 1 * dayMs));
  store.addWorkoutLog(buildQaPresetWorkout('heavy-legs', now));

  const db = store.getDb();
  const basePlayer = createBattleUnit(createLiftlingInstance({ uid: 'starter-0', speciesId: 'mossby', level: 5 }), 5, 'player');
  const zeroOpponent = {
    id: 'plaza-underdog',
    source: 'plaza',
    trainerName: 'ZeroWeek',
    trainerRank: 'Newcomer',
    portrait: 'trainer',
    tier: 'Warm-Up',
    biome: 'grove',
    trainingSnapshot: { workouts7d: 0, volume7d: 0, sets7d: 0 },
    squad: [{ speciesId: 'mossby', level: 5 }]
  };

  const cfg = buildVersusBattleConfig(zeroOpponent, 5, { playerTeam: [basePlayer], db, leagueMode: 'open' });
  const pUnit = cfg.playerTeam[0];
  const eUnit = cfg.enemyTeam[0];
  assert.ok(pUnit.maxHp > eUnit.maxHp, 'trained squad has strictly higher HP than 0-workout opponent');
  assert.ok(pUnit.stats.atk > eUnit.stats.atk, 'trained squad has strictly higher ATK than 0-workout opponent');
  assert.ok(pUnit.level > eUnit.level, '4 workouts grant Versus level bonus');
  assert.equal(cfg.allowBefriend, false);

  // PR Surge damage boost applies cleanly
  const sampleMove = { id: 'test-hit', type: 'Leaf', category: 'Physical', power: 50, critBonus: 0 };
  const boostedDmg = computeDamage(
    applyTrainingPowerToUnit(basePlayer, computeTrainingPower({ workouts7d: 4, volume7d: 35000, prevVolume7d: 20000 })),
    eUnit,
    sampleMove,
    () => 0.5
  );
  const plainDmg = computeDamage(basePlayer, eUnit, sampleMove, () => 0.5);
  assert.ok(boostedDmg.damage > plainDmg.damage);

  // Battle modal renders Training Boost / PR Surge HUD chip & Grove Treat stays blocked
  const st = createBattle(cfg);
  const btlHtml = renderBattleModal(st, db);
  assert.ok(/Training Boost|PR Surge/.test(btlHtml), 'battle HUD renders Training Boost badge');
  const treatRes = resolveTurn(st, { type: 'item', itemId: 'groveTreat' });
  assert.equal(treatRes.ok, false);
  assert.equal(treatRes.guard, 'wild-only');

  // Record both win and loss in versusRecords
  store.recordColosseumProgress({ kind: 'versus', outcome: 'won', challengerId: 'plaza-underdog', challengerName: 'ZeroWeek' });
  store.recordColosseumProgress({ kind: 'versus', outcome: 'lost', challengerId: 'plaza-underdog', challengerName: 'ZeroWeek' });
  assert.equal(store.getDb().versusRecords['plaza-underdog'].wins, 1);
  assert.equal(store.getDb().versusRecords['plaza-underdog'].losses, 1);
});

test('Supabase Plaza snapshot sync never leaks raw logs and Tale of the Tape + Dev QA render cleanly', async () => {
  const storage = makeMemoryStorage();
  const store = createStore(storage);
  store.adoptStarter(0);
  store.addWorkoutLog(buildQaPresetWorkout('quick-push'));
  const db = store.getDb();

  // buildProfilePayload includes lightweight training_snapshot without exposing raw logs
  const payload = buildProfilePayload(db, 'user-abc');
  assert.ok(payload.training_snapshot);
  assert.equal(payload.training_snapshot.workouts7d, 1);
  assert.equal(payload.training_snapshot.volume7d, 12000);
  assert.ok(Array.isArray(payload.training_snapshot.squad));
  for (const forbidden of ['logs', 'drafts', 'sets', 'workoutLogs', 'purchases', 'story', 'rival', 'roster']) {
    assert.equal(forbidden in payload, false, `${forbidden} must not leak in public profile`);
  }
  assert.equal('exercises' in payload.training_snapshot, false, 'raw exercises must not sync publicly');

  // Offline Guild fallbacks include realistic 7-day profiles (Light Week, Matched Rival, Heavy Lifter)
  const offRes = await fetchPlazaChallengers({ client: null, currentUserId: null, db, playerLevel: 5, online: false });
  assert.ok(offRes.challengers.some(c => c.profileTag === 'Light Week'));
  assert.ok(offRes.challengers.some(c => c.profileTag === 'Matched Rival'));
  assert.ok(offRes.challengers.some(c => c.profileTag === 'Heavy Lifter'));

  // Mapping live Plaza row with training_snapshot preserves opponent workout metrics
  const mapped = mapPlazaProfileToChallenger({
    user_id: 'peer-z',
    trainer_name: 'Nora',
    lead_species_id: 'ripplet',
    badge_count: 4,
    total_visits: 10,
    training_snapshot: {
      displayName: 'Nora',
      workouts7d: 5,
      volume7d: 44000,
      sets7d: 40,
      splitCounts: { push: 2, pull: 2, legs: 1, full: 0, cardio: 0 },
      squad: [{ speciesId: 'ripplet', level: 6 }, { speciesId: 'baskit', level: 6 }]
    }
  }, 5);
  assert.equal(mapped.trainingSnapshot.workouts7d, 5);
  assert.equal(mapped.trainingSnapshot.volume7d, 44000);
  assert.equal(mapped.squad.length, 2);

  // Lobby defaults to Versus Players tab with Tale of the Tape, League toggle & Weekly Clash preview
  const lobbyHtml = renderColosseumLobby(db, {
    challengers: createFallbackVersusChallengers(db, 5),
    leagueMode: 'open',
    playerLevel: 5
  });
  assert.ok(lobbyHtml.includes('Tale of the Tape'));
  assert.ok(lobbyHtml.includes('Workouts (7d)'));
  assert.ok(lobbyHtml.includes('Volume (7d)'));
  assert.ok(lobbyHtml.includes('Open Weight'));
  assert.ok(lobbyHtml.includes('Consistency League'));
  assert.ok(lobbyHtml.includes('Weekly Clash · Soon'));

  // Workout Logger modal & Dev Mode QA drawer render cleanly
  const loggerHtml = renderWorkoutLoggerModal(db, createWorkoutDraft('push'));
  assert.ok(loggerHtml.includes('Log Workout'));
  assert.ok(loggerHtml.includes('Cardio / Conditioning'));
  assert.ok(loggerHtml.includes('SESSION TONNAGE'));

  const devHtml = renderDevDrawer(db, { enabled: true, open: true });
  assert.ok(devHtml.includes('Training &amp; Versus QA'));
  assert.ok(devHtml.includes('data-dev="trn:push"'));
  assert.ok(devHtml.includes('data-dev="trn:legs"'));
  assert.ok(devHtml.includes('data-dev="trn:clear"'));
});
