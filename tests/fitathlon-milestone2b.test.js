import assert from 'node:assert/strict';
import test from 'node:test';
import { createDefaultSave, migrateSave, SAVE_KEY, validateSaveBackup } from '../src/state/schema.js';
import { mergeSaveProgress } from '../src/state/mergeSave.js';
import { createStore } from '../src/state/store.js';
import { wardrobe } from '../src/state/wardrobe.js';
import { buildProfilePayload, fetchFitathlonProfiles } from '../src/net/sync.js';
import { createFitathlonLobbySync } from '../src/net/fitathlonLobby.js';
import { buyFitathlonPrize, fitathlonShopStock, simulateFitathlonWin, settleFitathlon } from '../src/state/fitathlon.js';
import {
  beginFitathlon, CROWN_DURATION, createFitathlonLobby, decodeFitathlonRules, encodeFitathlonRules,
  FITATHLON_EVENTS, FITATHLON_HOURS, fitathlonLogModes, fitathlonParticipant, fitathlonSubmission, hasDailyCrown,
  normalizeFitathlonRules, sanitizeFitathlonLobby, scoreFitathlon
} from '../src/training/fitathlon.js';
import {
  dotsDenom, scoreCardio, scoreDots, scoreVolume, validateFitathlonExercise, validateFitathlonWorkout, volumeKg
} from '../src/training/fitathlonCourses.js';
import { KG_PER_LB, readWeighIn } from '../src/training/weighIn.js';
import { createWorkoutLogEntry, localDateKey } from '../src/training/workoutLog.js';
import { fitathlonCountdown, renderFitathlonInspector } from '../src/ui/fitathlon.js';
import { createWorkoutDraft, newFitathlonExercise, renderWorkoutLoggerModal } from '../src/ui/workoutLogger.js';
import { playPavilionInteraction } from '../src/ui/plazaPavilion.js';
import { drawGoldCrown, drawTrainerCrown } from '../src/world/goldCrown.js';

const midday = new Date(2025, 0, 12, 12).getTime();
const offset = (days, millis = 0) => {
  const date = new Date(midday);
  date.setDate(date.getDate() + days);
  return date.getTime() + millis;
};
const squat = (weight = 200, sets = 5, reps = 8, course) => ({ name: 'Squat', mode: 'weighted', weight, sets, reps, course });
const treadmill = (minutes, speedMph = 3, inclinePct = 0) => ({
  name: 'Treadmill / Walk-Run', mode: 'cardio', course: 'stamina', cardioPreset: 'treadmill', minutes, speedMph, inclinePct
});
const log = (id, timestamp, ...exercises) => createWorkoutLogEntry({ id, timestamp, exercises });
const lift = (id, weight, sets = 5, timestamp = midday) => log(id, timestamp, squat(weight, sets));
const profile = (id, values = {}) => ({ id, name: id, ready: true, bodyweightKg: 85, dotsDivision: 'men', values });

function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return { setItem: (key, value) => map.set(key, value), getItem: key => map.get(key) ?? null, removeItem: key => map.delete(key) };
}

function activeDb(rules, logs, opponents = [profile('friend')], at = midday) {
  const db = createDefaultSave();
  db.trainer.bodyweightLbs = 180;
  db.workoutLogs = logs;
  const room = createFitathlonLobby(rules, db, at - 1000);
  room.participants[0].ready = true;
  const state = beginFitathlon({ ...room, participants: [...room.participants, ...opponents] }, at);
  assert.equal(state.ok, true);
  db.fitathlon.activeLobby = sanitizeFitathlonLobby({
    ...state.lobby, participants: state.lobby.participants.map((player, i) => ({
      ...player, values: i ? opponents[i - 1].values : {}
    }))
  });
  return db;
}

test('DOTS uses the 2019 constants, division-specific clamps, and pounds-to-kilograms conversion', () => {
  assert.ok(Math.abs(scoreDots(600, 90, 'men') - 387.9605) < 0.001);
  assert.ok(Math.abs(scoreDots(400, 65, 'women') - 422.1911) < 0.001);
  for (const [division, max] of [['men', 210], ['women', 150]]) {
    assert.equal(dotsDenom(30, division), dotsDenom(40, division));
    assert.equal(dotsDenom(250, division), dotsDenom(max, division));
  }
  assert.ok(Math.abs(readWeighIn({ bodyweight: 250, weightUnit: 'kg', dotsDivision: 'men' }).bodyweightLbs * KG_PER_LB - 250) < 1e-9);
  assert.equal(readWeighIn({ bodyweight: 66, weightUnit: 'lbs', dotsDivision: 'women' }).bodyweightLbs, 66);
  for (const [bodyweight, weightUnit] of [[65, 'lbs'], [551, 'lbs'], [29, 'kg'], [251, 'kg']]) {
    assert.match(readWeighIn({ bodyweight, weightUnit, dotsDivision: 'women' }).error, /bodyweight/);
  }
});

test('Power accepts only the chosen presets and caps reps and loads before saving', () => {
  const single = normalizeFitathlonRules({ powerFormat: 'single', singleLift: 'squat' });
  assert.match(validateFitathlonExercise(squat(200, 3, 9), 'power', single), /1–8/);
  assert.match(validateFitathlonExercise(squat(1101, 3, 1), 'power', single), /1,100/);
  assert.match(validateFitathlonExercise({ ...squat(), name: 'Bench Press' }, 'power', single), /preset/);
  const rules = normalizeFitathlonRules({ powerFormat: 'olympic' });
  assert.match(validateFitathlonExercise({ ...squat(601), name: 'Clean & Jerk' }, 'power', rules), /600/);
  const db = activeDb(single, [log('a', midday, squat(200, 1, 1)), log('b', midday + 1, squat(185, 2, 5))]);
  const expected = scoreDots(185 * (1 + 5 / 30) * KG_PER_LB, 180 * KG_PER_LB, 'men');
  assert.equal(fitathlonSubmission(db, db.fitathlon.activeLobby, midday + 1).values.power, expected);
});

test('Volume applies equipment and DOTS scaling, and rejects impossible sets without clamping', () => {
  const rules = normalizeFitathlonRules({ events: ['volume'], scoring: 'dots' });
  const player = profile('self');
  const machine = { ...squat(400, 3, 10), name: 'Leg Press' };
  assert.equal(volumeKg(machine), 12000 * KG_PER_LB * 0.6);
  assert.equal(scoreVolume(6000, rules, player), 6000 * 500 / dotsDenom(85, 'men') / 25);
  assert.equal(scoreVolume(6000, { scoring: 'open' }, player), 6000 / 35);
  assert.match(validateFitathlonWorkout([squat(9999, 3, 9999)], rules).error, /1,200/);
  assert.match(validateFitathlonWorkout([squat(201, 3, 8), { ...squat(201), name: 'Dumbbell Row' }], rules).error, /per hand/);
  assert.match(validateFitathlonWorkout([squat(1000, 3, 16)], rules).error, /15,000/);
  assert.match(validateFitathlonWorkout([squat(100, 13, 8)], rules).error, /1–12/);
  assert.match(validateFitathlonWorkout([squat(100, 3, 51)], rules).error, /1–50/);
  assert.match(validateFitathlonWorkout([squat(100, 2, 8)], rules, 34).error, /35 working sets/);
  assert.match(validateFitathlonWorkout([machine], { ...rules, volumeEquipment: 'free' }).error, /free weights/);
  assert.equal(validateFitathlonWorkout([{ ...squat(), name: 'My Lift', equipment: 'free' }], { ...rules, volumeEquipment: 'free' }), null);
});

test('Cardio balances duration and effort across the five templates and rejects impossible inputs', () => {
  assert.equal(scoreCardio(treadmill(120)), 162);
  assert.ok(scoreCardio(treadmill(40, 8, 2)) / 40 > 2 * scoreCardio(treadmill(120)) / 120);
  assert.equal(scoreCardio({ cardioPreset: 'cycling', minutes: 20, level: 10 }), 46);
  assert.ok(scoreCardio({ cardioPreset: 'rowing', minutes: 20, pace500mSec: 90 }) > 40);
  assert.equal(scoreCardio({ cardioPreset: 'stairs', minutes: 20, level: 20 }), 50);
  assert.ok(scoreCardio({ cardioPreset: 'swimming', minutes: 20, distanceYards: 1650 }) > 40);
  const rules = normalizeFitathlonRules({ events: ['stamina'] });
  for (const row of [treadmill(241), treadmill(0), treadmill(30, 15.1), treadmill(30, 8, 31),
    { ...treadmill(30), cardioPreset: 'rowing', pace500mSec: 30 },
    { ...treadmill(30), cardioPreset: 'swimming', distanceYards: 10000 }]) {
    assert.ok(validateFitathlonWorkout([row], rules)?.error);
  }
  const entry = log('long', midday, treadmill(240));
  assert.equal(migrateSave({ ...createDefaultSave(), workoutLogs: [entry] }).workoutLogs[0].exercises[0].minutes, 240);
  assert.equal(log('everyday', midday, { mode: 'cardio', name: 'Run', minutes: 240 }).exercises[0].minutes, 180);
});

test('waiting rooms start empty of scores and admit two real players or explicitly enabled QA players', () => {
  const store = createStore(memoryStorage());
  store.startFitathlon({ events: ['volume'] }, midday);
  const waiting = store.getDb().fitathlon.activeLobby;
  assert.equal(waiting.status, 'waiting');
  assert.equal(waiting.participants.length, 1);
  assert.match(waiting.messages[0].text, /joined the lobby/);
  assert.match(store.beginFitathlonMatch({ confirm: true, now: midday }).reason, /at least 1 other/);
  assert.equal(store.devFitathlonPlayer(false, midday), true);
  assert.equal(store.devFitathlonPlayer(true, midday), true);
  assert.equal(store.beginFitathlonMatch({ now: midday }).ok, false);
  assert.match(store.beginFitathlonMatch({ allowDev: true, now: midday }).reason, /ready/);
  assert.equal(store.readyFitathlon(midday), true);
  assert.equal(store.beginFitathlonMatch({ allowDev: true, now: midday }).ok, true);
  assert.equal(store.beginFitathlonMatch({ allowDev: true, now: midday }).ok, false);
  const room = { ...waiting, participants: [...waiting.participants, profile('friend')] };
  assert.equal(beginFitathlon(room, midday).ok, false);
  assert.equal(beginFitathlon(room, midday, { confirm: true }).ok, true);
});

test('clocks begin on Start Match and time out at the exact 3h, 24h, 72h, and 168h marks', () => {
  const expected = { session: 3, today: 24, clash: 72, cup: 168 };
  assert.deepEqual(FITATHLON_HOURS, expected);
  for (const [window, hours] of Object.entries(expected)) {
    const db = activeDb({ window, events: ['volume'] }, []);
    const lobby = db.fitathlon.activeLobby;
    assert.equal(lobby.startedAt, midday);
    assert.equal(lobby.endsAt, midday + hours * 3600000);
    assert.equal(fitathlonCountdown(lobby.endsAt, midday), String(hours).padStart(2, '0') + ':00:00');
    assert.equal(fitathlonCountdown(lobby.endsAt, lobby.endsAt), '00:00:00');
    assert.equal(settleFitathlon(db, lobby.endsAt - 1).ok, false);
    const finished = settleFitathlon(db, lobby.endsAt);
    assert.ok(finished.ok);
    assert.equal(finished.fitathlon.activeLobby, null);
    assert.equal(finished.match.points, 0);
  }
});

test('Single Session settles early only after everyone locks in', () => {
  const store = createStore(memoryStorage());
  store.startFitathlon({ window: 'session', events: ['volume'] }, midday - 10);
  store.devFitathlonPlayer(false, midday - 10);
  store.beginFitathlonMatch({ allowDev: true, confirm: true, now: midday });
  store.addWorkoutLog(lift('session', 90, 2, midday + 1));
  assert.equal(store.lockFitathlonSession(midday + 2), true);
  assert.equal(store.finishFitathlon(midday + 3).ok, false);
  store.addWorkoutLog(lift('after-lock', 300, 2, midday + 3));
  assert.equal(store.devFitathlonPlayer(true, midday + 4), true);
  const result = store.finishFitathlon(midday + 4);
  assert.equal(result.ok, true);
  assert.deepEqual(result.match.logIds, ['session']);
  assert.equal(result.match.points, 300);
  assert.equal(store.getDb().fitathlon.wins, 1);
  assert.equal(hasDailyCrown(store.getDb().fitathlon, midday + 4 + CROWN_DURATION - 1), true);
  assert.equal(hasDailyCrown(store.getDb().fitathlon, midday + 4 + CROWN_DURATION), false);
});

test('zero at creation and start, strict timestamp cutoff, and an immutable active weigh-in', () => {
  const store = createStore(memoryStorage());
  store.updateIdentity({ bodyweightLbs: 180, dotsDivision: 'women' });
  store.addWorkoutLog(lift('older-today', 500, 3, midday - 1));
  store.startFitathlon({ events: ['power'] }, midday - 100);
  assert.equal(scoreFitathlon(store.getDb(), undefined, midday).self.score, 0);
  store.devFitathlonPlayer(false, midday - 50);
  store.beginFitathlonMatch({ allowDev: true, confirm: true, now: midday });
  assert.deepEqual(scoreFitathlon(store.getDb(), undefined, midday).players.map(player => player.contributing), [false, false]);
  store.addWorkoutLog(log('at-start', midday, squat(200, 1, 1)));
  store.addWorkoutLog(log('after', midday + 1, squat(250, 1, 1)));
  const expected = scoreDots(250 * KG_PER_LB, 180 * KG_PER_LB, 'women');
  const result = scoreFitathlon(store.getDb(), undefined, midday + 1);
  assert.deepEqual(result.logIds, ['at-start', 'after']);
  assert.ok(Math.abs(result.self.score - expected) < 1e-7);
  store.updateIdentity({ bodyweightLbs: 300, dotsDivision: 'men' });
  assert.equal(scoreFitathlon(store.getDb(), undefined, midday + 1).self.score, result.self.score);
  assert.equal(store.getDb().workoutLogs.length, 3);
  assert.match(store.getDb().fitathlon.activeLobby.messages.at(-1).text, /logged a workout/);
});

test('the existing logger lock maps each course and the unrestricted Workout Lab retains its modes', () => {
  const rules = normalizeFitathlonRules({ events: ['power', 'volume', 'stamina'], powerFormat: 'olympic', volumeEquipment: 'free' });
  assert.deepEqual(Object.keys(FITATHLON_EVENTS), ['power', 'volume', 'stamina']);
  assert.deepEqual(fitathlonLogModes({ events: ['power'] }), ['weighted']);
  assert.deepEqual(fitathlonLogModes({ events: ['volume'] }), ['weighted']);
  assert.deepEqual(fitathlonLogModes({ events: ['stamina'] }), ['cardio']);
  for (const course of rules.events) {
    const html = renderWorkoutLoggerModal(createDefaultSave(), { exercises: [newFitathlonExercise(rules, course)] },
      { courseFilter: { ...rules, course } });
    assert.match(html, /course:power.*course:volume.*course:stamina/s);
    assert.doesNotMatch(html, /tab:history|tab:programs|Bodyweight<\/option>/);
    if (course === 'power') {
      assert.match(html, /Snatch.*Clean &amp; Jerk/s);
      assert.doesNotMatch(html, /<option[^>]*>Squat/);
    }
    if (course === 'volume') {
      assert.match(html, /Custom strength lift/);
      assert.doesNotMatch(html, /<option[^>]*>Leg Press/);
    }
    if (course === 'stamina') assert.match(html, /Treadmill.*Cycling.*Rowing.*StairMaster.*Swimming/s);
  }
  assert.match(renderWorkoutLoggerModal(createDefaultSave(), createWorkoutDraft()), /tab:history.*Bodyweight<\/option>.*Cardio \(min\)/s);
});

test('the store blocks invalid course log submission and preserves ordinary Workout Lab behavior', () => {
  const now = Date.now() - 100;
  const store = createStore(memoryStorage());
  store.startFitathlon({ events: ['volume'] }, now);
  store.devFitathlonPlayer(false, now);
  store.beginFitathlonMatch({ confirm: true, allowDev: true, now });
  const fitathlonLobbyId = store.getDb().fitathlon.activeLobby.id;
  assert.match(store.addWorkoutLog({ fitathlonLobbyId, exercises: [squat(9999, 3, 9999)] }).error, /1,200/);
  assert.equal(store.getDb().workoutLogs.length, 0);
  assert.ok(store.addWorkoutLog({ fitathlonLobbyId, exercises: [squat(200, 3, 8, 'volume')] }).entry);
  assert.equal(store.addWorkoutLog({ exercises: [squat(9999, 3, 9999)] }).entry.capped, true);
});

test('leader edits only while waiting, leaving preserves history, and current codes round-trip every rule', () => {
  const rules = normalizeFitathlonRules({ format: 'group', size: 6, mode: 'teams', events: Object.keys(FITATHLON_EVENTS),
    window: 'cup', scoring: 'dots', powerFormat: 'single', singleLift: 'bench', volumeEquipment: 'free' });
  assert.deepEqual(decodeFitathlonRules(encodeFitathlonRules(rules)), rules);
  for (const invalid of ['', 'FT-ABCD', 'FIT2-080001000', 'FIT2-020009000']) assert.equal(decodeFitathlonRules(invalid), null);
  const store = createStore(memoryStorage());
  store.addWorkoutLog(lift('kept', 200, 1, midday));
  store.startFitathlon(rules, midday);
  const original = store.getDb().fitathlon.activeLobby;
  assert.ok(store.editFitathlon({ events: ['volume'] }, midday + 1));
  assert.equal(store.getDb().fitathlon.activeLobby.id, original.id);
  assert.match(store.getDb().fitathlon.activeLobby.messages.at(-1).text, /rules updated/);
  store.devFitathlonPlayer(false, midday + 2);
  store.beginFitathlonMatch({ allowDev: true, confirm: true, now: midday + 3 });
  assert.equal(store.editFitathlon(rules), false);
  assert.ok(store.leaveFitathlon());
  assert.equal(store.getDb().fitathlon.activeLobby, null);
  assert.deepEqual(store.getDb().workoutLogs.map(item => item.id), ['kept']);
});

test('Tri-Event Cup awards placement points, zero for unlogged, and a 25 point All-Rounder bonus', () => {
  const db = activeDb({ format: 'group', events: Object.keys(FITATHLON_EVENTS) }, [
    log('all', midday, squat(220, 2, 1, 'power'), squat(150, 4, 30, 'volume'), treadmill(90))
  ], [profile('second', { power: 70, volume: 100, stamina: 100 }),
    profile('third', { power: 10, stamina: 10 }), profile('fourth')]);
  const results = scoreFitathlon(db, undefined, midday);
  assert.deepEqual(results.self.eventPoints, { power: 80, volume: 100, stamina: 100 });
  assert.equal(results.self.bonus, 25);
  assert.equal(results.self.score, 305);
  assert.equal(results.standings.find(item => item.id === 'third').eventPoints.volume, 0);
  assert.equal(results.standings.find(item => item.id === 'fourth').score, 0);
  assert.equal(results.winner.id, 'self');

  const tied = activeDb({ events: Object.keys(FITATHLON_EVENTS) }, [log('my-cardio', midday, treadmill(200))],
    [profile('power-trainer', { power: 100 })]);
  const order = scoreFitathlon(tied, undefined, midday);
  assert.equal(order.standings[0].score, order.standings[1].score);
  assert.equal(order.winner.id, 'self');
});

test('inspector renders only public Trainer Card and Story Party details', () => {
  const store = createStore(memoryStorage());
  store.adoptStarter(0, 'Sprig');
  store.updateIdentity({ name: '<QA Trainer>', bodyweightLbs: 180, dotsDivision: 'women' });
  store.devFitathlonCrown(false, midday);
  const db = store.getDb();
  db.workoutLogs = [createWorkoutLogEntry({ note: 'private-session-note', exercises: [squat()] })];
  const profile = fitathlonParticipant(db);
  const html = renderFitathlonInspector(profile, midday + 1);
  assert.match(html, /Trainer Card.*data-look.*&lt;QA Trainer&gt;.*Crown of the Day.*Fitathlon wins.*Certificates.*Women/s);
  assert.match(html, /Story Mode Party.*<img.*Sprig.*Lv\. 1/s);
  assert.doesNotMatch(html, /private-session-note|180 lbs/);
  assert.doesNotMatch(JSON.stringify(buildProfilePayload(db, 'tester')), /private-session-note|bodyweightLbs/);
});

test('v16 migrates legacy matches and history, discards synthetic lobbies, and merges weigh-in independently', () => {
  const legacy = createDefaultSave();
  legacy.schemaVersion = 16;
  delete legacy.trainer.dotsDivision;
  delete legacy.trainer.bodyweightLbs;
  legacy.trainer.appearance.gender = 'girl';
  legacy.workoutLogs = [lift('legacy', 200)];
  legacy.fitathlon.activeLobby = { id: 'old', startedAt: midday, rules: { events: ['hustle'] }, entrants: [{ id: 'guild-inez' }] };
  legacy.fitathlon.matchHistory = [{ id: 'past', at: midday, date: localDateKey(midday), rank: 1, logIds: ['legacy'], code: 'FIT1-020101' }];
  const { ok, save } = validateSaveBackup(legacy);
  assert.ok(ok);
  assert.equal(SAVE_KEY, 'liftlings.v1');
  assert.equal(save.schemaVersion, 17);
  assert.deepEqual(save.workoutLogs, legacy.workoutLogs);
  assert.equal(save.fitathlon.activeLobby, null);
  assert.equal(save.fitathlon.points, 300);
  assert.equal(save.fitathlon.wins, 1);
  assert.equal(save.trainer.dotsDivision, 'women');
  assert.equal(save.trainer.bodyweightLbs, null);
  const atLimit = migrateSave({ ...save, trainer: { ...save.trainer, ...readWeighIn({ bodyweight: 250, weightUnit: 'kg', dotsDivision: 'women' }) } });
  assert.equal(fitathlonParticipant(atLimit).bodyweightKg, 250);
  const a = migrateSave({ ...save, trainer: { ...save.trainer, bodyweightLbs: 165, dotsDivision: 'women', weighInEditedAt: midday } });
  const b = migrateSave({ ...save, trainer: { ...save.trainer, name: 'Runner', identityEditedAt: midday + 1 } });
  const merged = mergeSaveProgress(a, b);
  assert.equal(merged.trainer.name, 'Runner');
  assert.equal(merged.trainer.bodyweightLbs, 165);
  assert.equal(mergeSaveProgress(b, a).trainer.bodyweightLbs, 165);
});

test('remote lobby sync sends filtered chat and aggregate scores, and preserves rewards out of public profiles', async () => {
  const store = createStore(memoryStorage());
  const userId = 'friend';
  const calls = [];
  const db = activeDb({ events: ['volume'] }, [], [profile(userId)], Date.now() - 1000);
  const lobby = { ...db.fitathlon.activeLobby, code: 'FT-ABCDEF012345' };
  const sync = createFitathlonLobbySync({ store, getConnection: () => ({ userId, client: {
    async rpc(name, args) { calls.push({ name, ...args }); return { data: lobby }; }
  } }) });
  assert.ok((await sync.act('join', { code: lobby.code })).ok);
  assert.ok((await sync.act('chat', { message: 'nice fucking squat' })).ok);
  assert.equal(calls.at(-1).p_payload.message, 'nice *** squat');
  store.addWorkoutLog({ note: 'private workout', exercises: [squat()] });
  assert.ok((await sync.act('read')).ok);
  assert.ok(calls.at(-1).p_payload.values.volume > 0);
  assert.doesNotMatch(JSON.stringify(calls), /private workout|Squat/);
  assert.equal(calls.at(-1).p_payload.startedAt, lobby.startedAt);
  assert.deepEqual(await fetchFitathlonProfiles(userId, null), []);
});

test('shop rotates featured gear each weekday, buys Pack supplies and unlocks usable Wardrobe items', () => {
  const dates = Array.from({ length: 7 }, (_, index) => offset(index));
  const stock = dates.map(date => fitathlonShopStock(date));
  assert.equal(new Set(stock.map(list => list.at(-1).id)).size, 7);
  assert.deepEqual(stock[0], fitathlonShopStock(offset(0, 100)));
  assert.deepEqual(stock[0], fitathlonShopStock(offset(7)));
  assert.ok(stock.every(list => list.length === 6 && list.at(-1).featured));
  const prize = stock[0].at(-1);
  const store = createStore(memoryStorage());
  assert.equal(store.purchaseFitathlonPrize(prize.id, midday).ok, false);
  assert.equal(store.devFitathlonCrown(false, midday), true);
  assert.equal(store.getDb().fitathlon.points, 500);
  const before = store.getDb().inventory.groveTreat;
  assert.equal(store.purchaseFitathlonPrize('treats', offset(0, 10)).ok, true);
  assert.equal(store.purchaseFitathlonPrize('treats', offset(0, 15)).ok, false);
  assert.equal(store.getDb().inventory.groveTreat, before + 3);
  assert.equal(store.purchaseFitathlonPrize(prize.id, offset(0, 20)).ok, true);
  assert.equal(store.getDb().fitathlon.points, 500 - 45 - prize.cost);
  assert.equal(store.getDb().fitathlon.shopPurchasesByDate[localDateKey(midday)][prize.id], offset(0, 20));
  assert.equal(wardrobe(store.getDb()).locks[prize.gear], undefined);
  assert.ok(store.equipGear('outfit', prize.gear));
  const reloaded = migrateSave(JSON.parse(JSON.stringify(store.getDb())));
  assert.equal(reloaded.trainer.appearance.equipped.outfit, prize.gear);
  assert.equal(reloaded.inventory.groveTreat, before + 3);
  assert.equal(buyFitathlonPrize(reloaded, prize.id, offset(7)).reason, 'Owned');
});

test('training prizes trigger only once, with the PR Charm waiting for a personal best', () => {
  const store = createStore(memoryStorage());
  store.addWorkoutLog(lift('baseline', 200, 5, offset(-2)));
  store.devFitathlonCrown(false, offset(-1));
  for (const item of ['double-fp', 'pr-charm']) assert.ok(store.purchaseFitathlonPrize(item, offset(-1, 10)).ok);
  const starting = store.getDb().fitathlon.points;
  store.addWorkoutLog(lift('training-1', 50, 2, midday));
  assert.equal(store.getDb().fitathlon.points, starting + 40);
  store.addWorkoutLog(lift('training-2', 225, 5, offset(0, 10)));
  assert.equal(store.getDb().fitathlon.points, starting + 120);
  store.addWorkoutLog(lift('training-3', 280, 6, offset(1)));
  assert.equal(store.getDb().fitathlon.points, starting + 140);
});

test('the three Fitathlon stations open their screen only after dialogue confirmation', () => {
  for (const [action, screen, label] of [
    ['plaza-fitathlon', 'hub', 'Yes, open Fitathlon'], ['plaza-prizes', 'shop', 'Yes, browse Prize Shop'],
    ['plaza-trophies', 'trophies', 'Yes, view Trophy Case']
  ]) {
    let choices;
    let opened;
    const dialogue = { play(_lines, options) { choices = options.choices; } };
    assert.equal(playPavilionInteraction({ action }, { dialogue, openFitathlon: value => { opened = value; } }), true);
    assert.equal(opened, undefined);
    assert.deepEqual(choices.map(choice => choice.label), [label, 'Not right now']);
    assert.equal(choices[1].onSelect, undefined);
    choices[0].onSelect();
    assert.equal(opened, screen);
  }
});

test('the Gold Crown draws outlined gold and gem pixels and follows Mana Seed walk frames', () => {
  const fills = [];
  const ctx = { fillRect(...coords) { fills.push([this.fillStyle, ...coords]); } };
  drawGoldCrown(ctx, 0, 0);
  for (const color of ['#b45309', '#facc15', '#fef08a', '#e34c65', '#39cbd6']) {
    assert.ok(fills.some(fill => fill[0] === color));
  }
  fills.length = 0;
  drawTrainerCrown(ctx, 20, 30, 64, { hairStyle: 'fade' }, 'down', 0);
  const stand = fills[0];
  fills.length = 0;
  drawTrainerCrown(ctx, 20, 30, 64, { hairStyle: 'fade' }, 'down', 1);
  assert.ok(fills[0][1] < stand[1]);
  assert.ok(fills[0][2] > stand[2]);
});


test('cloud merge keeps an active match over its waiting snapshot and prevents duplicate podium rewards', () => {
  const db = activeDb({ events: ['volume'], window: 'session' }, [lift('one-session', 600, 3)]);
  const earlier = structuredClone(db);
  earlier.fitathlon.activeLobby = createFitathlonLobby(db.fitathlon.activeLobby.rules, db, midday - 1);
  earlier.fitathlon.activeLobby.id = db.fitathlon.activeLobby.id;
  earlier.fitathlon.lobbyUpdatedAt = midday + 5000;
  assert.equal(mergeSaveProgress(earlier, db).fitathlon.activeLobby.status, 'active');
  const clone = structuredClone(db);
  clone.fitathlon.activeLobby.id = 'different-device-lobby';
  const settle = state => ({ ...state, fitathlon: settleFitathlon(state, midday + 10800000).fitathlon });
  const merged = mergeSaveProgress(settle(db), settle(clone));
  assert.equal(merged.fitathlon.matchHistory.length, 1);
  assert.equal(merged.fitathlon.points, 300);
  assert.equal(merged.fitathlon.wins, 1);
  assert.equal(mergeSaveProgress(db, settle(db)).fitathlon.activeLobby, null);
});

test('merging independent prize receipts applies affordable purchases only once', () => {
  const db = activeDb({ format: 'pairs', events: ['volume'], window: 'session' }, [lift('earned-log', 200, 2)], [
    profile('first', { volume: 100 }), profile('second', { volume: 90 }), profile('fourth', { volume: 1 })
  ]);
  const end = db.fitathlon.activeLobby.endsAt;
  db.fitathlon = settleFitathlon(db, end).fitathlon;
  assert.equal(db.fitathlon.points, 60);
  const first = buyFitathlonPrize(db, 'dew', end + 5);
  const second = buyFitathlonPrize(db, 'treats', end + 10);
  assert.ok(first.ok && second.ok);
  const merged = mergeSaveProgress({ ...db, ...first }, { ...db, ...second });
  assert.equal(merged.fitathlon.points, 10);
  assert.deepEqual(Object.keys(merged.fitathlon.shopPurchasesByDate[localDateKey(end)]), ['dew']);
  assert.equal(merged.inventory.cloverDew, db.inventory.cloverDew + 3);
  assert.equal(merged.inventory.groveTreat, db.inventory.groveTreat);
});
