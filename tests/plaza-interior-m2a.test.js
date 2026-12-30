import assert from 'node:assert/strict';
import test from 'node:test';
import { createDefaultSave } from '../src/state/schema.js';
import { renderColosseumLobby } from '../src/ui/colosseum.js';
import { createDialogueController } from '../src/ui/dialogue.js';
import { renderGameShell } from '../src/ui/gameShell.js';
import { playPavilionInteraction } from '../src/ui/plazaPavilion.js';
import { createOverworldEngine } from '../src/world/engine.js';
import { findOpenFollowerTile } from '../src/world/followerTrail.js';
import {
  canMoveTo, createGroveCampMap, createGrovePlazaMap, createInteriorMap, createIslandMap, createSpawnHubMap,
  findPath, findApproachPath, getBuildingProximity, getFacingTile, getInteractionPrompt, getNearbyInteractable, getPortalEntranceAt, getWorldTransition,
  HUB_PORTAL_ROUTES, MULTIPLAYER_LOBBY, SPAWN_HUB, TILE_SIZE, WORKOUT_LAB
} from '../src/world/maps.js';

const directions = ['up', 'down', 'left', 'right'];

function mockBrowser(t, { reduced = true } = {}) {
  const noop = () => {};
  const events = { addEventListener: noop, removeEventListener: noop };
  const canvasText = [];
  let frame;
  function makeCanvas(cols = 16, rows = 16) {
    const ctx = new Proxy({
      fillText: text => canvasText.push(text),
      getImageData: () => assert.fail('Runtime canvas readback'),
      createRadialGradient: () => ({ addColorStop: noop })
    }, {
      get: (target, key) => target[key] ?? noop
    });
    const canvas = {
      ...events, getContext: () => ctx,
      getBoundingClientRect: () => ({ left: 0, top: 0, width: cols * TILE_SIZE, height: rows * TILE_SIZE })
    };
    ctx.canvas = canvas;
    return canvas;
  }
  for (const [key, value] of Object.entries({
    document: { ...events, createElement: () => makeCanvas() },
    window: { ...events, devicePixelRatio: 1, matchMedia: () => ({ matches: reduced }) },
    Image: class { complete = true; naturalWidth = 252; },
    requestAnimationFrame: fn => { frame = fn; return 1; },
    cancelAnimationFrame: noop
  })) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    globalThis[key] = value;
    t.after(() => original ? Object.defineProperty(globalThis, key, original) : delete globalThis[key]);
  }
  return { makeCanvas, frame: ms => frame(performance.now() + ms), canvasText, events };
}

test('every map renders the shared top-layer pill and paints no interaction text into its canvas', t => {
  const { makeCanvas, frame, canvasText } = mockBrowser(t);
  const { trainer } = createDefaultSave();
  const maps = [
    createSpawnHubMap(), createGroveCampMap(), createGrovePlazaMap(), createIslandMap(),
    createInteriorMap(WORKOUT_LAB), createInteriorMap(MULTIPLAYER_LOBBY)
  ];
  for (const map of maps) {
    assert.match(renderGameShell(trainer, map.name), /<\/canvas>.*id="world-interaction" hidden.*A \/ Space.*Tap/s);
    const shown = new Set();
    for (let y = 0; y < map.rows; y++) {
      for (let x = 0; x < map.cols; x++) {
        if (!canMoveTo(map, x, y)) continue;
        for (const dir of directions) {
          const target = getNearbyInteractable(map, x, y, dir);
          const label = getInteractionPrompt(map, { x, y, dir });
          if (!target) {
            assert.equal(label, null);
            continue;
          }
          assert.match(label, /^.+ · .+$/);
          if (shown.has(target.id)) continue;
          shown.add(target.id);
          let blocked = false;
          const prompts = [];
          const engine = createOverworldEngine({
            map, canvas: makeCanvas(map.cols, map.rows), initialPos: { x, y, dir },
            isBlocked: () => blocked, onInteractionPrompt: prompt => prompts.push(prompt)
          });
          assert.equal(prompts.at(-1), label, `${map.id}: ${target.id}`);
          blocked = true;
          frame(20);
          assert.equal(prompts.at(-1), null);
          engine.destroy();
        }
      }
    }
    assert.deepEqual([...shown].sort(), map.interactables.map(it => it.id).sort(), map.id);
  }
  assert.deepEqual(canvasText, []);
});

test('the East Wing threshold and southbound Exit Mat use the shared door transition and leave safe arrivals', t => {
  const { makeCanvas } = mockBrowser(t);
  const hub = createSpawnHubMap();
  const plaza = createInteriorMap(MULTIPLAYER_LOBBY);
  const calls = [];
  const enter = (map, initialPos) => createOverworldEngine({
    map, initialPos, canvas: makeCanvas(map.cols, map.rows),
    onTransition: (portal, animation) => calls.push([portal.id, animation.effect])
  });

  const corner = enter(hub, { x: 10, y: 6, dir: 'up' });
  assert.equal(getInteractionPrompt(hub, corner.getPosition()), null);
  corner.moveDir('up');
  assert.deepEqual(calls, []);
  corner.destroy();

  for (const [map, position, id, destination] of [
    [hub, { x: 11, y: 6, dir: 'up' }, 'multiplayer-plaza', plaza],
    [plaza, { x: 7, y: 8, dir: 'down' }, 'plaza-exit', hub]
  ]) {
    const engine = enter(map, position);
    assert.equal(engine.interact(), true);
    assert.deepEqual(calls.pop(), [id, 'door']);
    engine.destroy();

    const route = HUB_PORTAL_ROUTES[id];
    assert.equal(route.map, destination.id);
    assert.equal(getWorldTransition(destination, route.pos, 'step'), null);
    assert.ok(canMoveTo(destination, route.pos.x, route.pos.y));
    const follower = findOpenFollowerTile(destination, route.pos.x, route.pos.y, route.pos.dir);
    assert.equal(getPortalEntranceAt(destination, follower.x, follower.y), null);
  }
  assert.deepEqual(HUB_PORTAL_ROUTES['plaza-exit'], { map: SPAWN_HUB, pos: { x: 11, y: 6, dir: 'down' } });
  assert.equal(getWorldTransition(plaza, { x: 7, y: 9, dir: 'right' }, 'step'), null);
});

test('pavilion counters accept only reachable aligned spots and keep staff gates locked', () => {
  const map = createInteriorMap(MULTIPLAYER_LOBBY);
  assert.equal(map.counterStaff.length, 3);
  for (const npc of map.counterStaff) {
    const front = map.props.find(p => p.type === 'gym-counter' && p.y === npc.y + 1 && p.x === npc.cx - 2);
    assert.equal(front.x + (front.w - 1) / 2, npc.cx);
    const gate = map.props.find(p => p.type === 'gym-counter-gate' && p.y === npc.y && p.x === front.x);
    assert.equal(canMoveTo(map, gate.x, gate.y), false);
    const aligned = [];
    for (let y = 0; y < map.rows; y++) {
      for (let x = 0; x < map.cols; x++) {
        if (!canMoveTo(map, x, y)) continue;
        for (const dir of directions) {
          if (getNearbyInteractable(map, x, y, dir)?.id !== npc.id) continue;
          aligned.push({ x, y, dir });
          assert.ok(findPath(map, map.spawn.x, map.spawn.y, x, y));
          const facing = getFacingTile(x, y, dir);
          assert.ok(facing.y === npc.y || Math.abs(facing.x - npc.cx) <= 1);
        }
      }
    }
    assert.deepEqual(aligned.sort((a, b) => a.y - b.y || a.x - b.x),
      [...npc.triggerTiles].sort((a, b) => a.y - b.y || a.x - b.x));
    assert.ok(aligned.length >= 3);
    assert.equal(getNearbyInteractable(map, front.x, front.y + 1, 'up'), null);
    assert.equal(getNearbyInteractable(map, front.x + front.w - 1, front.y + 1, 'up'), null);
  }
});

test('the Referee aligns before dialogue and only Yes opens the existing Versus lobby', t => {
  const { makeCanvas, frame, events } = mockBrowser(t, { reduced: false });
  const rootEl = { ...events, dataset: {}, hidden: true, innerHTML: '', querySelectorAll: () => [] };
  const dialogue = createDialogueController({ rootEl });
  t.after(() => dialogue.destroy());
  const map = createInteriorMap(MULTIPLAYER_LOBBY);
  const db = createDefaultSave();
  const referee = map.counterStaff.find(npc => npc.id === 'plaza-referee');
  let lobby;
  const engine = createOverworldEngine({
    map, canvas: makeCanvas(map.cols, map.rows),
    initialPos: { x: referee.cx - 1, y: referee.y + 2, dir: 'up' },
    onInteract: target => playPavilionInteraction(target, {
      dialogue, db,
      openColosseum: tab => { lobby = renderColosseumLobby(db, { activeTab: tab }); }
    })
  });
  assert.equal(engine.interact(), true);
  assert.equal(dialogue.isOpen(), false);
  frame(180);
  assert.equal(referee.x, referee.cx - 1);
  assert.equal(referee.dir, 'down');
  assert.equal(dialogue.isOpen(), true);
  assert.match(rootEl.innerHTML, /cap-ember/);
  dialogue.advance();
  assert.match(rootEl.innerHTML, /Yes, open Versus.*Not right now/s);
  dialogue.navigate('down');
  dialogue.advance();
  assert.equal(lobby, undefined);

  assert.equal(engine.interact(), true);
  dialogue.advance();
  dialogue.advance();
  assert.equal(dialogue.isOpen(), false);
  assert.match(lobby, /aria-selected="true"[^>]+data-col="tab:versus"/);
  engine.destroy();
});

test('building names appear by proximity without triggering entry', t => {
  const { makeCanvas } = mockBrowser(t);
  const map = createSpawnHubMap();
  const prompts = [], transitions = [];
  const engine = createOverworldEngine({ map, canvas: makeCanvas(map.cols, map.rows),
    initialPos: { x: 4, y: 7, dir: 'down' },
    onInteractionPrompt: value => prompts.push(value), onTransition: value => transitions.push(value) });
  assert.equal(prompts.at(-1), 'Workout Lab');
  assert.equal(getBuildingProximity(map, { x: 4, y: 7 }), 'Workout Lab');
  engine.moveDir('down');
  engine.moveDir('down');
  assert.equal(prompts.at(-1), null);
  assert.deepEqual(transitions, []);
  engine.destroy();
});

test('top counters and both kiosks have reachable tap approaches', () => {
  const map = createInteriorMap(MULTIPLAYER_LOBBY);
  assert.equal(new Set(map.counterStaff.map(npc => npc.type)).size, 3);
  assert.ok(map.counterStaff.every(npc => npc.y === 2));
  for (const id of ['plaza-prizes', 'plaza-fitathlon', 'plaza-referee', 'plaza-info', 'plaza-trophies']) {
    const target = map.interactables.find(it => it.id === id);
    assert.ok(findApproachPath(map, map.spawn.x, map.spawn.y, target)?.length, id);
  }
});
