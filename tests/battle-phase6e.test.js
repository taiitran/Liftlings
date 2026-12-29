import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import manifest from '../src/data/liftlingsManifest.json' with { type: 'json' };
import { createLiftlingInstance } from '../src/data/creatures.js';
import { createBattle, createBattleUnit, resolveTurn } from '../src/battle/engine.js';
import {
  BIOME_PALETTES,
  STAGE_H,
  STAGE_W,
  hpZoneColor,
  pickBattleBiome,
  renderBattleStageFrame,
  resolveBattleSpriteSrc
} from '../src/battle/stage.js';
import {
  ROOT_MENU_ITEMS,
  classifyTurnEvents,
  createBattleUIController,
  createFaintTracker,
  createTurnSequencer,
  mapBattleKeyToInput,
  moveGridCursor
} from '../src/battle/controller.js';
import { renderBattleModal } from '../src/ui/battle.js';
import { renderDevDrawer } from '../src/ui/devMode.js';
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

test('Battle sprite resolver uses _back.png for player and _front.png for enemy across all 36 Liftlings', () => {
  const ids = Object.keys(manifest.species);
  assert.equal(ids.length, 36);
  for (const id of ids) {
    const entry = manifest.species[id];
    const playerSrc = resolveBattleSpriteSrc(id, 'player');
    const enemySrc = resolveBattleSpriteSrc(id, 'enemy');
    assert.equal(enemySrc, entry.front, `${id} enemy must use _front.png`);
    assert.equal(playerSrc, entry.back || entry.front, `${id} player must prefer _back.png`);
    assert.ok(playerSrc.endsWith(`/${id}_back.png`), `${id} expected baked _back.png`);
    assert.ok(enemySrc.endsWith(`/${id}_front.png`), `${id} expected _front.png`);
    const pFile = path.join(ROOT, 'public', playerSrc.replace(/^\.\//, ''));
    const eFile = path.join(ROOT, 'public', enemySrc.replace(/^\.\//, ''));
    assert.ok(fs.existsSync(pFile), `missing ${playerSrc}`);
    assert.ok(fs.existsSync(eFile), `missing ${enemySrc}`);
  }
});

test('Zero ctx.getImageData() calls anywhere in Phase 6E battle rendering & UI', () => {
  const files = [
    'src/battle/stage.js',
    'src/battle/controller.js',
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

test('Battle stage renderer draws crisp 16:9 biomes using only drawImage/fillRect/ellipse', () => {
  assert.equal(STAGE_W, 480);
  assert.equal(STAGE_H, 270);
  assert.equal(pickBattleBiome({ mode: 'arena' }), 'shrine');
  assert.equal(pickBattleBiome({ mode: 'dojo' }), 'dojo');
  assert.equal(pickBattleBiome({ mode: 'wild' }, 'gale-coast'), 'coast');
  assert.equal(pickBattleBiome({ mode: 'wild' }, 'verdant'), 'grove');
  assert.ok(BIOME_PALETTES.grove && BIOME_PALETTES.dojo && BIOME_PALETTES.coast && BIOME_PALETTES.shrine);

  const calls = [];
  const ctx = {
    imageSmoothingEnabled: true,
    fillStyle: '',
    globalAlpha: 1,
    fillRect: (...a) => calls.push(['fillRect', ...a]),
    drawImage: (...a) => calls.push(['drawImage', ...a]),
    beginPath: () => {},
    ellipse: (...a) => calls.push(['ellipse', ...a]),
    rect: () => {},
    clip: () => {},
    fill: () => {},
    save: () => {},
    restore: () => {},
    translate: () => {},
    scale: () => {}
  };

  renderBattleStageFrame(ctx, {
    biome: 'grove',
    playerUnit: { speciesId: 'mossby', fainted: false },
    enemyUnit: { speciesId: 'cinder', fainted: false },
    timeSec: 1.25,
    reduced: false,
    anim: { introSlide: 0.4, effect: { targetSide: 'enemy', element: 'Leaf', progress: 0.35, seed: 0 } }
  });
  assert.equal(ctx.imageSmoothingEnabled, false);
  assert.ok(calls.some(c => c[0] === 'fillRect'), 'draws layered backdrop & particles');
  assert.ok(calls.some(c => c[0] === 'ellipse'), 'draws grounded battle platforms & shadows');
});

test('Battle UI state machine transitions cleanly: intro -> command -> moves -> animating -> outcome', () => {
  const ui = createBattleUIController({
    initialPhase: 'intro',
    initialMessages: ['Arena Keeper sent out Cinder!', 'Go! Mossby!'],
    reducedMotion: false
  });
  assert.equal(ui.getSnapshot().phase, 'intro');
  assert.equal(ui.isTyping(), true);

  // First A/Space completes current line immediately
  const step1 = ui.finishTypingOrAdvance();
  assert.equal(step1.finishedTyping, true);
  assert.equal(ui.getSnapshot().visibleMsg, 'Arena Keeper sent out Cinder!');

  // Second A/Space advances to next intro line
  const step2 = ui.finishTypingOrAdvance();
  assert.equal(step2.advanced, true);
  assert.equal(step2.completed, false);
  ui.finishTypingOrAdvance(); // finish typing line 2
  const step3 = ui.finishTypingOrAdvance(); // complete intro -> command
  assert.equal(step3.completed, true);
  assert.equal(ui.getSnapshot().phase, 'command');

  // Navigate 2x2 root menu: [Fight, Pack, Party, Retreat]
  assert.equal(ui.getSnapshot().cursor, 0);
  assert.equal(ui.navigate('right'), 1); // Pack
  assert.equal(ui.navigate('down'), 3); // Retreat
  assert.equal(ui.navigate('left'), 2); // Party
  assert.equal(ui.navigate('up'), 0); // Fight

  // Enter Fight moves sub-menu and back with B/Esc preserves root cursor
  ui.setPhase('moves');
  assert.equal(ui.getSnapshot().phase, 'moves');
  assert.equal(ui.navigate('down', 4, 2), 2);
  assert.equal(ui.back().action, 'root');
  assert.equal(ui.getSnapshot().phase, 'command');
  assert.equal(ui.getSnapshot().cursor, 0);

  // Queue turn messages -> animating -> outcome
  ui.queueMessages(['Mossby used Vine Whip!', 'Cinder fainted!'], 'outcome');
  assert.equal(ui.getSnapshot().phase, 'animating');
  ui.finishTypingOrAdvance();
  ui.finishTypingOrAdvance();
  ui.finishTypingOrAdvance();
  const done = ui.finishTypingOrAdvance();
  assert.equal(done.completed, true);
  assert.equal(ui.getSnapshot().phase, 'outcome');
});

test('Keyboard & virtual D-Pad / A / B / Menu mapping parity', () => {
  assert.equal(mapBattleKeyToInput('ArrowUp'), 'up');
  assert.equal(mapBattleKeyToInput('w'), 'up');
  assert.equal(mapBattleKeyToInput('ArrowDown'), 'down');
  assert.equal(mapBattleKeyToInput('S'), 'down');
  assert.equal(mapBattleKeyToInput('ArrowLeft'), 'left');
  assert.equal(mapBattleKeyToInput('a'), 'left');
  assert.equal(mapBattleKeyToInput('ArrowRight'), 'right');
  assert.equal(mapBattleKeyToInput('D'), 'right');
  assert.equal(mapBattleKeyToInput(' '), 'confirm');
  assert.equal(mapBattleKeyToInput('Enter'), 'confirm');
  assert.equal(mapBattleKeyToInput('z'), 'confirm');
  assert.equal(mapBattleKeyToInput('Escape'), 'cancel');
  assert.equal(mapBattleKeyToInput('b'), 'cancel');
  assert.equal(mapBattleKeyToInput('x'), 'cancel');
  assert.equal(mapBattleKeyToInput('m'), 'menu');

  assert.deepEqual(ROOT_MENU_ITEMS.map(i => i.id), ['fight', 'pack', 'party', 'retreat']);
  assert.equal(moveGridCursor(0, 'left', 4, 2), 1);
  assert.equal(moveGridCursor(1, 'right', 4, 2), 0);
  assert.equal(moveGridCursor(0, 'up', 4, 2), 2);
  assert.equal(moveGridCursor(3, 'down', 4, 2), 1);
  assert.equal(hpZoneColor(0.8), 'high');
  assert.equal(hpZoneColor(0.45), 'mid');
  assert.equal(hpZoneColor(0.18), 'low');
});

test('Battle turn engine executes move -> HP drain -> victory / retreat & classifies animations', () => {
  const player = createBattleUnit(createLiftlingInstance({ uid: 'p1', speciesId: 'oceara', level: 12 }), 12, 'player');
  const enemy = createBattleUnit(createLiftlingInstance({ uid: 'e1', speciesId: 'cinder', level: 2 }), 2, 'enemy');
  const state = createBattle({
    mode: 'arena',
    title: 'Battle Arena',
    subtitle: 'Rest-Day Trial',
    playerTeam: [player],
    enemyTeam: [enemy],
    rng: () => 0.4
  });

  const beforeHp = state.enemyTeam[0].hp;
  const turn = resolveTurn(state, { type: 'move', moveId: player.moves[0] });
  assert.equal(turn.ok, true);
  assert.ok(state.enemyTeam[0].hp < beforeHp, 'enemy HP must drop after player attack');
  const anim = classifyTurnEvents(turn.logs, player.name, enemy.name, 'Water');
  assert.equal(anim.playerAttacked, true);
  assert.equal(anim.enemyHit, true);

  // Retreat path stays penalty-free
  const state2 = createBattle({
    mode: 'arena',
    playerTeam: [createBattleUnit(createLiftlingInstance({ uid: 'p2', speciesId: 'mossby', level: 3 }), 3, 'player')],
    enemyTeam: [createBattleUnit(createLiftlingInstance({ uid: 'e2', speciesId: 'dewkit', level: 3 }), 3, 'enemy')]
  });
  const ret = resolveTurn(state2, { type: 'retreat' });
  assert.equal(ret.ok, true);
  assert.equal(state2.status, 'retreated');
});

test('renderBattleModal and Dev Mode drawer expose Phase 6E PokéRogue HUD & Battle QA controls', () => {
  const p = createBattleUnit(createLiftlingInstance({ uid: 'p1', speciesId: 'mossby', level: 3 }), 3, 'player');
  const e = createBattleUnit(createLiftlingInstance({ uid: 'e1', speciesId: 'cinder', level: 3 }), 3, 'enemy');
  const state = createBattle({
    mode: 'arena',
    title: 'Battle Arena',
    subtitle: 'Rest-Day Trial',
    playerTeam: [p],
    enemyTeam: [e],
    context: { isArena: true }
  });

  const rootHtml = renderBattleModal(state, { hearts: 5, stickers: ['first-dojo'], inventory: { cloverDew: 2, warmTea: 1, groveTreat: 1 } });
  assert.match(rootHtml, /prb-cmdbar/);
  assert.match(rootHtml, /No XP · Trial/);
  assert.match(rootHtml, /mossby_back\.png/);
  assert.match(rootHtml, /cinder_front\.png/);
  assert.match(rootHtml, /Fight/);
  assert.match(rootHtml, /Pack/);
  assert.match(rootHtml, /Party/);
  assert.match(rootHtml, /Retreat/);

  const moveHtml = renderBattleModal(state, {}, { subMenu: 'fight' });
  assert.match(moveHtml, /prb-moves-bar/);
  assert.match(moveHtml, /Back \(B\)/);

  const s = createStore(makeMemoryStorage());
  s.updateIdentity({ name: 'QA' }, { name: 'Koa' }, { finishIntro: true, petIdx: 0 });
  const devHtml = renderDevDrawer(s.getDb(), { enabled: true, open: true });
  assert.match(devHtml, /Launch Trial Battle/);
  assert.match(devHtml, /Toggle Mobile Pad/);
  assert.match(devHtml, /Instant Win Battle/);
});

test('Sequential turns: commands locked, ONLY Step 1 target drains first, KO skips counterattack, command returns after Step 2', () => {
  // Case A: Both Liftlings survive -> strictly sequential Step 1 then Step 2
  const pA = createBattleUnit(createLiftlingInstance({ uid: 'pA', speciesId: 'breezow', level: 5 }), 5, 'player');
  const eA = createBattleUnit(createLiftlingInstance({ uid: 'eA', speciesId: 'plumbit', level: 5 }), 5, 'enemy');
  pA.stats.spe = 99; // Guarantee player moves first
  eA.stats.spe = 5;
  const stA = createBattle({ mode: 'arena', playerTeam: [pA], enemyTeam: [eA], rng: () => 0.4 });
  const prePlayerHp = stA.playerTeam[0].hp;
  const preEnemyHp = stA.enemyTeam[0].hp;

  const resA = resolveTurn(stA, { type: 'move', moveId: pA.moves[0] }, { type: 'move', moveId: eA.moves[0] });
  assert.equal(resA.ok, true);
  const moveEvents = resA.events.filter(ev => ev.type === 'move');
  assert.equal(moveEvents.length, 2, 'both survivors should emit separate move events');
  assert.equal(moveEvents[0].actorSide, 'player');
  assert.equal(moveEvents[1].actorSide, 'enemy');

  const ui = createBattleUIController({ initialPhase: 'command', reducedMotion: false });
  const seq = createTurnSequencer(resA.events, resA.preSnapshot, { reducedMotion: false });
  ui.setPhase('animating');
  assert.equal(ui.getSnapshot().phase, 'animating', 'commands locked while resolving turn');

  // Step 1 announce: NEITHER HP bar has changed yet!
  const s1Announce = seq.current();
  assert.equal(s1Announce.kind, 'announce');
  assert.equal(s1Announce.event.actorSide, 'player');
  assert.equal(s1Announce.playerHpGoal, prePlayerHp);
  assert.equal(s1Announce.enemyHpGoal, preEnemyHp);

  // Step 1 animate: ONLY enemy HP drops; player HP stays untouched!
  const s1Anim = seq.advance().step;
  assert.equal(s1Anim.kind, 'animate');
  assert.ok(s1Anim.enemyHpGoal < preEnemyHp, 'Step 1 must drain enemy HP');
  assert.equal(s1Anim.playerHpGoal, prePlayerHp, 'Step 1 MUST NOT drop player HP yet');

  // Advance past Step 1 result -> Step 2 enemy announce still has player HP untouched
  while (seq.current() && !(seq.current().kind === 'announce' && seq.current().event.actorSide === 'enemy')) {
    assert.equal(seq.current().playerHpGoal, prePlayerHp, 'player HP stays untouched until Step 2');
    seq.advance();
  }
  assert.equal(seq.current().event.actorSide, 'enemy');
  assert.equal(seq.current().playerHpGoal, prePlayerHp);

  // Step 2 animate: NOW player HP drops!
  const s2Anim = seq.advance().step;
  assert.equal(s2Anim.kind, 'animate');
  assert.ok(s2Anim.playerHpGoal < prePlayerHp, 'Step 2 drains player HP');

  // Only after ALL steps complete does phase return to 'command'
  while (!seq.isDone()) {
    assert.equal(ui.getSnapshot().phase, 'animating', 'must stay locked until entire sequence finishes');
    seq.advance();
  }
  ui.setPhase('command');
  assert.equal(ui.getSnapshot().phase, 'command');

  // Case B: Step 1 KOs the enemy (0 HP) -> Step 2 counterattack MUST be skipped completely!
  const pB = createBattleUnit(createLiftlingInstance({ uid: 'pB', speciesId: 'oceara', level: 15 }), 15, 'player');
  const eB = createBattleUnit(createLiftlingInstance({ uid: 'eB', speciesId: 'cinder', level: 1 }), 1, 'enemy');
  pB.stats.spe = 99;
  eB.stats.spe = 5;
  const stB = createBattle({ mode: 'arena', playerTeam: [pB], enemyTeam: [eB], rng: () => 0.4 });
  const prePlayerB = stB.playerTeam[0].hp;

  const resB = resolveTurn(stB, { type: 'move', moveId: pB.moves[0] }, { type: 'move', moveId: eB.moves[0] });
  const movesB = resB.events.filter(ev => ev.type === 'move');
  assert.equal(movesB.length, 1, 'fainted defender MUST NOT counterattack');
  assert.equal(movesB[0].enemyFainted, true);
  assert.equal(movesB[0].enemyHpAfter, 0);
  assert.equal(stB.playerTeam[0].hp, prePlayerB, 'player must take zero counterattack damage after KO');
  assert.equal(stB.status, 'won');

  const seqB = createTurnSequencer(resB.events, resB.preSnapshot, { reducedMotion: true });
  let sawFaint = false;
  while (!seqB.isDone()) {
    const cur = seqB.current();
    assert.notEqual(cur.event?.actorSide, 'enemy', 'no enemy turn step may exist after KO');
    if (cur.kind === 'faint') sawFaint = true;
    seqB.advance();
  }
  assert.equal(sawFaint, true, 'must include dedicated faint animation step');
});

test('Faint lifecycle is strictly single-fire for both player and enemy KOs and stays hidden afterward', () => {
  // Normal motion: delay -> ease-in sink & fade -> permanently fainted
  const ft = createFaintTracker({ reducedMotion: false, delayMs: 135, durationMs: 420, sinkPx: 64 });
  ft.resetUnit('enemy', 'e-1');
  ft.resetUnit('player', 'p-1');
  assert.equal(ft.getState('enemy'), 'alive');
  assert.equal(ft.getState('player'), 'alive');

  // Trigger enemy KO
  assert.equal(ft.trigger('enemy'), true);
  assert.equal(ft.getState('enemy'), 'fainting');
  assert.equal(ft.getTriggerCount('enemy'), 1);

  // Duplicate triggers during 'fainting' MUST be ignored
  assert.equal(ft.trigger('enemy'), false);
  assert.equal(ft.getTriggerCount('enemy'), 1);

  // During initial delay beat (100ms < 135ms), stays steadily visible without flicker
  ft.tick('enemy', 100);
  const beat = ft.getRenderState('enemy');
  assert.equal(beat.state, 'fainting');
  assert.equal(beat.visible, true);
  assert.equal(beat.alpha, 1);
  assert.equal(beat.faintY, 0);

  // Mid-sink (after remaining 35ms delay + 210ms = 50% progress)
  ft.tick('enemy', 245);
  const mid = ft.getRenderState('enemy');
  assert.equal(mid.state, 'fainting');
  assert.ok(mid.faintY > 0 && mid.faintY < 64, 'sinks smoothly downward with ease-in');
  assert.ok(mid.alpha > 0 && mid.alpha < 1, 'fades smoothly');
  assert.ok(mid.shadowScale > 0 && mid.shadowScale < 1, 'shadow shrinks in sync');

  // Complete faint -> permanently 'fainted' (hidden sprite AND shadow)
  ft.tick('enemy', 300);
  const done = ft.getRenderState('enemy');
  assert.equal(done.state, 'fainted');
  assert.equal(done.visible, false);
  assert.equal(done.alpha, 0);
  assert.equal(done.shadowScale, 0);

  // Duplicate triggers & resetUnit with the SAME unitUid NEVER revive or replay!
  assert.equal(ft.trigger('enemy'), false);
  assert.equal(ft.getTriggerCount('enemy'), 1);
  ft.resetUnit('enemy', 'e-1');
  assert.equal(ft.getState('enemy'), 'fainted');
  assert.equal(ft.getRenderState('enemy').visible, false);

  // Player KO obeys identical single-fire contract
  assert.equal(ft.trigger('player'), true);
  assert.equal(ft.trigger('player'), false);
  ft.tick('player', 1000);
  assert.equal(ft.getState('player'), 'fainted');
  assert.equal(ft.getTriggerCount('player'), 1);
  assert.equal(ft.getRenderState('player').alpha, 0);

  // Switching in a DIFFERENT unit resets ONLY that slot
  ft.resetUnit('player', 'p-2');
  assert.equal(ft.getState('player'), 'alive');
  assert.equal(ft.getRenderState('player').visible, true);
  assert.equal(ft.getState('enemy'), 'fainted', 'enemy stays fainted');

  // Reduced motion: single smooth alpha fade with faintY === 0, still single-fire
  const ftRm = createFaintTracker({ reducedMotion: true, delayMs: 135, durationMs: 420 });
  ftRm.resetUnit('enemy', 'e-rm');
  assert.equal(ftRm.trigger('enemy'), true);
  ftRm.tick('enemy', 200);
  const rmMid = ftRm.getRenderState('enemy');
  assert.equal(rmMid.faintY, 0);
  assert.ok(rmMid.alpha > 0 && rmMid.alpha < 1);
  ftRm.tick('enemy', 300);
  assert.equal(ftRm.getState('enemy'), 'fainted');
  assert.equal(ftRm.trigger('enemy'), false);

  // Verify stage skips drawing BOTH sprite AND shadow when faintState === 'fainted'
  const ellipseCalls = [];
  const drawImageCalls = [];
  const ctx = {
    imageSmoothingEnabled: true,
    fillStyle: '',
    globalAlpha: 1,
    fillRect: () => {},
    drawImage: (...a) => drawImageCalls.push(a),
    beginPath: () => {},
    ellipse: (...a) => ellipseCalls.push(a),
    rect: () => {},
    clip: () => {},
    fill: () => {},
    save: () => {},
    restore: () => {},
    translate: () => {},
    scale: () => {}
  };
  renderBattleStageFrame(ctx, {
    biome: 'shrine',
    playerUnit: { speciesId: 'cinder', fainted: true },
    enemyUnit: { speciesId: 'mossby', fainted: true },
    anim: {
      player: { faintState: 'fainted', alpha: 0, shadowScale: 0 },
      enemy: { faintState: 'fainted', alpha: 0, shadowScale: 0 }
    }
  });
  // Only the 2 terrain platforms draw ellipses (4 ellipses each = 8 total); 0 unit shadows drawn!
  assert.equal(ellipseCalls.length, 8, 'no shadows drawn for fainted units');
  assert.equal(drawImageCalls.length, 0, 'no sprites drawn for fainted units');
});

test('Forced post-faint switch emits sendout event and resets faintState to alive with visible sprite', () => {
  const p1 = createBattleUnit(createLiftlingInstance({ uid: 'p1', speciesId: 'cinder', level: 2 }), 2, 'player');
  const p2 = createBattleUnit(createLiftlingInstance({ uid: 'p2', speciesId: 'dewkit', level: 2 }), 2, 'player');
  const e1 = createBattleUnit(createLiftlingInstance({ uid: 'e1', speciesId: 'thornip', level: 2 }), 2, 'enemy');
  const st = createBattle({ mode: 'wild', playerTeam: [p1, p2], enemyTeam: [e1] });
  p1.hp = 0; p1.fainted = true;
  st.playerTeam[0].hp = 0; st.playerTeam[0].fainted = true;
  st.needsForcedSwitch = true;

  const ft = createFaintTracker({ reducedMotion: false });
  ft.resetUnit('player', 'p1');
  ft.trigger('player');
  ft.tick('player', 1000);
  assert.equal(ft.getState('player'), 'fainted');
  assert.equal(ft.getRenderState('player').visible, false);

  const res = resolveTurn(st, { type: 'switch', index: 1 });
  assert.equal(res.ok, true);
  assert.equal(res.events.length, 1);
  assert.equal(res.events[0].type, 'switch');
  assert.equal(res.events[0].switchKind, 'forced');
  assert.equal(res.events[0].incomingUid, 'p2');

  const seq = createTurnSequencer(res.events, res.preSnapshot, { reducedMotion: false });
  assert.equal(seq.current().kind, 'switch-sendout');
  assert.equal(seq.current().side, 'player');

  // Force reset brings Dewkit cleanly back to 'alive', faintProgress=0, alpha=1
  ft.resetUnit('player', res.events[0].incomingUid, { force: true });
  const rState = ft.getRenderState('player');
  assert.equal(rState.state, 'alive');
  assert.equal(rState.progress, 0);
  assert.equal(rState.visible, true);
  assert.equal(rState.alpha, 1);
});

test('Befriend Treat runs toss -> suspense -> success/fail; voluntary switch runs recall -> sendout; retreat animates', () => {
  // Success befriend (rng returns 0.1 < catch chance)
  const stOk = createBattle({
    mode: 'wild',
    playerTeam: [createBattleUnit(createLiftlingInstance({ uid: 'p1', speciesId: 'ripplet', level: 2 }), 2, 'player')],
    enemyTeam: [createBattleUnit(createLiftlingInstance({ uid: 'e1', speciesId: 'dewkit', level: 1 }), 1, 'enemy')],
    rng: () => 0.1
  });
  const okRes = resolveTurn(stOk, { type: 'item', itemId: 'groveTreat' });
  assert.equal(okRes.ok, true);
  assert.equal(okRes.befriended, true);
  assert.equal(okRes.events[0].type, 'befriend');
  const okSeq = createTurnSequencer(okRes.events, okRes.preSnapshot, { reducedMotion: false });
  const okKinds = [];
  while (!okSeq.isDone()) { okKinds.push(okSeq.current().kind); okSeq.advance(); }
  assert.equal(okKinds[0], 'befriend-toss');
  assert.ok(okKinds.filter(k => k === 'befriend-suspense').length >= 2);
  assert.equal(okKinds[okKinds.length - 1], 'befriend-success');

  // Fail befriend (rng returns 0.99 > catch chance) -> enemy takes sequential turn
  const stFail = createBattle({
    mode: 'wild',
    playerTeam: [createBattleUnit(createLiftlingInstance({ uid: 'p1', speciesId: 'ripplet', level: 2 }), 2, 'player')],
    enemyTeam: [createBattleUnit(createLiftlingInstance({ uid: 'e1', speciesId: 'dewkit', level: 1 }), 1, 'enemy')],
    rng: () => 0.99
  });
  const failRes = resolveTurn(stFail, { type: 'item', itemId: 'groveTreat' });
  assert.equal(failRes.ok, true);
  assert.equal(failRes.events[0].type, 'befriend');
  assert.equal(failRes.events[0].success, false);
  const failSeq = createTurnSequencer(failRes.events, failRes.preSnapshot, { reducedMotion: false });
  const failKinds = [];
  while (!failSeq.isDone()) { failKinds.push(failSeq.current().kind); failSeq.advance(); }
  assert.equal(failKinds[0], 'befriend-toss');
  assert.ok(failKinds.includes('befriend-fail'));
  assert.ok(failKinds.includes('announce'), 'enemy turn follows failed Treat');

  // Voluntary switch runs recall -> sendout -> enemy move
  const p1 = createBattleUnit(createLiftlingInstance({ uid: 'p1', speciesId: 'mossby', level: 5 }), 5, 'player');
  const p2 = createBattleUnit(createLiftlingInstance({ uid: 'p2', speciesId: 'cinder', level: 5 }), 5, 'player');
  const e1 = createBattleUnit(createLiftlingInstance({ uid: 'e1', speciesId: 'thornip', level: 3 }), 3, 'enemy');
  const stSw = createBattle({ mode: 'wild', playerTeam: [p1, p2], enemyTeam: [e1], rng: () => 0.5 });
  const swRes = resolveTurn(stSw, { type: 'switch', index: 1 });
  const swSeq = createTurnSequencer(swRes.events, swRes.preSnapshot, { reducedMotion: false });
  const swKinds = [];
  while (!swSeq.isDone()) { swKinds.push(swSeq.current().kind); swSeq.advance(); }
  assert.equal(swKinds[0], 'switch-recall');
  assert.equal(swKinds[1], 'switch-sendout');
  assert.ok(swKinds.includes('announce'), 'enemy acts after voluntary switch');

  // Retreat runs retreat animation step
  const retRes = resolveTurn(stSw, { type: 'retreat' });
  assert.equal(retRes.ok, true);
  const retSeq = createTurnSequencer(retRes.events, retRes.preSnapshot, { reducedMotion: false });
  assert.equal(retSeq.current().kind, 'retreat');
  assert.equal(retSeq.current().message, 'Got away safely!');
});

test('Full-HP Dew and no-status Tea guards block usage without wasting item or turn', () => {
  const p = createBattleUnit(createLiftlingInstance({ uid: 'p1', speciesId: 'mossby', level: 3 }), 3, 'player');
  const e = createBattleUnit(createLiftlingInstance({ uid: 'e1', speciesId: 'thornip', level: 3 }), 3, 'enemy');
  const st = createBattle({ mode: 'wild', playerTeam: [p], enemyTeam: [e] });
  assert.equal(st.playerTeam[0].hp, st.playerTeam[0].maxHp);
  assert.equal(st.playerTeam[0].status, null);

  // Full HP Clover Dew -> blocked, no turn spent, enemy did NOT attack!
  const dewRes = resolveTurn(st, { type: 'item', itemId: 'cloverDew' });
  assert.equal(dewRes.ok, false);
  assert.equal(dewRes.guard, 'full-hp');
  assert.equal(dewRes.logs[0], `${p.name} is already at full HP! You can't use that right now.`);
  assert.equal(st.turn, 1);
  assert.equal(st.healItemsUsed, 0);
  assert.equal(st.playerTeam[0].hp, st.playerTeam[0].maxHp);

  // No status Warm Tea -> blocked, no turn spent, enemy did NOT attack!
  const teaRes = resolveTurn(st, { type: 'item', itemId: 'warmTea' });
  assert.equal(teaRes.ok, false);
  assert.equal(teaRes.guard, 'no-status');
  assert.equal(teaRes.logs[0], `${p.name} has no status conditions! You can't use that right now.`);
  assert.equal(st.turn, 1);
  assert.equal(st.healItemsUsed, 0);
});
