import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RIVAL_TYPES, TRAINER_ACCENTS } from '../src/data/campaign.js';
import { getSpeciesSpriteSrc, getStarterSpeciesId, SPECIES } from '../src/data/creatures.js';
import { REGION_THEMES } from '../src/data/plans/cartridge.js';
import { CHARACTERS, LANDMARKS, LIFTLINGS, plazaTrainer, trainerSprite } from '../src/data/sprites.js';
import { beast, npcAvatar, renderTrainerAvatar } from '../src/ui/kit.js';
import { renderPartyModal } from '../src/ui/party.js';
import { renderBattleModal } from '../src/ui/battle.js';
import { createOverworldEngine, followerStart, npcFacing } from '../src/world/engine.js';
import { canMoveTo, createGroveCampMap, MAP_PALETTES, TILE_SIZE } from '../src/world/maps.js';
import { actorFrame, characterFor, createAtlas, spriteImage } from '../src/world/sprites.js';
import { terrainLayer } from '../src/world/terrain.js';
import { CELL, MANA_SEED_DIRS } from '../src/data/humanSprites.js';

const directions = ['down', 'left', 'right', 'up'];
const pngs = new Map();

function checkCell({ src, size, x, y }) {
  if (!pngs.has(src)) pngs.set(src, readFileSync(new URL('../public/' + src, import.meta.url)));
  const bytes = pngs.get(src);
  assert.equal(bytes.toString('ascii', 1, 4), 'PNG');
  const width = bytes.readUInt32BE(16), height = bytes.readUInt32BE(20);
  assert.ok(x >= 0 && x + size <= width && x % size === 0, src);
  assert.ok(y >= 0 && y + size <= height && y % size === 0, src);
  return [width, height];
}

function checkActor(actor) {
  assert.deepEqual(Object.keys(actor.facing).sort(), directions);
  assert.equal(actor.facing.down, actor.portrait);
  if (actor.row != null) assert.equal(actor.facing.right.flip, false);
  else assert.deepEqual(actor.facing.right, { ...actor.facing.left, flip: true });
  for (const dir of directions) checkCell(actor.facing[dir]);
}

test('all species and evolutions share manifest portrait, back, silhouette, and battle assets', () => {
  assert.deepEqual(Object.keys(LIFTLINGS).sort(), Object.keys(SPECIES).sort());
  assert.ok(Object.keys(SPECIES).length >= 30, 'expected >= 30 curated Liftlings');
  for (const [id, species] of Object.entries(SPECIES)) {
    const actor = LIFTLINGS[id];
    assert.deepEqual(Object.keys(actor.facing).sort(), directions);
    assert.equal(actor.facing.down, actor.portrait);
    assert.equal(actor.id, id);
    assert.equal(getSpeciesSpriteSrc(id), actor.portrait.src);
    assert.equal(actor.battle, actor.portrait);
    for (const key of ['portrait', 'back', 'silhouette']) {
      const bytes = readFileSync(new URL('../public/' + actor[key].src, import.meta.url));
      assert.equal(bytes.toString('ascii', 1, 4), 'PNG', actor[key].src);
    }
    const unit = { ...species, speciesId: id, hp: 20, maxHp: 20, level: 1 };
    const html = renderBattleModal({
      status: 'active', playerTeam: [unit], enemyTeam: [unit], playerActiveIdx: 0, enemyActiveIdx: 0
    }, {});
    assert.equal(html.split('src="' + actor.portrait.src + '"').length, 2, id + ' enemy front');
    assert.equal(html.split('src="' + actor.back.src + '"').length, 2, id + ' player back');
    const party = renderPartyModal({ roster: [{ ...unit, uid: 'a', activeMoves: [] }], party: ['a'] });
    assert.ok(party.includes('src="' + actor.portrait.src + '"'), id);
    assert.ok(actor.portrait.src.startsWith('./sprites/liftlings/' + id + '_'), id);
  }
  for (let starter = 0; starter < 3; starter++) {
    for (let stage = 0; stage < 3; stage++) {
      const id = getStarterSpeciesId(starter, stage);
      assert.equal(SPECIES[id].stage, stage);
      assert.ok(beast(starter, stage).includes(LIFTLINGS[id].portrait.src));
    }
  }
});

test('legacy Trainer palettes and NPCs share the same portrait and world rows', () => {
  const rows = new Set();
  for (const style of ['cap', 'band', 'tuft']) {
    for (const accent of Object.keys(TRAINER_ACCENTS)) {
      const actor = characterFor('trainer', style, accent);
      assert.equal(actor, trainerSprite(style, accent));
      assert.equal(plazaTrainer(actor.id), actor);
      assert.equal(actor.id, style + '-' + accent);
      assert.ok(renderTrainerAvatar({ style, accent }).includes('data-sprite="' + actor.id + '"'));
      rows.add(actor.row);
    }
  }
  assert.equal(rows.size, 12);
  assert.equal(plazaTrainer('peer1'), trainerSprite('tuft', 'plum'));
  assert.equal(plazaTrainer('constructor'), trainerSprite('cap', 'tide'));
  for (const id of Object.keys(RIVAL_TYPES)) {
    assert.equal(characterFor('rival', null, null, id), CHARACTERS[id]);
    assert.ok(npcAvatar('rival', id).includes('data-sprite="' + id + '"'));
  }
  for (const actor of Object.values(CHARACTERS)) checkActor(actor);
  assert.equal(characterFor('professor'), CHARACTERS.professor);
  assert.ok(npcAvatar('professor').includes('data-sprite="professor"'));
});

test('Camp themes select distinct terrain, foliage and particle palettes with a safe fallback', () => {
  const themes = Object.keys(REGION_THEMES);
  assert.equal(themes.length, 5);
  for (const theme of themes) assert.equal(createGroveCampMap([], 'Koa', theme).theme, theme);
  for (const key of ['grass', 'water', 'treeLight', 'particle']) {
    assert.equal(new Set(themes.map(theme => MAP_PALETTES[theme][key])).size, themes.length);
  }
  assert.equal(createGroveCampMap([], 'Koa', 'unknown').theme, 'verdant');
  Object.values(LANDMARKS).forEach(checkCell);
});

// A recording context exercises the real cache and engine without requiring a DOM in node:test.
function fakeBrowser(t, reduced = false) {
  const noop = () => {};
  let next;
  const platform = { addEventListener: noop, removeEventListener: noop };
  function canvas() {
    const calls = [];
    const ctx = {
      calls, drawImage: (...args) => calls.push(args), setTransform: noop,
      beginPath: noop, ellipse: noop, arc: noop, fill: noop, fillRect: noop,
      translate: noop, scale: noop,
      createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      getImageData: (_, __, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      putImageData: (...args) => calls.push(args),
      save: noop, restore: noop, fillText: noop, measureText: () => ({ width: 30 })
    };
    ctx.canvas = { ...platform, getContext: () => ctx, getBoundingClientRect: () => ({ width: 320, height: 200 }) };
    return ctx.canvas;
  }
  const globals = {
    window: { ...platform, devicePixelRatio: 3, matchMedia: () => ({ matches: reduced }) },
    document: { ...platform, createElement: canvas },
    Image: class { complete = true; naturalWidth = 252; },
    requestAnimationFrame: fn => { next = fn; return 1; },
    cancelAnimationFrame: noop
  };
  for (const [key, value] of Object.entries(globals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    globalThis[key] = value;
    t.after(() => original ? Object.defineProperty(globalThis, key, original) : delete globalThis[key]);
  }
  return { canvas: canvas(), frame: ms => next(performance.now() + ms) };
}

test('terrain and all three walk phases in four directions are rasterized once per atlas', t => {
  fakeBrowser(t);
  const atlas = createAtlas(), map = createGroveCampMap();
  const layer = terrainLayer(atlas, map);
  assert.equal(layer, terrainLayer(atlas, map));
  assert.equal(layer.width, map.cols * TILE_SIZE);
  assert.equal(layer.getContext().imageSmoothingEnabled, false);
  assert.notEqual(terrainLayer(createAtlas(), map), layer);
  for (const actor of [...Object.values(CHARACTERS), ...Object.values(LIFTLINGS)]) {
    const frames = new Set();
    for (const dir of directions) {
      for (const phase of [0, 1, 2]) {
        const frame = actorFrame(atlas, actor, dir, phase);
        assert.equal(frame, actorFrame(atlas, actor, dir, phase));
        const calls = frame.getContext().calls;
        if (actor.row != null) {
          assert.ok(calls.length >= 5, actor.id + ' draws layered Mana Seed strips');
          assert.equal(calls[0][1], phase * CELL);
          assert.equal(calls[0][2], MANA_SEED_DIRS[dir] * CELL);
        } else {
          assert.equal(calls[0][0].src, actor.facing[dir].src);
          assert.equal(calls.length, 1);
        }
        frames.add(frame);
      }
    }
    assert.equal(frames.size, 12);
  }
});

for (const reduced of [false, true]) {
  test('partner follows the previous tile around corners and turns to greet (reduced=' + reduced + ')', t => {
    const { canvas, frame } = fakeBrowser(t, reduced);
    const map = createGroveCampMap();
    const engine = createOverworldEngine({ canvas, map, leadSpeciesId: 'dewkit' });
    assert.equal(canvas.width, 960);
    assert.equal(canvas.height, 600);
    assert.deepEqual(engine.getFollower(), { id: 'dewkit', x: 7, y: 4, dir: 'down' });
    for (const [dir, facing] of [['right', 'down'], ['down', 'right'], ['left', 'down'], ['up', 'left']]) {
      const { x, y } = engine.getPosition();
      assert.ok(engine.moveDir(dir));
      frame(160);
      assert.deepEqual(engine.getFollower(), { id: 'dewkit', x, y, dir: facing });
      assert.equal(engine.getPosition().dir, dir);
    }
    engine.moveDir('down');
    assert.deepEqual(engine.getPosition(), { x: 7, y: 5, dir: 'down' });
    assert.equal(engine.getNearby().action, 'partner');
    assert.ok(engine.interact());
    frame(1);
    assert.equal(engine.getFollower().dir, 'up');
    const fallback = followerStart(map, 4, 3, 'down');
    assert.ok(canMoveTo(map, fallback.x, fallback.y));
    assert.equal(Math.abs(fallback.x - 4) + Math.abs(fallback.y - 3), 1);
    engine.destroy();
  });
}

test('an image with dimensions still loading cannot poison the first frame cache', t => {
  const { canvas, frame } = fakeBrowser(t);
  const source = spriteImage(LANDMARKS.tree.src);
  source.complete = false;
  const engine = createOverworldEngine({ canvas, map: createGroveCampMap() });
  frame(1);
  assert.equal(canvas.getContext().calls.length, 0);
  source.complete = true;
  frame(20);
  const ground = canvas.getContext().calls[0][0];
  assert.ok(ground.getContext().calls.length > 0, 'trees were painted on the first cached layer');
  engine.destroy();
});

test('Professor, Dojo Master, Captain and Rival face each cardinal approach and look toward the player when talking', () => {
  const actors = ['professor', 'master', 'captain', 'rival'].map(type => ({ type, x: 7, y: 5 }));
  for (const actor of actors) {
    for (const [x, y, expected] of [[7, 4, 'up'], [7, 6, 'down'], [8, 5, 'right'], [6, 5, 'left']]) {
      assert.equal(npcFacing(actor, { x, y }), expected, actor.type);
      const farther = { x: x + (x - actor.x), y: y + (y - actor.y) };
      assert.equal(npcFacing(actor, farther, true), expected, actor.type);
    }
  }
});

test('overworld approach renders the matching NPC frames before and during talk', t => {
  const { canvas, frame } = fakeBrowser(t, true);
  const map = createGroveCampMap();
  const npc = map.props.find(prop => prop.id === 'tansy');
  map.interactables = [];
  map.props = [npc];
  map.interactables.push({ id: npc.id, action: 'professor', x: npc.x, y: npc.y });
  const canvasContext = canvas.getContext();
  for (const [dx, dy, dir, toward] of [[0, -1, 'up', 'down'], [0, 1, 'down', 'up'], [1, 0, 'right', 'left'], [-1, 0, 'left', 'right']]) {
    const initialPos = { x: npc.x + dx, y: npc.y + dy, dir: toward };
    const conversations = [];
    const engine = createOverworldEngine({ canvas, map, initialPos, onInteract: target => conversations.push(target.id) });
    const expectedY = MANA_SEED_DIRS[dir] * CELL;
    assert.equal(engine.getNearby().id, npc.id);
    const assertRendered = () => {
      canvasContext.calls.length = 0;
      frame(10);
      const allDraws = canvasContext.calls.flatMap(([image]) => image.getContext?.().calls || []);
      const professor = allDraws.find(call => call?.[0]?.src?.endsWith('/npc/tansy_coat.png'));
      assert.equal(professor?.[2], expectedY, dir);
    };
    assertRendered();
    assert.equal(engine.interact(), true);
    assert.deepEqual(conversations, [npc.id]);
    assertRendered();
    engine.destroy();
  }
});
