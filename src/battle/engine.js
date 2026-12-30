// Pure, deterministic turn-based combat engine following docs/CREATURES.md verbatim.
// Zero DOM / storage side effects; accepts optional rng() -> [0, 1) for deterministic tests.

import {
  ABILITIES,
  HABITAT_POOLS,
  MOVES,
  STAB_MULTIPLIER,
  STATUS_META,
  WILD_FAMILY_IDS,
  createLiftlingInstance,
  getEffectiveStats,
  getEvolvedSpeciesId,
  getLiftlingDisplayName,
  getSpecies,
  getTypeMultiplier
} from '../data/creatures.js';
import { liftlingHealth } from '../state/liftlingCondition.js';

export const STAT_STAGE_MIN = -4;
export const STAT_STAGE_MAX = 4;

export function stageMultiplier(stage = 0) {
  const s = Math.max(STAT_STAGE_MIN, Math.min(STAT_STAGE_MAX, Math.round(stage || 0)));
  return Math.max(0.5, Math.min(2.0, 1 + s * 0.2));
}

export function createBattleUnit(instance, level = 1, side = 'player') {
  const sp = getSpecies(instance.speciesId);
  const lv = Math.max(1, Math.floor(Number(level) || 1));
  const stats = getEffectiveStats(sp.id, lv);
  const moveIds = (instance.activeMoves || []).filter(id => !!MOVES[id]).slice(0, 4);
  const pp = {};
  for (const id of moveIds) pp[id] = MOVES[id].pp;
  return {
    uid: instance.uid,
    side,
    speciesId: sp.id,
    name: getLiftlingDisplayName(instance),
    types: sp.types.slice(),
    abilityId: instance.abilityId || sp.abilityId,
    variant: instance.variant || 'default',
    level: lv,
    stats,
    maxHp: stats.hp,
    hp: stats.hp,
    fainted: false,
    moves: moveIds.length ? moveIds : ['clover-tap'],
    pp: moveIds.length ? pp : { 'clover-tap': MOVES['clover-tap'].pp },
    stages: { atk: 0, def: 0, spa: 0, spdDef: 0, spe: 0 },
    status: null, // 'scorched' | 'soaked' | 'tangled' | 'dazed' | 'rallied'
    statusTurns: 0
  };
}

export function getActiveUnit(state, side) {
  const team = side === 'player' ? state.playerTeam : state.enemyTeam;
  const idx = side === 'player' ? state.playerActiveIdx : state.enemyActiveIdx;
  return team[idx] || null;
}

export function hasHealthyReserve(team, activeIdx) {
  return team.some((u, i) => i !== activeIdx && !u.fainted && u.hp > 0);
}

export function getEffectiveSpeed(unit) {
  let spe = unit.stats.spe * stageMultiplier(unit.stages.spe);
  if (unit.status === 'soaked' && unit.abilityId !== 'tide-bounce') {
    spe *= 0.75;
  }
  if (unit.abilityId === 'tailwind-glide') {
    spe *= 1.15;
  }
  return Math.max(1, Math.floor(spe));
}

export function computeDamage(attacker, defender, move, rng = Math.random) {
  if (!move || move.power <= 0 || move.category === 'Status') {
    return { damage: 0, crit: false, stab: false, typeMult: 1, soakedBonus: false, ralliedBonus: false };
  }

  const isPhys = move.category === 'Physical';
  const atkKey = isPhys ? 'atk' : 'spa';
  const defKey = isPhys ? 'def' : 'spdDef';

  // Critical hit check (6.25% base + move.critBonus + PR Surge training bonus; Pebble Shell blocks crits)
  const trainingCrit = Math.max(0, Math.min(0.15, Number(attacker.trainingCritBonus) || 0));
  const critChance = defender.abilityId === 'pebble-shell' ? 0 : (0.0625 + (move.critBonus || 0) + trainingCrit);
  const crit = rng() < critChance;
  const critMult = crit ? 1.5 : 1;

  // Attacker offensive stat
  let atkStat = attacker.stats[atkKey] * stageMultiplier(attacker.stages[atkKey]);
  if (!isPhys && attacker.abilityId === 'sun-bask' && attacker.hp > attacker.maxHp * 0.5) {
    atkStat *= 1.2;
  }

  // Defender defensive stat (crits ignore positive defensive buffs)
  const defStage = crit && defender.stages[defKey] > 0 ? 0 : defender.stages[defKey];
  const defStat = Math.max(1, defender.stats[defKey] * stageMultiplier(defStage));

  // STAB & Type Multiplier
  const stab = attacker.types.includes(move.type);
  const stabMult = stab ? STAB_MULTIPLIER : 1;
  const typeMult = getTypeMultiplier(move.type, defender.types);

  // Variance 0.92..1.00
  const variance = 0.92 + rng() * 0.08;

  // Exact formula from docs/CREATURES.md
  let dmg = (((0.4 * attacker.level + 2) * move.power * (atkStat / defStat)) / 18 + 2)
    * stabMult * typeMult * critMult * variance;

  // Ability modifiers
  if (attacker.abilityId === 'chlorophyll-pulse' && move.type === 'Leaf' && attacker.hp <= attacker.maxHp * 0.5) {
    dmg *= 1.2;
  }
  if (attacker.abilityId === 'hearth-spark' && move.type === 'Fire' && attacker.hp <= attacker.maxHp * 0.5) {
    dmg *= 1.2;
  }
  if (attacker.abilityId === 'tide-bounce' && move.type === 'Water' && attacker.status === 'soaked') {
    dmg *= 1.15;
  }
  if (defender.abilityId === 'pebble-shell' && isPhys) {
    dmg *= 0.9;
  }

  // Status modifiers
  if (isPhys && attacker.status === 'scorched') {
    dmg *= 0.8;
  }
  const soakedBonus = defender.status === 'soaked' && (move.type === 'Leaf' || move.type === 'Glow');
  if (soakedBonus) {
    dmg *= 1.2;
  }
  const ralliedBonus = attacker.status === 'rallied';
  if (ralliedBonus) {
    dmg *= 1.3;
  }
  const trainingDmgMult = Number(attacker.trainingDmgMult);
  if (Number.isFinite(trainingDmgMult) && trainingDmgMult > 1) {
    dmg *= Math.min(1.2, trainingDmgMult);
  }

  return {
    damage: Math.max(1, Math.floor(dmg)),
    crit,
    stab,
    typeMult,
    soakedBonus,
    ralliedBonus
  };
}

export function getBefriendChance(target) {
  if (!target || target.fainted) return 0;
  const hpRatio = target.hp / Math.max(1, target.maxHp);
  // Base 30% at full HP, scaling smoothly up to 85% at very low HP
  let chance = 0.3 + (1 - hpRatio) * 0.55;
  if (target.status && target.status !== 'rallied') chance += 0.2;
  return Math.max(0.15, Math.min(0.95, chance));
}

export function createBattle({
  mode = 'wild',
  title = 'Battle',
  subtitle = '',
  playerTeam = [],
  enemyTeam = [],
  enemyTrainer = null,
  healItemCap = null,
  allowBefriend = mode === 'wild',
  allowRetreat = true,
  context = {},
  rng = Math.random
}) {
  const cap = healItemCap != null ? healItemCap : (mode === 'dojo' ? 2 : Infinity);
  const state = {
    mode,
    title,
    subtitle,
    turn: 1,
    playerTeam: playerTeam.map(u => ({ ...u, stats: { ...u.stats }, pp: { ...u.pp }, stages: { ...u.stages }, types: u.types.slice(), moves: u.moves.slice() })),
    enemyTeam: enemyTeam.map(u => ({ ...u, stats: { ...u.stats }, pp: { ...u.pp }, stages: { ...u.stages }, types: u.types.slice(), moves: u.moves.slice() })),
    playerActiveIdx: 0,
    enemyActiveIdx: 0,
    enemyTrainer,
    healItemsUsed: 0,
    healItemCap: cap,
    allowBefriend,
    allowRetreat,
    needsForcedSwitch: false,
    status: 'active', // 'active' | 'won' | 'lost' | 'befriended' | 'retreated'
    befriendedSpecies: null,
    context,
    log: [],
    lastItemUsed: null,
    _rng: rng
  };

  const foe = getActiveUnit(state, 'enemy');
  if (mode === 'wild' && foe) {
    state.log.push(`A wild ${foe.name} (Lv.${foe.level}) appeared!`);
  } else if (foe) {
    state.log.push(`${enemyTrainer?.name || 'Opponent'} sent out ${foe.name} (Lv.${foe.level})!`);
  }
  return state;
}

export function chooseEnemyAction(state, rng = state._rng || Math.random) {
  const foe = getActiveUnit(state, 'enemy');
  const target = getActiveUnit(state, 'player');
  if (!foe || foe.fainted || !target) return { type: 'pass' };
  const usable = foe.moves.filter(id => (foe.pp[id] ?? 0) > 0);
  if (!usable.length) return { type: 'move', moveId: foe.moves[0] };

  // Slightly smart scoring: prefer effective moves when available, occasionally status/buff
  const scored = usable.map(id => {
    const m = MOVES[id];
    let score = 10;
    if (m.category !== 'Status') {
      const mult = getTypeMultiplier(m.type, target.types);
      score += m.power * 0.2 * mult;
      if (foe.types.includes(m.type)) score += 6;
    } else if (m.healPct && foe.hp < foe.maxHp * 0.5) {
      score += 18;
    } else if (m.statusEffect?.target === 'foe' && !target.status) {
      score += 9;
    } else if (m.statusEffect?.target === 'self' && !foe.status) {
      score += 10;
    }
    return { id, score };
  });

  // Add slight randomness so battles feel lively and not rigidly repetitive
  scored.sort((a, b) => (b.score + rng() * 14) - (a.score + rng() * 14));
  return { type: 'move', moveId: scored[0].id };
}

function canApplyStatus(unit, statusId) {
  if (!STATUS_META[statusId]) return { ok: false, reason: 'unknown' };
  if (statusId !== 'rallied' && unit.status && unit.status !== 'rallied') {
    return { ok: false, reason: 'occupied' };
  }
  if (statusId === 'scorched' && (unit.abilityId === 'hearth-spark' || unit.abilityId === 'dew-veil')) {
    return { ok: false, reason: 'immune' };
  }
  if (statusId === 'tangled' && unit.abilityId === 'tailwind-glide') {
    return { ok: false, reason: 'immune' };
  }
  if (statusId === 'dazed' && unit.abilityId === 'lantern-glow') {
    return { ok: false, reason: 'immune' };
  }
  return { ok: true };
}

function applyStatus(unit, statusId, logs, rng) {
  const check = canApplyStatus(unit, statusId);
  if (!check.ok) {
    if (check.reason === 'immune') {
      logs.push(`${unit.name}'s ${ABILITIES[unit.abilityId]?.name || 'Ability'} blocked ${STATUS_META[statusId].label}!`);
    }
    return false;
  }
  unit.status = statusId;
  if (statusId === 'dazed') unit.statusTurns = rng() < 0.5 ? 2 : 3;
  else if (statusId === 'tangled') unit.statusTurns = 3;
  else unit.statusTurns = 0;
  logs.push(`${unit.name} became ${STATUS_META[statusId].label}!`);
  return true;
}

function resetVolatileOnSwitch(unit) {
  unit.stages = { atk: 0, def: 0, spa: 0, spdDef: 0, spe: 0 };
  if (unit.status === 'tangled' || unit.status === 'rallied') {
    unit.status = null;
    unit.statusTurns = 0;
  }
}

function applyStatChange(unit, stat, delta, logs) {
  const labels = { atk: 'ATK', def: 'DEF', spa: 'SP.ATK', spdDef: 'SP.DEF', spe: 'SPD' };
  const prev = unit.stages[stat] || 0;
  const next = Math.max(STAT_STAGE_MIN, Math.min(STAT_STAGE_MAX, prev + delta));
  unit.stages[stat] = next;
  if (next === prev) {
    logs.push(`${unit.name}'s ${labels[stat] || stat} can't go ${delta > 0 ? 'higher' : 'lower'}!`);
    return false;
  }
  logs.push(`${unit.name}'s ${labels[stat] || stat} ${delta > 0 ? 'rose' : 'fell'}!`);
  return true;
}

function executeMove(state, attacker, defender, moveId, logs, rng) {
  if (attacker.fainted || defender.fainted) return;
  const move = MOVES[moveId] || MOVES['clover-tap'];

  // Dazed check: 25% stumble skip
  if (attacker.status === 'dazed') {
    if (rng() < 0.25) {
      logs.push(`${attacker.name} is Dazed and stumbled!`);
      attacker.statusTurns--;
      if (attacker.statusTurns <= 0) {
        attacker.status = null;
        logs.push(`${attacker.name} shook off the daze!`);
      }
      return;
    }
  }

  if ((attacker.pp[move.id] ?? 0) > 0) attacker.pp[move.id]--;
  logs.push(`${attacker.name} used ${move.name}!`);

  // Accuracy check
  if (move.accuracy < 100 && rng() * 100 >= move.accuracy) {
    logs.push(`But it missed ${defender.name}!`);
    return;
  }

  if (move.category === 'Status') {
    if (move.cureStatus && attacker.status && attacker.status !== 'rallied') {
      attacker.status = null;
      attacker.statusTurns = 0;
      logs.push(`${attacker.name} washed away its status!`);
    }
    if (move.healPct) {
      const heal = Math.max(1, Math.floor(attacker.maxHp * move.healPct));
      attacker.hp = Math.min(attacker.maxHp, attacker.hp + heal);
      logs.push(`${attacker.name} recovered ${heal} HP!`);
    }
    if (move.statChange) {
      const target = move.statChange.target === 'foe' ? defender : attacker;
      if (rng() < (move.statChange.chance ?? 1)) {
        applyStatChange(target, move.statChange.stat, move.statChange.stages, logs);
      }
    }
    if (move.statusEffect) {
      const target = move.statusEffect.target === 'self' ? attacker : defender;
      if (rng() < (move.statusEffect.chance ?? 1)) {
        applyStatus(target, move.statusEffect.id, logs, rng);
      }
    }
    if (attacker.abilityId === 'lantern-glow' && attacker.hp < attacker.maxHp) {
      const gHeal = Math.max(1, Math.floor(attacker.maxHp * 0.08));
      attacker.hp = Math.min(attacker.maxHp, attacker.hp + gHeal);
      logs.push(`${attacker.name}'s Lantern Glow restored ${gHeal} HP!`);
    }
    return;
  }

  const res = computeDamage(attacker, defender, move, rng);
  if (res.ralliedBonus) {
    attacker.status = null;
    logs.push(`${attacker.name} spent its Rally boost!`);
  }
  defender.hp = Math.max(0, defender.hp - res.damage);

  const notes = [];
  if (res.typeMult >= 2) notes.push('Super effective!');
  else if (res.typeMult <= 0.5) notes.push('Not very effective...');
  if (res.crit) notes.push('Critical hit!');
  if (res.soakedBonus) notes.push('Soaked bonus!');
  logs.push(`${defender.name} took ${res.damage} damage.${notes.length ? ' ' + notes.join(' ') : ''}`);

  // Briar Guard recoil on Physical hit
  if (move.category === 'Physical' && defender.abilityId === 'briar-guard' && !attacker.fainted) {
    const recoil = Math.max(1, Math.floor(attacker.maxHp * 0.1));
    attacker.hp = Math.max(0, attacker.hp - recoil);
    logs.push(`${defender.name}'s Briar Guard poked ${attacker.name} for ${recoil}!`);
    if (attacker.hp <= 0) {
      attacker.fainted = true;
      logs.push(`${attacker.name} fainted!`);
    }
  }

  if (defender.hp <= 0) {
    defender.fainted = true;
    logs.push(`${defender.name} fainted!`);
    return;
  }

  // Secondary stat / status effects
  if (move.statChange && rng() < (move.statChange.chance ?? 1)) {
    const target = move.statChange.target === 'foe' ? defender : attacker;
    applyStatChange(target, move.statChange.stat, move.statChange.stages, logs);
  }
  if (move.statusEffect && rng() < (move.statusEffect.chance ?? 1)) {
    const target = move.statusEffect.target === 'self' ? attacker : defender;
    applyStatus(target, move.statusEffect.id, logs, rng);
  }
}

function applyEndOfTurn(unit, foe, logs) {
  if (!unit || unit.fainted) return;

  if (unit.status === 'scorched') {
    const dmg = Math.max(1, Math.floor(unit.maxHp * 0.08));
    unit.hp = Math.max(0, unit.hp - dmg);
    logs.push(`${unit.name} lost ${dmg} HP from Scorch!`);
    if (unit.hp <= 0) {
      unit.fainted = true;
      logs.push(`${unit.name} fainted!`);
      return;
    }
  } else if (unit.status === 'tangled') {
    const dmg = Math.max(1, Math.floor(unit.maxHp * 0.08));
    unit.hp = Math.max(0, unit.hp - dmg);
    logs.push(`${unit.name} lost ${dmg} HP to Tangled vines!`);
    if (foe && !foe.fainted && foe.hp < foe.maxHp) {
      const heal = Math.min(foe.maxHp - foe.hp, dmg);
      foe.hp += heal;
      if (heal > 0) logs.push(`${foe.name} absorbed ${heal} HP!`);
    }
    unit.statusTurns--;
    if (unit.hp <= 0) {
      unit.fainted = true;
      logs.push(`${unit.name} fainted!`);
      return;
    }
    if (unit.statusTurns <= 0) {
      unit.status = null;
      logs.push(`${unit.name} slipped free of the vines!`);
    }
  } else if (unit.status === 'dazed') {
    unit.statusTurns--;
    if (unit.statusTurns <= 0) {
      unit.status = null;
      logs.push(`${unit.name} shook off the daze!`);
    }
  } else if (unit.status === 'soaked' && unit.abilityId === 'dew-veil' && unit.hp < unit.maxHp) {
    const heal = Math.max(1, Math.floor(unit.maxHp * 0.06));
    unit.hp = Math.min(unit.maxHp, unit.hp + heal);
    logs.push(`${unit.name}'s Dew Veil restored ${heal} HP!`);
  }
}

function checkOutcomeAfterActions(state, logs) {
  const playerUnit = getActiveUnit(state, 'player');
  const enemyUnit = getActiveUnit(state, 'enemy');

  if (enemyUnit?.fainted) {
    const nextEnemyIdx = state.enemyTeam.findIndex((u, i) => i !== state.enemyActiveIdx && !u.fainted);
    if (nextEnemyIdx >= 0) {
      state.enemyActiveIdx = nextEnemyIdx;
      const incoming = state.enemyTeam[nextEnemyIdx];
      logs.push(`${state.enemyTrainer?.name || 'Opponent'} sent out ${incoming.name}!`);
    } else {
      state.status = 'won';
      logs.push(state.mode === 'wild' ? `You won the friendly spar!` : `You defeated ${state.enemyTrainer?.name || 'your opponent'}!`);
      return;
    }
  }

  if (playerUnit?.fainted) {
    if (hasHealthyReserve(state.playerTeam, state.playerActiveIdx)) {
      state.needsForcedSwitch = true;
      logs.push(`Choose your next Liftling!`);
    } else {
      state.status = 'lost';
      logs.push(`Your squad is tuckered out — everyone heals right back up after battle!`);
    }
  }
}

export function performForcedSwitch(state, teamIndex) {
  if (!state.needsForcedSwitch || state.status !== 'active') return { ok: false, logs: [] };
  const target = state.playerTeam[teamIndex];
  if (!target || target.fainted || teamIndex === state.playerActiveIdx) return { ok: false, logs: [] };
  const prev = getActiveUnit(state, 'player');
  if (prev) resetVolatileOnSwitch(prev);
  const preEnemy = getActiveUnit(state, 'enemy');
  const preSnapshot = {
    playerHpAfter: prev ? prev.hp : 0,
    enemyHpAfter: preEnemy ? preEnemy.hp : 0,
    playerMaxHp: prev ? prev.maxHp : 1,
    enemyMaxHp: preEnemy ? preEnemy.maxHp : 1,
    playerFainted: !!prev?.fainted,
    enemyFainted: !!preEnemy?.fainted,
    playerActiveIdx: state.playerActiveIdx,
    enemyActiveIdx: state.enemyActiveIdx,
    playerName: prev?.name || '',
    enemyName: preEnemy?.name || '',
    playerSpeciesId: prev?.speciesId || '',
    enemySpeciesId: preEnemy?.speciesId || ''
  };
  state.playerActiveIdx = teamIndex;
  state.needsForcedSwitch = false;
  const incoming = getActiveUnit(state, 'player');
  const msg = `Go! ${incoming.name}!`;
  const logs = [msg];
  state.log.push(...logs);
  const events = [{
    type: 'switch',
    switchKind: 'forced',
    actorSide: 'player',
    targetSide: 'player',
    oldName: prev?.name || '',
    oldUid: prev?.uid || null,
    oldSpeciesId: prev?.speciesId || '',
    incomingUid: incoming.uid,
    incomingName: incoming.name,
    incomingSpeciesId: incoming.speciesId,
    announceLog: msg,
    sendOutLog: msg,
    resultLogs: [],
    playerHpAfter: incoming.hp,
    enemyHpAfter: preEnemy ? preEnemy.hp : 0,
    playerMaxHp: incoming.maxHp,
    enemyMaxHp: preEnemy ? preEnemy.maxHp : 1,
    playerFainted: false,
    enemyFainted: !!preEnemy?.fainted,
    playerActiveIdx: state.playerActiveIdx,
    enemyActiveIdx: state.enemyActiveIdx,
    playerName: incoming.name,
    enemyName: preEnemy?.name || '',
    playerSpeciesId: incoming.speciesId,
    enemySpeciesId: preEnemy?.speciesId || ''
  }];
  return { ok: true, logs, events, preSnapshot };
}

export function resolveTurn(state, playerAction, explicitEnemyAction = null) {
  if (state.status !== 'active') return { ok: false, logs: [] };
  if (state.needsForcedSwitch) {
    if (playerAction?.type === 'switch') return performForcedSwitch(state, playerAction.index);
    return { ok: false, logs: ['Choose a healthy Liftling to continue!'] };
  }

  const rng = state._rng || Math.random;
  const logs = [];
  const events = [];
  state.lastItemUsed = null;

  const snapHp = () => {
    const p = getActiveUnit(state, 'player');
    const e = getActiveUnit(state, 'enemy');
    return {
      playerHpAfter: p ? p.hp : 0,
      enemyHpAfter: e ? e.hp : 0,
      playerMaxHp: p ? p.maxHp : 1,
      enemyMaxHp: e ? e.maxHp : 1,
      playerFainted: !!p?.fainted,
      enemyFainted: !!e?.fainted,
      playerActiveIdx: state.playerActiveIdx,
      enemyActiveIdx: state.enemyActiveIdx,
      playerName: p?.name || '',
      enemyName: e?.name || '',
      playerSpeciesId: p?.speciesId || '',
      enemySpeciesId: e?.speciesId || ''
    };
  };
  const preSnapshot = snapHp();

  const recordMoveEvent = (attacker, defender, moveId) => {
    const startIdx = logs.length;
    const prevTargetHp = defender.hp;
    const prevAttackerHp = attacker.hp;
    const move = MOVES[moveId] || MOVES['clover-tap'];
    executeMove(state, attacker, defender, moveId, logs, rng);
    const stepLogs = logs.slice(startIdx);
    const after = snapHp();
    const actorSide = attacker.side === 'enemy' ? 'enemy' : 'player';
    const targetSide = actorSide === 'player' ? 'enemy' : 'player';
    const announceLog = stepLogs[0] || `${attacker.name} used ${move.name}!`;
    const resultLogs = stepLogs.slice(1);
    const targetDamaged = defender.hp < prevTargetHp;
    const recoilTaken = attacker.hp < prevAttackerHp;
    events.push({
      type: 'move',
      actorSide,
      targetSide,
      actorName: attacker.name,
      targetName: defender.name,
      moveId: move.id,
      moveName: move.name,
      moveType: move.type || 'Neutral',
      category: move.category || 'Physical',
      announceLog,
      resultLogs,
      targetDamaged,
      recoilTaken,
      didHit: targetDamaged,
      targetFainted: !!defender.fainted,
      actorFainted: !!attacker.fainted,
      ...after
    });
  };

  // Retreat
  if (playerAction?.type === 'retreat') {
    if (!state.allowRetreat) return { ok: false, logs: ['You cannot retreat from this match.'] };
    state.status = 'retreated';
    const msg = 'Got away safely!';
    logs.push(msg);
    events.push({
      type: 'retreat',
      actorSide: 'player',
      targetSide: 'player',
      announceLog: msg,
      resultLogs: [],
      ...snapHp()
    });
    state.log.push(...logs);
    return { ok: true, logs, events, preSnapshot };
  }

  const pActive = getActiveUnit(state, 'player');
  const eActive = getActiveUnit(state, 'enemy');

  // Validate healing/status items & caps BEFORE spending a turn
  if (playerAction?.type === 'item') {
    const id = playerAction.itemId;
    if ((id === 'cloverDew' || id === 'warmTea') && state.healItemsUsed >= state.healItemCap) {
      return { ok: false, guard: 'heal-cap', logs: [`Healing item cap reached (${state.healItemCap}) for this Dojo match!`] };
    }
    if (id === 'cloverDew' && pActive && pActive.hp >= pActive.maxHp) {
      return { ok: false, guard: 'full-hp', logs: [`${pActive.name} is already at full HP! You can't use that right now.`] };
    }
    if (id === 'warmTea' && pActive && (!pActive.status || pActive.status === 'rallied')) {
      return { ok: false, guard: 'no-status', logs: [`${pActive.name} has no status conditions! You can't use that right now.`] };
    }
    if (id === 'groveTreat' && !state.allowBefriend) {
      const msg = (state.enemyTrainer || state.mode === 'colosseum' || state.mode === 'dojo' || state.mode === 'rival')
        ? "You can't befriend another Trainer's Liftling!"
        : 'Grove Treats are only for wild encounters!';
      return { ok: false, guard: 'wild-only', logs: [msg] };
    }
  }

  if (playerAction?.type === 'switch') {
    const next = state.playerTeam[playerAction.index];
    if (!next || next.fainted || playerAction.index === state.playerActiveIdx) {
      return { ok: false, logs: ['Choose a different healthy Liftling!'] };
    }
  }

  const enemyAction = explicitEnemyAction || chooseEnemyAction(state, rng);

  // Execute Player switch or item BEFORE enemy attacks
  let playerActed = false;
  if (playerAction?.type === 'switch') {
    const prev = pActive;
    if (prev) resetVolatileOnSwitch(prev);
    state.playerActiveIdx = playerAction.index;
    const incoming = getActiveUnit(state, 'player');
    const recallMsg = `Come back, ${prev.name}!`;
    const sendOutMsg = `Go! ${incoming.name}!`;
    logs.push(`${recallMsg} ${sendOutMsg}`);
    events.push({
      type: 'switch',
      switchKind: 'voluntary',
      actorSide: 'player',
      targetSide: 'player',
      oldName: prev.name,
      oldUid: prev.uid,
      oldSpeciesId: prev.speciesId,
      incomingUid: incoming.uid,
      incomingName: incoming.name,
      incomingSpeciesId: incoming.speciesId,
      announceLog: recallMsg,
      sendOutLog: sendOutMsg,
      resultLogs: [],
      ...snapHp()
    });
    playerActed = true;
  } else if (playerAction?.type === 'item') {
    const id = playerAction.itemId;
    state.lastItemUsed = id;
    if (id === 'cloverDew') {
      const heal = Math.max(1, Math.floor(pActive.maxHp * 0.35));
      pActive.hp = Math.min(pActive.maxHp, pActive.hp + heal);
      state.healItemsUsed++;
      const msg = `Used Clover Dew! ${pActive.name} recovered ${heal} HP.`;
      logs.push(msg);
      events.push({ type: 'item', actorSide: 'player', targetSide: 'player', moveType: 'Leaf', announceLog: msg, resultLogs: [], ...snapHp() });
      playerActed = true;
    } else if (id === 'warmTea') {
      pActive.status = null;
      pActive.statusTurns = 0;
      const msg = `Used Warm Tea! ${pActive.name} feels refreshed!`;
      logs.push(msg);
      events.push({ type: 'item', actorSide: 'player', targetSide: 'player', moveType: 'Water', announceLog: msg, resultLogs: [], ...snapHp() });
      state.healItemsUsed++;
      playerActed = true;
    } else if (id === 'groveTreat') {
      const chance = getBefriendChance(eActive);
      const roll = rng();
      const tossMsg = `You tossed a Treat to ${eActive.name}!`;
      logs.push(tossMsg);
      if (roll < chance) {
        state.status = 'befriended';
        state.befriendedSpecies = eActive.speciesId;
        const okMsg = `${eActive.name} happily joined your Roster!`;
        logs.push(okMsg);
        events.push({
          type: 'befriend',
          success: true,
          chance,
          wiggles: 3,
          actorSide: 'player',
          targetSide: 'enemy',
          targetName: eActive.name,
          announceLog: tossMsg,
          resultLogs: [okMsg],
          ...snapHp()
        });
        state.log.push(...logs);
        return { ok: true, logs, events, preSnapshot, befriended: true, chance };
      }
      const failMsg = `${eActive.name} nibbled the Treat, but stayed wild!`;
      logs.push(failMsg);
      events.push({
        type: 'befriend',
        success: false,
        chance,
        wiggles: Math.max(1, Math.min(2, 1 + Math.floor(rng() * 2))),
        actorSide: 'player',
        targetSide: 'enemy',
        targetName: eActive.name,
        announceLog: tossMsg,
        resultLogs: [failMsg],
        ...snapHp()
      });
      playerActed = true;
    }
  }

  // Decide move order when both sides attack
  const curPlayer = getActiveUnit(state, 'player');
  const curEnemy = getActiveUnit(state, 'enemy');

  if (playerActed) {
    if (enemyAction?.type === 'move' && !curEnemy.fainted && !curPlayer.fainted) {
      recordMoveEvent(curEnemy, curPlayer, enemyAction.moveId);
    }
  } else if (playerAction?.type === 'move') {
    const pMove = MOVES[playerAction.moveId] || MOVES[curPlayer.moves[0]];
    const eMove = enemyAction?.type === 'move' ? (MOVES[enemyAction.moveId] || MOVES[curEnemy.moves[0]]) : null;

    let playerFirst = true;
    if (eMove) {
      const pPri = pMove.priority || 0;
      const ePri = eMove.priority || 0;
      if (pPri !== ePri) playerFirst = pPri > ePri;
      else {
        const pSpe = getEffectiveSpeed(curPlayer);
        const eSpe = getEffectiveSpeed(curEnemy);
        if (pSpe !== eSpe) playerFirst = pSpe > eSpe;
        else playerFirst = rng() < 0.5;
      }
    }

    if (playerFirst) {
      recordMoveEvent(curPlayer, curEnemy, pMove.id);
      if (eMove && !curEnemy.fainted && !curPlayer.fainted) {
        recordMoveEvent(curEnemy, curPlayer, eMove.id);
      }
    } else {
      if (eMove) recordMoveEvent(curEnemy, curPlayer, eMove.id);
      if (!curPlayer.fainted && !curEnemy.fainted) {
        recordMoveEvent(curPlayer, curEnemy, pMove.id);
      }
    }
  }

  // End-of-turn status effects (tracked individually so HP drains sequentially)
  for (const [unit, foe, side] of [
    [getActiveUnit(state, 'player'), getActiveUnit(state, 'enemy'), 'player'],
    [getActiveUnit(state, 'enemy'), getActiveUnit(state, 'player'), 'enemy']
  ]) {
    const startIdx = logs.length;
    applyEndOfTurn(unit, foe, logs);
    const eotLogs = logs.slice(startIdx);
    if (eotLogs.length) {
      events.push({
        type: 'status',
        actorSide: side,
        targetSide: side,
        moveType: unit?.status === 'scorched' ? 'Fire' : unit?.status === 'tangled' ? 'Leaf' : 'Neutral',
        announceLog: eotLogs[0],
        resultLogs: eotLogs.slice(1),
        targetFainted: !!unit?.fainted,
        actorFainted: false,
        ...snapHp()
      });
    }
  }

  // Check KOs, enemy auto-switch, player forced switch, or battle end
  const outStart = logs.length;
  const enemyBeforeCheck = getActiveUnit(state, 'enemy');
  checkOutcomeAfterActions(state, logs);
  const outLogs = logs.slice(outStart);
  if (outLogs.length) {
    const enemyAfterCheck = getActiveUnit(state, 'enemy');
    const isEnemySendOut = state.status === 'active'
      && enemyBeforeCheck?.fainted
      && enemyAfterCheck
      && enemyAfterCheck.uid !== enemyBeforeCheck.uid;
    events.push({
      type: isEnemySendOut ? 'enemy-sendout' : 'outcome',
      actorSide: isEnemySendOut ? 'enemy' : null,
      targetSide: isEnemySendOut ? 'enemy' : null,
      incomingUid: isEnemySendOut ? enemyAfterCheck.uid : null,
      incomingName: isEnemySendOut ? enemyAfterCheck.name : '',
      incomingSpeciesId: isEnemySendOut ? enemyAfterCheck.speciesId : '',
      announceLog: outLogs[0],
      resultLogs: outLogs.slice(1),
      ...snapHp()
    });
  }

  state.turn++;
  state.log.push(...logs);
  return { ok: true, logs, events, preSnapshot };
}

export function buildPartyBattleTeam(db, level, { carryCondition = false } = {}) {
  const roster = db.roster || [];
  const partyUids = (db.party || []).slice(0, 4);
  const picked = partyUids
    .map(uid => roster.find(r => r.uid === uid))
    .filter(Boolean);
  if (!picked.length && roster.length) picked.push(roster[0]);
  const team = picked.map(inst => {
    const unit = createBattleUnit(inst, level, 'player');
    return carryCondition ? { ...unit, ...liftlingHealth(db, unit.uid, unit.maxHp) } : unit;
  });
  const ready = carryCondition ? team.findIndex(unit => !unit.fainted) : -1;
  // Use the first healthy lead while keeping fainted members in their usual party order.
  if (ready > 0) team.unshift(...team.splice(ready, 1));
  return team;
}

export function buildWildEncounter(region, weekIdx, playerLevel, rng = Math.random) {
  const safeW = Math.max(0, Math.min(5, weekIdx));
  const pool = HABITAT_POOLS[safeW] || WILD_FAMILY_IDS;
  const baseId = pool[Math.floor(rng() * pool.length)] || WILD_FAMILY_IDS[0];
  const wildLevel = Math.max(1, playerLevel - (rng() < 0.4 ? 1 : 0));
  const speciesId = getEvolvedSpeciesId(baseId, wildLevel);
  const inst = createLiftlingInstance({ uid: `wild-${speciesId}`, speciesId, level: wildLevel });
  const badge = region?.badges?.[safeW];
  return {
    mode: 'wild',
    title: 'Wild Encounter',
    subtitle: badge?.island || region?.regionName || 'Wild Trail',
    enemyTeam: [createBattleUnit(inst, wildLevel, 'enemy')],
    allowBefriend: true,
    allowRetreat: true,
    context: { weekIdx: safeW, regionId: region?.id || '' }
  };
}

export function buildDojoTeam(region, weekIdx, playerLevel, { practice = false } = {}) {
  const safeW = Math.max(0, Math.min((region?.badges?.length || 1) - 1, weekIdx));
  const badge = region?.badges?.[safeW] || { master: 'Dojo Master', name: 'Badge', island: 'Dojo' };
  const rosters = [
    ['dewkit', 'thornip'],
    ['thornip', 'plumbit'],
    ['baskit', 'dewkit'],
    ['plumbit', 'baskit', 'thornip'],
    ['breezow', 'thornip', 'dewkit'],
    ['lumashell', 'breezow', 'plumbit']
  ];
  const ids = rosters[safeW % rosters.length];
  const lv = Math.max(1, practice ? Math.max(1, playerLevel - 1) : playerLevel);
  const enemyTeam = ids.map((baseId, idx) => {
    const uLv = idx === ids.length - 1 ? lv : Math.max(1, lv - 1);
    const spId = getEvolvedSpeciesId(baseId, uLv);
    return createBattleUnit(createLiftlingInstance({ uid: `dojo-${idx}-${spId}`, speciesId: spId, level: uLv }), uLv, 'enemy');
  });
  return {
    title: practice ? `${badge.master} (Spar)` : `${badge.master} Dojo Match`,
    subtitle: `${badge.island} · ${badge.name}`,
    enemyTrainer: { name: badge.master, role: `${badge.island} Dojo`, portrait: 'master' },
    enemyTeam,
    healItemCap: 2,
    allowBefriend: false,
    allowRetreat: true,
    context: { weekIdx: safeW, regionId: region?.id || '', badgeId: badge.id, practice }
  };
}

export function buildRivalTeam(region, weekIdx, playerLevel, rivalName = 'Koa') {
  const lv = Math.max(1, playerLevel);
  const ids = weekIdx < 2 ? ['baskit', 'breezow'] : ['cinder', 'breezow', 'plumbit'];
  const enemyTeam = ids.map((baseId, idx) => {
    const uLv = idx === 0 ? lv : Math.max(1, lv - 1);
    const spId = getEvolvedSpeciesId(baseId, uLv);
    return createBattleUnit(createLiftlingInstance({ uid: `koa-${idx}-${spId}`, speciesId: spId, level: uLv }), uLv, 'enemy');
  });
  return {
    title: `Rival ${rivalName} Spar`,
    subtitle: region?.badges?.[weekIdx]?.island || 'Grove Camp',
    enemyTrainer: { name: `Rival ${rivalName}`, role: 'Fellow Trainer', portrait: 'rival' },
    enemyTeam,
    healItemCap: 3,
    allowBefriend: false,
    allowRetreat: true,
    context: { weekIdx, regionId: region?.id || '' }
  };
}

export function buildArenaTeam(playerLevel, rng = Math.random) {
  const lv = Math.max(1, playerLevel);
  const shuffled = WILD_FAMILY_IDS.slice().sort(() => rng() - 0.5);
  const count = lv >= 4 ? 2 : 1;
  const enemyTeam = shuffled.slice(0, count).map((baseId, idx) => {
    const uLv = Math.max(1, lv - (idx === 1 ? 1 : 0));
    const spId = getEvolvedSpeciesId(baseId, uLv);
    return createBattleUnit(createLiftlingInstance({ uid: `arena-${idx}-${spId}`, speciesId: spId, level: uLv }), uLv, 'enemy');
  });
  return {
    title: 'Battle Arena',
    subtitle: 'Rest-Day Trial · Earns Hearts & Stickers (No XP)',
    enemyTrainer: { name: 'Arena Keeper', role: 'Shrine Trial', portrait: 'badge' },
    enemyTeam,
    healItemCap: 3,
    allowBefriend: false,
    allowRetreat: true,
    context: { isArena: true }
  };
}
