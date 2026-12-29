import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MOVES, createLiftlingInstance } from '../src/data/creatures.js';
import { createBattle, createBattleUnit, getActiveUnit, resolveTurn } from '../src/battle/engine.js';
import { createFaintTracker, createTurnSequencer } from '../src/battle/controller.js';
import { pickBattleBiome } from '../src/battle/stage.js';
import { renderBattleModal } from '../src/ui/battle.js';
import { renderColosseumLobby, renderGauntletIntermission } from '../src/ui/colosseum.js';
import { renderDevDrawer } from '../src/ui/devMode.js';
import {
  GAUNTLET_REWARDS,
  GAUNTLET_TOTAL_ROUNDS,
  applyGauntletReward,
  buildGauntletRoundConfig,
  buildVersusBattleConfig,
  createFallbackVersusChallengers,
  createGauntletRun,
  fetchPlazaChallengers,
  mapPlazaProfileToChallenger,
  syncRunSquadFromBattle
} from '../src/data/colosseum.js';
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

test('Zero ctx.getImageData() calls anywhere in Phase 6F Colosseum modules', () => {
  const files = [
    'src/data/colosseum.js',
    'src/ui/colosseum.js',
    'src/battle/engine.js',
    'src/battle/stage.js',
    'src/ui/battle.js',
    'src/ui/devMode.js'
  ];
  for (const rel of files) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    const codeOnly = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    assert.equal(/\.getImageData\s*\(/.test(codeOnly), false, `forbidden getImageData() in ${rel}`);
  }
});

test('Multi-Liftling enemy KO triggers single-fire faint, emits enemy-sendout, and resets faintState to alive', () => {
  const playerLead = createBattleUnit(createLiftlingInstance({ uid: 'p1', speciesId: 'mossbell', level: 8 }), 8, 'player');
  const foe1 = createBattleUnit(createLiftlingInstance({ uid: 'e1', speciesId: 'dewkit', level: 1 }), 1, 'enemy');
  foe1.hp = 1; // Guaranteed OHKO
  const foe2 = createBattleUnit(createLiftlingInstance({ uid: 'e2', speciesId: 'baskit', level: 3 }), 3, 'enemy');

  const st = createBattle({
    mode: 'colosseum',
    title: 'Gauntlet 1/5',
    playerTeam: [playerLead],
    enemyTeam: [foe1, foe2],
    enemyTrainer: { name: 'Scout Wren', role: 'Trail Scout', portrait: 'master' },
    allowBefriend: false,
    context: { colosseumKind: 'gauntlet', round: 1, totalRounds: 5, biome: 'grove' },
    rng: () => 0.1
  });

  const tracker = createFaintTracker({ reducedMotion: false, delayMs: 50, durationMs: 200 });
  tracker.resetUnit('enemy', foe1.uid);
  tracker.resetUnit('player', playerLead.uid);

  const attackMove = playerLead.moves.find(id => (MOVES[id]?.power || 0) > 0) || 'vine-whip';
  const res = resolveTurn(st, { type: 'move', moveId: attackMove });
  assert.equal(res.ok, true);
  assert.equal(st.status, 'active', 'battle stays active while enemy has healthy reserve');
  assert.equal(st.enemyActiveIdx, 1, 'enemy advances to second Liftling');
  assert.equal(st.enemyTeam[0].fainted, true);
  assert.equal(getActiveUnit(st, 'enemy').uid, 'e2');

  const sendOutEvent = res.events.find(e => e.type === 'enemy-sendout');
  assert.ok(sendOutEvent, 'emits enemy-sendout event');
  assert.equal(sendOutEvent.announceLog, `Scout Wren sent out ${foe2.name}!`);
  assert.equal(sendOutEvent.enemyFainted, false);
  assert.equal(sendOutEvent.enemyHpAfter, foe2.hp);

  // Confirm sequencer produces faint step followed by switch-sendout step for enemy
  const seq = createTurnSequencer(res.events, res.preSnapshot);
  const steps = [];
  let cur = seq.current();
  while (cur) {
    steps.push(cur);
    const next = seq.advance();
    cur = next.step;
  }
  const faintIdx = steps.findIndex(s => s.kind === 'faint' && s.faintSide === 'enemy');
  const sendIdx = steps.findIndex(s => s.kind === 'switch-sendout' && s.side === 'enemy');
  assert.ok(faintIdx >= 0 && sendIdx > faintIdx, 'faint step strictly precedes enemy send-out');

  // Simulate single-fire faint lifecycle for foe1
  assert.equal(tracker.trigger('enemy'), true);
  assert.equal(tracker.trigger('enemy'), false, 'second trigger ignored (single-fire)');
  tracker.tick('enemy', 300);
  assert.equal(tracker.getState('enemy'), 'fainted');
  assert.equal(tracker.getRenderState('enemy').alpha, 0);

  // Reset on enemy send-out -> foe2 must render alive at full opacity
  tracker.resetUnit('enemy', foe2.uid, { force: true });
  const rState = tracker.getRenderState('enemy');
  assert.equal(rState.state, 'alive');
  assert.equal(rState.progress, 0);
  assert.equal(rState.alpha, 1);
  assert.equal(rState.visible, true);

  // Both Enemy AND Player nameplates render crisp party-slot pips
  const html = renderBattleModal(st, { hearts: 0, stickers: [], inventory: { cloverDew: 2, warmTea: 1, groveTreat: 3 } });
  assert.ok(html.includes('prb-dots is-enemy'), 'enemy nameplate renders party pips');
  assert.ok(html.includes('prb-dots is-player'), 'player nameplate renders party pips');
  assert.ok(html.includes('Gauntlet 1/5'), 'top HUD displays Gauntlet round counter');
});

test('Grove Treat is guarded on Trainer & Colosseum battles without consuming item or ending turn', () => {
  const playerLead = createBattleUnit(createLiftlingInstance({ uid: 'p1', speciesId: 'mossby', level: 4 }), 4, 'player');
  const foe = createBattleUnit(createLiftlingInstance({ uid: 'e1', speciesId: 'dewkit', level: 4 }), 4, 'enemy');

  const colBattle = createBattle({
    mode: 'colosseum',
    playerTeam: [playerLead],
    enemyTeam: [foe],
    enemyTrainer: { name: 'Rival Koa', portrait: 'rival' },
    allowBefriend: false,
    context: { colosseumKind: 'versus', challengerName: 'Rival Koa' }
  });

  const beforeTurn = colBattle.turn;
  const beforePlayerHp = playerLead.hp;
  const res = resolveTurn(colBattle, { type: 'item', itemId: 'groveTreat' });

  assert.equal(res.ok, false);
  assert.equal(res.guard, 'wild-only');
  assert.equal(res.logs[0], "You can't befriend another Trainer's Liftling!");
  assert.equal(colBattle.turn, beforeTurn, 'turn must not advance');
  assert.equal(playerLead.hp, beforePlayerHp, 'enemy must not get a free attack');
  assert.equal(colBattle.lastItemUsed, null, 'item must not be marked used');
});

test('Gauntlet progression 1/5 -> 5/5, between-round rewards, and Colosseum persistence/migration', () => {
  const storage = makeMemoryStorage();
  const store = createStore(storage);
  store.adoptStarter(0);
  const db = store.getDb();
  const team = [createBattleUnit(createLiftlingInstance({ uid: 'starter-0', speciesId: 'mossby', level: 5 }), 5, 'player')];

  const run = createGauntletRun({ playerTeam: team, playerLevel: 5, db });
  assert.equal(run.round, 1);
  assert.equal(run.totalRounds, GAUNTLET_TOTAL_ROUNDS);

  // Round 1 config & biome
  const r1 = buildGauntletRoundConfig(run, db);
  assert.equal(r1.context.round, 1);
  assert.equal(pickBattleBiome(r1), 'grove');
  assert.equal(r1.allowBefriend, false);

  // Simulate damage taken in Round 1
  const b1 = createBattle(r1);
  b1.playerTeam[0].hp = Math.floor(b1.playerTeam[0].maxHp * 0.3);
  syncRunSquadFromBattle(run, b1);
  const lowHp = run.squad[0].hp;

  // Pick Squad Rest reward -> heals +40% Max HP
  const rwRest = applyGauntletReward(run, 'squad-rest');
  assert.equal(rwRest.ok, true);
  assert.ok(run.squad[0].hp > lowHp, 'Squad Rest restores HP');

  // Pick Attack Boost reward -> +15% ATK/SPA
  const baseAtk = run.squad[0].stats.atk;
  const rwAtk = applyGauntletReward(run, 'attack-boost');
  assert.equal(rwAtk.ok, true);
  assert.equal(run.attackBoostPct, 15);
  assert.ok(run.squad[0].stats.atk > baseAtk, 'Attack Boost increases ATK');

  // Pick Bonus Item reward -> grants Dew & Tea
  const rwItem = applyGauntletReward(run, 'bonus-item');
  assert.equal(rwItem.ok, true);
  assert.equal(rwItem.grantItems.length, 2);
  assert.equal(GAUNTLET_REWARDS.length, 3);

  // Progress through rounds 1..4 and clear Boss 5/5
  store.recordColosseumProgress({ kind: 'gauntlet', round: 1, cleared: false });
  store.recordColosseumProgress({ kind: 'gauntlet', round: 3, cleared: false });
  assert.equal(store.getDb().colosseum.bestStreak, 3);
  const heartsBeforeClear = store.getDb().hearts;

  const bossRun = { ...run, round: 5 };
  const r5 = buildGauntletRoundConfig(bossRun, db);
  assert.equal(r5.context.isBoss, true);
  assert.equal(r5.context.round, 5);
  assert.equal(r5.enemyTeam.length, 3);
  assert.ok(r5.enemyTrainer.name.includes(db.rival.name), 'first Boss is customized Rival');

  const clearRw = store.recordColosseumProgress({ kind: 'gauntlet', round: 5, cleared: true });
  assert.equal(clearRw.trophy, true);
  assert.equal(clearRw.sticker, 'colosseum-champ');
  assert.equal(clearRw.tier, 'bronze');
  assert.equal(store.getDb().colosseum.bestStreak, 5);
  assert.equal(store.getDb().colosseum.colosseumWins, 1);
  assert.equal(store.getDb().colosseum.trophyEarned, true);
  assert.equal(store.getDb().hearts, heartsBeforeClear + 3);
  assert.ok(store.getDb().badges.colosseum['gauntlet-trophy']);

  // Intermission HTML renders all 3 reward cards
  const interHtml = renderGauntletIntermission({ ...run, round: 2 });
  assert.ok(interHtml.includes('Squad Rest'));
  assert.ok(interHtml.includes('Attack Boost'));
  assert.ok(interHtml.includes('Bonus Pack Item'));

  // Legacy v11 save migrates cleanly to current SAVE_SCHEMA_VERSION with default Colosseum state
  const legacy = migrateSave({ schemaVersion: 11, pet: 0, logs: {}, hearts: 2 });
  assert.equal(legacy.schemaVersion, SAVE_SCHEMA_VERSION);
  assert.deepEqual(legacy.colosseum, {
    bestStreak: 0,
    colosseumWins: 0,
    gauntletClears: 0,
    versusWins: 0,
    trophyEarned: false
  });
  const backupCheck = validateSaveBackup(store.getDb());
  assert.equal(backupCheck.ok, true);

  // Cloud merge preserves max streak/wins
  const merged = mergeSaveProgress(legacy, store.getDb());
  assert.equal(merged.colosseum.bestStreak, 5);
  assert.equal(merged.colosseum.colosseumWins, 1);
  assert.equal(merged.colosseum.trophyEarned, true);
});

test('Async Plaza Versus populates Guild fallbacks when offline/empty and merges live profiles cleanly', async () => {
  const db = migrateSave({ logs: {}, pet: 1, rival: { name: 'Sable', archetype: 'monk' } });

  // Offline -> clean fallback (>= 3 challengers including customized Rival)
  const offRes = await fetchPlazaChallengers({ client: null, currentUserId: null, db, playerLevel: 5, online: false });
  assert.equal(offRes.source, 'fallback');
  assert.ok(offRes.challengers.length >= 3);
  assert.ok(offRes.challengers.some(c => c.trainerName === 'Rival Sable'), 'includes customized Rival');

  // Mock Supabase client with 1 live Plaza peer + self (self must be excluded!)
  const mockClient = {
    from: () => ({
      select: () => ({
        limit: () => ({
          neq: async () => ({
            data: [
              { user_id: 'peer-1', trainer_name: 'Aria', trainer_rank: 'Ace', plaza_title: 'Trail Blazer', lead_species_id: 'ripplet', badge_count: 4, total_visits: 12 },
              { user_id: 'self-id', trainer_name: 'Me', lead_species_id: 'cinder', badge_count: 1, total_visits: 2 }
            ],
            error: null
          })
        })
      })
    })
  };
  const mixRes = await fetchPlazaChallengers({ client: mockClient, currentUserId: 'self-id', db, playerLevel: 6, online: true });
  assert.equal(mixRes.source, 'mixed');
  assert.equal(mixRes.liveCount, 1);
  assert.ok(mixRes.challengers.some(c => c.trainerName === 'Aria' && c.source === 'plaza'));
  assert.ok(!mixRes.challengers.some(c => c.trainerName === 'Me'), 'excludes current user');
  assert.ok(mixRes.challengers.length >= 3, 'pads up with Guild fallbacks when fewer than 3 live peers');

  // Mapped challenger builds a valid 3v3 Colosseum battle config
  const mapped = mapPlazaProfileToChallenger({ user_id: 'u1', trainer_name: 'Taro', lead_species_id: 'cinder', badge_count: 6 }, 5);
  const vsCfg = buildVersusBattleConfig(mapped, 5);
  assert.equal(vsCfg.mode, 'colosseum');
  assert.equal(vsCfg.allowBefriend, false);
  assert.equal(vsCfg.enemyTeam.length, 3);
  assert.equal(vsCfg.context.colosseumKind, 'versus');

  // Lobby & Dev Mode QA drawer render cleanly
  const lobbyHtml = renderColosseumLobby(db, { activeTab: 'versus', challengers: createFallbackVersusChallengers(db, 5), versusSource: 'fallback', playerLevel: 5 });
  assert.ok(lobbyHtml.includes('Versus Colosseum'));
  assert.ok(lobbyHtml.includes('Rival Sable'));
  const devHtml = renderDevDrawer(db, { enabled: true, open: true });
  assert.ok(devHtml.includes('Colosseum QA'));
  assert.ok(devHtml.includes('data-dev="col:lobby"'));
  assert.ok(devHtml.includes('data-dev="col:gauntlet"'));
  assert.ok(devHtml.includes('data-dev="col:boss"'));
});
