import assert from 'node:assert/strict';
import test from 'node:test';
import { buildProfilePayload } from '../src/net/sync.js';
import { mergeSaveProgress } from '../src/state/mergeSave.js';
import { migrateSave, SAVE_KEY, SAVE_SCHEMA_VERSION, validateSaveBackup } from '../src/state/schema.js';
import { createStore } from '../src/state/store.js';
import { localDateKey, summarizeWorkoutHistory, WORKOUT_PROGRAM_PRESETS } from '../src/training/workoutLog.js';
import { createWorkoutDraft, workoutProgramDraft } from '../src/ui/workoutLogger.js';
import { directionFromAxes, readGamepadInput } from '../src/world/controls.js';
import {
  canMoveTo, createGroveCampMap, createInteriorMap, createSpawnHubMap, findApproachPath, findPath,
  getInteractableAt, getPortalEntranceAt, HUB_PORTAL_ROUTES, MULTIPLAYER_LOBBY, SPAWN_HUB, WORKOUT_LAB
} from '../src/world/maps.js';

function storageFixture() {
  const values = new Map();
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value)
  };
}

test('control mode persists, migrates missing values, and merges independently of map changes', () => {
  const storage = storageFixture();
  const store = createStore(storage);
  assert.equal(store.getDb().activeMap, SPAWN_HUB);
  assert.equal(store.getDb().settings.controlMode, 'tap');
  for (const mode of ['dpad', 'joystick', 'off', 'tap']) {
    assert.equal(store.setControlMode(mode), true);
    assert.equal(createStore(storage).getDb().settings.controlMode, mode);
  }
  const local = createStore(storage).getDb();
  const cloud = migrateSave({ schemaVersion: 13, logs: {}, activeMap: 'island', settings: { controlMode: 'invalid' } });
  assert.equal(store.setControlMode('keyboard'), false);
  assert.equal(cloud.settings.controlMode, 'tap');
  assert.equal(mergeSaveProgress(local, cloud).settings.controlModeEditedAt, local.settings.controlModeEditedAt);
  assert.equal(mergeSaveProgress(local, cloud).activeMap, 'island');
});

test('tap routes find the shortest orthogonal path around blocked building tiles', () => {
  const map = createSpawnHubMap();
  const start = { x: 2, y: 6 };
  const goal = { x: 2, y: 3 };
  const route = findPath(map, start.x, start.y, goal.x, goal.y);
  assert.equal(route.length, 5);
  assert.deepEqual(route.at(-1), goal);
  let previous = start;
  for (const step of route) {
    assert.equal(canMoveTo(map, step.x, step.y), true);
    assert.equal(Math.abs(step.x - previous.x) + Math.abs(step.y - previous.y), 1);
    previous = step;
  }
  assert.equal(findPath(map, start.x, start.y, 2, 5), null);
});

test('Spawn Hub portals are reachable for tap interaction and walking, with a Grove Camp return', () => {
  const hub = createSpawnHubMap();
  const camp = createGroveCampMap();
  assert.equal(hub.interactables.length, 3);
  assert.equal(HUB_PORTAL_ROUTES['workout-lab'].map, WORKOUT_LAB);
  assert.equal(HUB_PORTAL_ROUTES['multiplayer-plaza'].map, MULTIPLAYER_LOBBY);
  assert.equal(HUB_PORTAL_ROUTES['story-gate'].map, camp.id);
  assert.equal(HUB_PORTAL_ROUTES['hub-gate'].map, hub.id);
  for (const map of [hub, camp]) {
    for (const portal of map.interactables.filter(item => item.entrance)) {
      const { x, y } = portal.entrance;
      assert.equal(getPortalEntranceAt(map, x, y), portal);
      assert.equal(getInteractableAt(map, portal.x, portal.y), portal);
      assert.equal(canMoveTo(map, x, y), true);
      assert.deepEqual(findApproachPath(map, map.spawn.x, map.spawn.y, portal).at(-1), { x, y });
      const route = HUB_PORTAL_ROUTES[portal.id];
      if (route.map) {
        const destination = route.map === hub.id ? hub : route.map === camp.id ? camp : createInteriorMap(route.map);
        assert.equal(canMoveTo(destination, route.pos.x, route.pos.y), true);
      }
    }
  }
});

test('a standard controller and thumbstick resolve to cardinal input with a dead zone', () => {
  assert.equal(directionFromAxes(0.05, -0.15), null);
  assert.equal(directionFromAxes(-0.7, 0.4), 'left');
  const pad = { axes: [0.5, -0.8], buttons: Array.from({ length: 16 }, () => ({ pressed: false })) };
  assert.equal(readGamepadInput(pad).dir, 'up');
  for (const index of [0, 1, 9, 15]) pad.buttons[index].pressed = true;
  assert.deepEqual(readGamepadInput(pad), { dir: 'right', confirm: true, cancel: true, menu: true });
});

test('routine CRUD, workout prefill and caps, lifetime history, and cloud deletion use liftlings.v1', () => {
  const storage = storageFixture();
  const store = createStore(storage);
  store.adoptStarter(0);
  const exercises = [{ name: 'Deadlift', sets: 3, reps: 5 }];
  const routine = store.saveWorkoutRoutine({ name: 'Technique', exercises });
  assert.ok(routine);
  assert.deepEqual(routine.exercises, exercises);
  assert.equal(store.saveWorkoutRoutine({ name: ' ', exercises }), null);
  const edited = store.saveWorkoutRoutine({ ...routine, name: 'Lower', exercises: [{ ...exercises[0], sets: 4 }] });
  const draft = workoutProgramDraft(store.getDb().workoutRoutines, edited.id);
  assert.equal(draft.programName, 'Lower');
  assert.equal(draft.exercises[0].sets, 4);
  assert.equal(draft.exercises[0].weight, 0);
  assert.equal(createWorkoutDraft('freestyle').exercises[0].name, '');
  assert.deepEqual(WORKOUT_PROGRAM_PRESETS.map(program => program.name), ['Push/Pull/Legs', 'Upper/Lower', 'Full Body', 'Cardio']);
  assert.equal(workoutProgramDraft([], 'ppl', 1).split, 'pull');

  draft.exercises[0].weight = 2000;
  draft.exercises.push({ name: 'Bike', mode: 'cardio', minutes: 30, distanceMiles: 8.25 });
  const saved = store.addWorkoutLog(draft);
  assert.equal(saved.entry.capped, true);
  assert.equal(saved.entry.tonnage, 30000);
  assert.equal(saved.snapshot.cardioMinutes7d, 30);
  const beforeDelete = createStore(storage).getDb();
  assert.equal(beforeDelete.workoutLogs[0].exercises[1].distanceMiles, 8.25);
  assert.equal(beforeDelete.workoutLogs[0].capped, true);
  assert.equal(store.deleteWorkoutRoutine(edited.id), true);
  assert.equal(store.deleteWorkoutRoutine(edited.id), false);
  const merged = mergeSaveProgress(createStore(storage).getDb(), beforeDelete);
  assert.equal(merged.workoutRoutines[0].deleted, true);
  assert.equal(workoutProgramDraft(merged.workoutRoutines, edited.id), null);
  assert.equal(merged.workoutLogs[0].programName, 'Lower');
  assert.deepEqual(summarizeWorkoutHistory(merged.workoutLogs), { totalWorkouts: 1, lifetimeVolume: 30000, volume7d: 30000, streak: 1 });
  assert.equal(validateSaveBackup(JSON.parse(storage.getItem(SAVE_KEY))).ok, true);
  const profile = buildProfilePayload(merged, 'fixture-profile');
  assert.ok(profile.training_snapshot);
  assert.doesNotMatch(JSON.stringify(profile), /Deadlift|distanceMiles|workoutRoutines/);

  const now = new Date();
  now.setDate(now.getDate() - 1);
  const manyLogs = Array.from({ length: 181 }, (_, index) => ({
    ...saved.entry, id: `fixture-${index}`, date: localDateKey(now), timestamp: +now
  }));
  const history = summarizeWorkoutHistory(migrateSave({ ...merged, workoutLogs: manyLogs }).workoutLogs);
  assert.equal(history.totalWorkouts, 181);
  assert.equal(history.lifetimeVolume, 181 * 30000);
  assert.equal(history.volume7d, 2 * 30000);
  assert.equal(history.streak, 1);
});

test('version 13 fixture keeps the old map, party, visit history and training records', () => {
  const fixture = {
    schemaVersion: 13, pet: 1, activeMap: 'grove-plaza',
    overworldPos: { 'grove-plaza': { x: 9, y: 6, dir: 'left' } },
    logs: { '0A': { time: 1760000000000, sets: {} } },
    workoutLogs: [{ id: 'legacy', split: 'cardio', timestamp: 1760000000000, cardioMinutes: 35 }]
  };
  const result = validateSaveBackup(fixture);
  assert.equal(result.ok, true);
  const { save } = result;
  assert.equal(save.schemaVersion, SAVE_SCHEMA_VERSION);
  assert.equal(save.activeMap, 'grove-plaza');
  assert.deepEqual(save.overworldPos['grove-plaza'], fixture.overworldPos['grove-plaza']);
  assert.equal(save.pet, fixture.pet);
  assert.equal(save.party.length, 1);
  assert.deepEqual(save.logs, fixture.logs);
  assert.deepEqual(save.workoutRoutines, []);
  assert.equal(save.workoutLogs[0].id, 'legacy');
  assert.equal(save.workoutLogs[0].cardioMinutes, 35);
});

test('empty warnings and overworld prompts cannot cover Settings or Trainer Card', async () => {
  const { readFile } = await import('node:fs/promises');
  const css = await readFile(new URL('../src/styles/main.css', import.meta.url), 'utf8');
  const { renderWeighInForm } = await import('../src/ui/weighIn.js');
  const html = renderWeighInForm(createStore(storageFixture()).getDb().trainer);
  assert.match(html, /<p class="warn" data-weigh-in-error role="status"><\/p>/);
  assert.match(css, /\.warn:empty[\s\S]*?#toast:empty[\s\S]*?display:\s*none\s*!important/);
  assert.match(css, /body:has\(dialog\[open\][^\n]*#world-interaction,[\s\S]*?#toast\s*\{\s*display:\s*none\s*!important/);
  assert.match(css, /#world-interaction:has\(\[data-prompt-label\]:empty\)/);
});
