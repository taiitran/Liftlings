import { cameraAxis, cameraViewport, worldToScreen } from '../src/world/camera.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import { buildPartyBattleTeam } from '../src/battle/engine.js';
import { buildProfilePayload } from '../src/net/sync.js';
import { mergeSaveProgress } from '../src/state/mergeSave.js';
import { migrateSave, SAVE_SCHEMA_VERSION, validateSaveBackup } from '../src/state/schema.js';
import { createStore } from '../src/state/store.js';
import { createWorkoutLogEntry, todaysWorkout, workoutProgress } from '../src/training/workoutLog.js';
import { createDialogueController } from '../src/ui/dialogue.js';
import { createOverworldEngine } from '../src/world/engine.js';
import { renderWorkoutLoggerModal, todaysWorkoutDraft, workoutStationView } from '../src/ui/workoutLogger.js';
import { findOpenFollowerTile } from '../src/world/followerTrail.js';
import {
  canMoveTo, coachMeeting, createGroveCampMap, createInteriorMap, createSpawnHubMap, findApproachPath, findPath,
  getInteractableAt, getNearbyInteractable, getPortalEntranceAt, getWorldTransition, getWorkoutInteractionPrompt,
  HUB_PORTAL_ROUTES, MULTIPLAYER_LOBBY,
  SPAWN_HUB, WORKOUT_LAB
} from '../src/world/maps.js';
import { durationForTransition, resolvePortalDestination } from '../src/world/transitions.js';

function memoryStorage() {
  const values = new Map();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
}

test('only the exact wing threshold triggers on a step or when faced and confirmed', () => {
  const hub = createSpawnHubMap();
  for (const portal of hub.interactables) {
    const { x, y } = portal.entrance;
    assert.equal(canMoveTo(hub, x, y), true);
    assert.equal(getWorldTransition(hub, { x, y, dir: 'up' }, 'step'), portal);
    assert.equal(getWorldTransition(hub, { x, y: y + 1, dir: 'up' }, 'confirm'), portal);
    assert.equal(getWorldTransition(hub, { x, y: y + 1, dir: 'up' }, 'step'), null);
    assert.equal(getNearbyInteractable(hub, x, y + 1, 'down'), null);
    assert.equal(getWorldTransition(hub, { x: x - 1, y: y + 1, dir: 'up' }, 'confirm'), null);
    assert.equal(getWorldTransition(hub, { x: x - 1, y, dir: 'right' }, 'step'), null);
  }
  assert.equal(canMoveTo(hub, 3, 5), false);
  const route = findPath(hub, 6, 3, 8, 3);
  assert.ok(route.length > 2);
  assert.ok(route.every(({ x, y }) => !getPortalEntranceAt(hub, x, y)));
  assert.equal(durationForTransition('door'), 410);
  assert.equal(durationForTransition('warp'), 560);
});

test('interior Exit Mats are southbound and exterior arrivals and follower tiles stay clear', () => {
  const hub = createSpawnHubMap();
  for (const [id, exit] of [[WORKOUT_LAB, 'workout-exit'], [MULTIPLAYER_LOBBY, 'plaza-exit']]) {
    const map = createInteriorMap(id);
    assert.equal(getWorldTransition(map, map.spawn, 'step'), null);
    assert.equal(getWorldTransition(map, { ...map.spawn, dir: 'down' }, 'confirm').id, exit);
    assert.equal(getWorldTransition(map, { x: 7, y: 9, dir: 'down' }, 'step').id, exit);
    assert.equal(getWorldTransition(map, { x: 7, y: 9, dir: 'right' }, 'step'), null);
    const { map: destination, pos } = HUB_PORTAL_ROUTES[exit];
    assert.equal(destination, SPAWN_HUB);
    assert.equal(pos.dir, 'down');
    assert.equal(canMoveTo(hub, pos.x, pos.y), true);
    assert.equal(getWorldTransition(hub, pos, 'step'), null);
    assert.equal(getWorldTransition(hub, pos, 'confirm'), null);
    const follower = findOpenFollowerTile(hub, pos.x, pos.y, pos.dir);
    assert.notEqual(follower.x, undefined);
    assert.equal(canMoveTo(hub, follower.x, follower.y), true);
    assert.equal(getPortalEntranceAt(hub, follower.x, follower.y), null);
  }
});

test('Workout Lab stations are reachable and route to the shared Today, Programs, Log and Progress views', () => {
  const map = createInteriorMap(WORKOUT_LAB);
  const store = createStore(memoryStorage());
  const routine = store.saveWorkoutRoutine({ name: 'Strength & Form', exercises: [{ name: 'Deadlift', sets: 3, reps: 5 }] });
  assert.equal(store.setActiveWorkoutProgram(routine.id), true);
  for (const station of map.interactables) {
    const path = findApproachPath(map, map.spawn.x, map.spawn.y, station);
    assert.ok(path?.length, station.id);
    let previous = map.spawn;
    for (const tile of path) {
      assert.equal(Math.abs(tile.x - previous.x) + Math.abs(tile.y - previous.y), 1, station.id);
      assert.equal(canMoveTo(map, tile.x, tile.y), true, station.id);
      previous = tile;
    }
    const { x, y } = path.at(-1);
    if (station.entrance) {
      assert.equal(getWorldTransition(map, { x, y, dir: 'down' }, 'step'), station);
    } else {
      const facing = ['up', 'down', 'left', 'right'].find(dir => {
        return getNearbyInteractable(map, x, y, dir) === station;
      });
      assert.ok(facing, station.id);
      assert.equal(getNearbyInteractable(map, x, y, facing), station);
    }
  }
  const db = store.getDb();
  const today = workoutStationView('lab-today', db);
  const board = renderWorkoutLoggerModal(db, undefined, today);
  assert.match(board, /Today’s Scheduled Workout.*Strength &amp; Form/s);
  assert.match(board, /What’s New.*Weekly goal/s);
  assert.match(board, /data-wl="start-today"/);
  assert.match(renderWorkoutLoggerModal(db, undefined, workoutStationView('lab-coach', db)), /New routine.*Active program/s);
  assert.equal(workoutStationView('lab-progress', db).tab, 'progress');
  assert.deepEqual(workoutStationView('lab-lift', db).draft, todaysWorkoutDraft(db));
  assert.equal(workoutStationView('lab-lift', db).draft.exercises[0].name, 'Deadlift');
  assert.equal(workoutStationView('lab-cardio', db).draft.exercises[0].mode, 'cardio');
  assert.equal(store.deleteWorkoutRoutine(routine.id), true);
  assert.equal(todaysWorkout(store.getDb()).programId, 'ppl');
});

test('Workout Lab zoning leaves both sides of the welcome desk and the lifting-to-cardio aisle open', () => {
  const map = createInteriorMap(WORKOUT_LAB);
  const byId = id => map.interactables.find(station => station.id === id);
  const today = byId('lab-today'), progress = byId('lab-progress');
  assert.equal(today.y, progress.y);
  assert.equal(progress.x - (today.x + today.w), 1);
  assert.equal((today.x + progress.x + progress.w) / 2, map.spawn.x + .5);
  const desk = map.props.find(prop => prop.type === 'gym-counter');
  assert.equal(desk.w, 5);
  assert.equal(desk.x + (desk.w - 1) / 2, map.spawn.x);
  assert.equal(byId('workout-exit').y - desk.y - 1, 2);
  for (const x of [desk.x - 1, desk.x + desk.w]) {
    for (const y of [desk.y - 1, desk.y, desk.y + 1]) assert.ok(canMoveTo(map, x, y));
  }
  const rack = byId('lab-lift'), cardio = byId('lab-cardio');
  assert.equal(cardio.x, map.props.find(prop => prop.type === 'gym-bench').x);
  for (const [x, y, dir] of [[cardio.x - 1, cardio.y, 'right'], [cardio.x, cardio.y + 1, 'up']]) {
    assert.ok(findPath(map, map.spawn.x, map.spawn.y, x, y)?.length);
    assert.equal(getNearbyInteractable(map, x, y, dir), cardio);
  }
  assert.ok(cardio.y - (rack.y + rack.h) >= 2);
  for (let y = rack.y + rack.h; y < cardio.y; y++) {
    for (let x = rack.x; x < rack.x + rack.w; x++) assert.ok(canMoveTo(map, x, y));
  }
  const recovery = byId('lab-recovery');
  assert.equal(recovery.x, 1);
  for (let y = 1; y <= 8; y++) assert.ok(canMoveTo(map, recovery.x + recovery.w, y));
});

test('Workout Lab prompts describe the aligned target and clear when the player turns or leaves', () => {
  const map = createInteriorMap(WORKOUT_LAB);
  const prompt = (x, y, dir) => getWorkoutInteractionPrompt(map, { x, y, dir });
  assert.equal(prompt(4, 7, 'up'), null);
  for (const [x, y, facing, away, text] of [
    [5, 3, 'up', 'left', 'Check · Today’s Board'],
    [8, 3, 'up', 'left', 'View · PRs & Progress'],
    [11, 5, 'up', 'down', 'Log Lifts · Power Rack'],
    [12, 7, 'right', 'up', 'Log Cardio · Treadmill'],
    [13, 8, 'up', 'left', 'Log Cardio · Treadmill'],
    [3, 5, 'left', 'up', 'Heal · Hydration & Recovery'],
    [7, 8, 'down', 'right', 'Exit · Spawn Hub']
  ]) {
    assert.equal(prompt(x, y, facing), text);
    assert.equal(prompt(x, y, away), null);
  }
  for (const [y, facing, away] of [[3, 'down', 'left'], [7, 'up', 'left']]) {
    for (const x of [6, 7, 8]) {
      assert.equal(prompt(x, y, facing), 'Talk · Coach (Programs)');
      assert.equal(prompt(x, y, away), null);
    }
  }
  assert.equal(prompt(10, 5, 'left'), 'Talk · Coach (Programs)');
  assert.equal(prompt(4, 5, 'right'), 'Talk · Coach (Programs)');
  for (const [x, y, dir] of [[4, 6, 'right'], [5, 7, 'up'], [9, 7, 'up'], [5, 3, 'down'], [9, 3, 'down']]) {
    assert.equal(prompt(x, y, dir), null);
  }
});

function coachTestBrowser(t, reduced = true) {
  let frame;
  const events = new Map();
  const canvasEvents = new Map();
  const noop = () => {};
  const eventTarget = { addEventListener: noop, removeEventListener: noop };
  const globals = {
    document: eventTarget,
    window: {
      ...eventTarget, devicePixelRatio: 1, matchMedia: () => ({ matches: reduced }),
      addEventListener: (type, listener, capture) => { if (capture) events.set(type, listener); }
    },
    Image: class { complete = false; },
    requestAnimationFrame: callback => { frame = callback; return 1; },
    cancelAnimationFrame: noop
  };
  for (const [key, value] of Object.entries(globals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
    t.after(() => original ? Object.defineProperty(globalThis, key, original) : delete globalThis[key]);
  }
  const canvas = {
    ...eventTarget, getContext: () => ({}),
    addEventListener: (type, listener) => canvasEvents.set(type, listener),
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 768, height: 480 })
  };
  return {
    canvas, frame: ms => frame(performance.now() + ms), events, eventTarget,
    tap: (x, y) => {
      const rect = canvas.getBoundingClientRect();
      const viewport = cameraViewport(rect.width, rect.height, 1);
      const cameraX = cameraAxis(0, viewport.viewW, 16 * 48, viewport.scale);
      const cameraY = cameraAxis(0, viewport.viewH, 10 * 48, viewport.scale);
      const point = worldToScreen((x + .5) * 48, (y + .5) * 48, rect, viewport, cameraX, cameraY);
      canvasEvents.get('click')({ clientX: point.x, clientY: point.y });
    }
  };
}

test('the live HUD prompt disappears on movement and while an overlay blocks interaction', t => {
  const { canvas, frame } = coachTestBrowser(t);
  const prompts = [];
  let blocked = false;
  const engine = createOverworldEngine({
    canvas, map: createInteriorMap(WORKOUT_LAB), initialPos: { x: 11, y: 7, dir: 'right' },
    isBlocked: () => blocked, onInteractionPrompt: prompt => prompts.push(prompt)
  });
  frame(16);
  assert.deepEqual(prompts, []);
  engine.moveDir('right');
  frame(32);
  assert.equal(prompts.at(-1), 'Log Cardio · Treadmill');
  blocked = true;
  frame(48);
  assert.equal(prompts.at(-1), null);
  blocked = false;
  frame(64);
  assert.equal(prompts.at(-1), 'Log Cardio · Treadmill');
  engine.moveDir('down');
  frame(80);
  assert.equal(prompts.at(-1), null);
  engine.destroy();
});

test('the closed staff gate cannot be opened or crossed, including after talking to the Coach', t => {
  const { canvas, tap } = coachTestBrowser(t);
  const map = createInteriorMap(WORKOUT_LAB);
  const gate = map.props.find(prop => prop.type === 'gym-counter-gate');
  const initialPos = { x: gate.x - 1, y: gate.y, dir: 'right' };
  const calls = [];
  const engine = createOverworldEngine({ canvas, map, initialPos, onInteract: it => calls.push(it.action) });
  assert.equal(getInteractableAt(map, gate.x, gate.y), null);
  tap(gate.x, gate.y);
  assert.deepEqual(calls, []);
  engine.interact();
  assert.deepEqual(calls, ['lab-coach']);
  assert.equal(gate.solid, true);
  assert.equal(engine.moveDir('right'), false);
  tap(gate.x + 1, gate.y); // Tapping the Coach may open dialogue but never admits the Trainer.
  assert.deepEqual(engine.getPosition(), initialPos);
  assert.equal(findPath(map, initialPos.x, initialPos.y, gate.x + 1, gate.y), null);
  assert.equal(gate.solid, true);
  engine.destroy();

  const reloaded = createOverworldEngine({ canvas, map, initialPos: { x: 8, y: 5, dir: 'left' } });
  assert.deepEqual(reloaded.getPosition(), { ...map.spawn, dir: 'left' });
  reloaded.destroy();
});

test('all eight aligned spots face the Coach directly and wait for his approach before dialogue', t => {
  const browser = coachTestBrowser(t, false);
  for (const [position, expected] of [
    [{ x: 6, y: 7, dir: 'up' }, { x: 6, dir: 'down' }],
    [{ x: 7, y: 7, dir: 'up' }, { x: 7, dir: 'down' }],
    [{ x: 8, y: 7, dir: 'up' }, { x: 8, dir: 'down' }],
    [{ x: 6, y: 3, dir: 'down' }, { x: 6, dir: 'up' }],
    [{ x: 7, y: 3, dir: 'down' }, { x: 7, dir: 'up' }],
    [{ x: 8, y: 3, dir: 'down' }, { x: 8, dir: 'up' }],
    [{ x: 4, y: 5, dir: 'right' }, { x: 6, dir: 'left' }],
    [{ x: 10, y: 5, dir: 'left' }, { x: 8, dir: 'right' }]
  ]) {
    const map = createInteriorMap(WORKOUT_LAB);
    const calls = [];
    const engine = createOverworldEngine({
      canvas: browser.canvas, map, initialPos: position, onInteract: it => calls.push(it.action)
    });
    assert.equal(map.coach.dir, 'down');
    assert.deepEqual(coachMeeting(map.coach, position), expected);
    engine.interact();
    assert.equal(map.coach.x, expected.x);
    if (expected.x !== map.coach.cx) {
      assert.deepEqual(calls, []);
      browser.frame(350);
    }
    assert.equal(map.coach.dir, expected.dir);
    assert.deepEqual(calls, ['lab-coach']);
    engine.destroy();
  }
});

test('misaligned corners do not talk, while a tap on the Coach routes to the nearest aligned spot', t => {
  const { canvas, tap } = coachTestBrowser(t);
  for (const position of [
    { x: 4, y: 6, dir: 'right' }, { x: 5, y: 7, dir: 'up' },
    { x: 9, y: 7, dir: 'up' }, { x: 5, y: 3, dir: 'down' },
    { x: 9, y: 3, dir: 'down' }, { x: 10, y: 4, dir: 'left' },
    { x: 6, y: 7, dir: 'down' }
  ]) {
    const map = createInteriorMap(WORKOUT_LAB);
    const calls = [];
    const engine = createOverworldEngine({ canvas, map, initialPos: position, onInteract: it => calls.push(it.action) });
    engine.interact();
    assert.deepEqual(calls, []);
    assert.equal(map.coach.x, map.coach.cx);
    engine.destroy();
  }

  const map = createInteriorMap(WORKOUT_LAB);
  const calls = [];
  const engine = createOverworldEngine({
    canvas, map, initialPos: { x: 4, y: 6, dir: 'right' }, onInteract: it => calls.push(it.action)
  });
  tap(5, 6);
  assert.deepEqual(calls, []);
  tap(7, 5);
  assert.deepEqual(engine.getPosition(), { x: 4, y: 5, dir: 'right' });
  assert.equal(map.coach.x, 6);
  assert.equal(map.coach.dir, 'left');
  assert.deepEqual(calls, ['lab-coach']);
  engine.destroy();
});

test('Coach dialogue shows the Mana Seed portrait and requires an affirmative choice to open Programs', t => {
  const { events, eventTarget } = coachTestBrowser(t);
  const rootEl = { ...eventTarget, dataset: {}, hidden: true, innerHTML: '', querySelectorAll: () => [] };
  const dialogue = createDialogueController({ rootEl });
  t.after(() => dialogue.destroy());
  let programsOpened = 0;
  const play = () => dialogue.play([{ portrait: 'coach', speaker: 'Coach', text: 'View your programs?' }], {
    choices: [{ label: 'Yes, view Programs', onSelect: () => programsOpened++ }, { label: 'Not right now' }]
  });
  const key = value => events.get('keydown')({ key: value, preventDefault() {}, stopImmediatePropagation() {} });
  play();
  assert.equal(programsOpened, 0);
  assert.match(rootEl.innerHTML, /band-ember/);
  assert.match(rootEl.innerHTML, /Yes, view Programs.*Not right now/s);
  key('ArrowDown');
  key(' ');
  assert.equal(dialogue.isOpen(), false);
  assert.equal(programsOpened, 0);
  play();
  key('Escape');
  assert.equal(programsOpened, 0);
  play();
  key('Enter');
  assert.equal(programsOpened, 1);
  assert.equal(dialogue.isOpen(), false);
});

test('scheduled split rotates after a logged training day and persists via the existing workout logs', () => {
  const storage = memoryStorage();
  const store = createStore(storage);
  const today = +new Date(2026, 10, 4, 14);
  const tomorrow = +new Date(2026, 10, 5, 14);
  const draft = todaysWorkoutDraft(store.getDb(), today);
  assert.equal(draft.split, 'push');
  store.addWorkoutLog({ ...draft, timestamp: today });
  const restored = createStore(storage).getDb();
  assert.equal(todaysWorkout(restored, today).completedToday, true);
  assert.equal(todaysWorkout(restored, today).split, 'push');
  assert.equal(todaysWorkout(restored, tomorrow).split, 'pull');
  assert.equal(store.setActiveWorkoutProgram('upper-lower'), true);
  const newestSelection = createStore(storage).getDb();
  assert.equal(mergeSaveProgress(newestSelection, restored).activeWorkoutProgram.id, 'upper-lower');
});

test('PRs calculate heaviest weight, per-set volume and estimated 1RM per lift across all history', () => {
  const now = +new Date(2026, 10, 4, 14);
  const logs = [
    createWorkoutLogEntry({ timestamp: +new Date(2026, 8, 1, 14), exercises: [
      { name: 'Back Squat', sets: 3, reps: 10, weight: 160 },
      { name: 'Deadlift', sets: 1, reps: 1, weight: 320 }
    ] }),
    createWorkoutLogEntry({ timestamp: now, exercises: [
      { name: 'back squat', sets: 1, reps: 3, weight: 200 },
      { name: 'Bike', mode: 'cardio', minutes: 30 },
      { name: 'Pull-up', mode: 'bodyweight', reps: 8, sets: 3 }
    ] })
  ];
  const progress = workoutProgress(logs, now);
  assert.deepEqual(progress.personalRecords.map(({ name, heaviest, bestSetVolume, estimated1RM }) =>
    [name, heaviest, bestSetVolume, estimated1RM]), [
    ['Back Squat', 200, 1600, 220],
    ['Deadlift', 320, 320, 320]
  ]);
  assert.equal(progress.lifetimeVolume, 5720);
  assert.equal(progress.volume7d, 600);
  assert.equal(progress.daily.length, 7);
  assert.equal(progress.daysTrained, 1);
  const pane = renderWorkoutLoggerModal({ workoutLogs: logs }, undefined, { tab: 'progress' });
  assert.match(pane, /PRs &amp; Progress.*Daily lifting volume.*All-time lift records.*Deadlift.*Recent sessions/s);
});

test('recovery fully heals and clears status of active squad members, including fainted members across reload and merge', () => {
  const storage = memoryStorage();
  const store = createStore(storage);
  store.adoptStarter(0);
  store.addLiftlingToRoster('cinder');
  store.addLiftlingToRoster('ripplet');
  const [lead, reserve, bench] = store.getDb().party;
  store.removeFromParty(bench);
  const injury = [
    { uid: lead, hp: 0, maxHp: 23, fainted: true },
    { uid: reserve, hp: 5, maxHp: 22, status: 'dazed', statusTurns: 2 },
    { uid: bench, hp: 4, maxHp: 21, status: 'scorched' }
  ];
  assert.equal(store.recordSquadCondition(injury), true);
  const injured = createStore(storage).getDb();
  const storyTeam = buildPartyBattleTeam(injured, 1, { carryCondition: true });
  assert.equal(storyTeam[0].uid, reserve);
  assert.equal(storyTeam[0].status, 'dazed');
  assert.equal(storyTeam[1].hp, 0);
  assert.equal(buildPartyBattleTeam(injured, 1)[0].fainted, false);
  assert.equal(store.recoverActiveSquad(), true);
  const healed = createStore(storage).getDb();
  const merged = mergeSaveProgress(healed, injured);
  assert.ok(buildPartyBattleTeam(merged, 1, { carryCondition: true })
    .every(unit => unit.hp === unit.maxHp && !unit.status && !unit.statusTurns && !unit.fainted));
  assert.equal(merged.liftlingCondition[bench].status, 'scorched');
  assert.doesNotMatch(JSON.stringify(buildProfilePayload(merged, 'fixture')), /liftlingCondition|lastStoryLocation/);
});

test('Story warp resumes the latest Story location independently of hub moves and old-device saves', () => {
  const storage = memoryStorage();
  const store = createStore(storage);
  const world = id => id === 'grove-camp' ? createGroveCampMap() : null;
  const first = resolvePortalDestination('story-gate', store.getDb(), world);
  assert.deepEqual(first.pos, { x: 1, y: 4, dir: 'right' });
  assert.equal(first.effect, 'warp');
  assert.equal(store.getDb().storyStarted, false);
  store.setActiveMap(first.map, first.pos);
  store.setOverworldPos(first.map, 5, 4, 'left', true);
  const back = HUB_PORTAL_ROUTES['hub-gate'];
  store.setActiveMap(back.map, back.pos);
  store.setOverworldPos(SPAWN_HUB, 6, 7, 'down', true);
  const restored = createStore(storage).getDb();
  assert.equal(restored.storyStarted, true);
  assert.deepEqual(restored.lastStoryLocation, { mapId: 'grove-camp', x: 5, y: 4, facing: 'left' });
  assert.deepEqual(resolvePortalDestination('story-gate', restored, world).pos, { x: 5, y: 4, dir: 'left' });
  const olderDevice = migrateSave({ schemaVersion: 14, logs: {}, activeMap: SPAWN_HUB });
  assert.deepEqual(mergeSaveProgress(restored, olderDevice).lastStoryLocation, restored.lastStoryLocation);
  assert.equal(getWorldTransition(createSpawnHubMap(), back.pos, 'confirm'), null);
  const invalid = { ...restored, lastStoryLocation: { mapId: 'grove-camp', x: 0, y: 4, facing: 'left' } };
  assert.deepEqual(resolvePortalDestination('story-gate', invalid, world).pos, first.pos);
});

test('v14 backups preserve their active map and chapter position, while new saves persist interior spawn', () => {
  const legacy = {
    schemaVersion: 14, logs: {}, pet: 1, activeMap: 'island',
    overworldPos: { island: { x: 6, y: 5, dir: 'right' } }
  };
  const { save, ok } = validateSaveBackup(legacy);
  assert.equal(ok, true);
  assert.equal(save.schemaVersion, SAVE_SCHEMA_VERSION);
  assert.equal(save.activeMap, 'island');
  assert.equal(save.storyStarted, true);
  assert.deepEqual(save.lastStoryLocation, { mapId: 'island', x: 6, y: 5, facing: 'right' });
  assert.equal(migrateSave({ schemaVersion: 14, logs: {}, activeMap: SPAWN_HUB }).storyStarted, false);
  const storage = memoryStorage();
  const store = createStore(storage);
  store.setActiveMap(WORKOUT_LAB, { x: 7, y: 8, dir: 'up' });
  store.setOverworldPos(WORKOUT_LAB, 8, 6, 'left', true);
  const saved = createStore(storage).getDb();
  assert.equal(saved.activeMap, WORKOUT_LAB);
  assert.deepEqual(saved.overworldPos[WORKOUT_LAB], { x: 8, y: 6, dir: 'left' });
});
