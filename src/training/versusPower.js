// Phase 6F.2: Deterministic Workout-to-Battle Power Engine.
// Maps rolling 7-day real-world training logs to Liftling battle stats,
// split bonuses, PR Surge, Open Weight vs. Consistency League modes,
// Tale of the Tape comparison, and lightweight public Plaza snapshots.
// Pure module — zero DOM dependencies, zero ctx.getImageData().

import { createEmptySplitCounts, summarizeRollingWindow } from './workoutLog.js';
import { buildFitathlonSnapshot } from './fitathlon.js';
import { publicAppearance } from '../data/wardrobe.js';

export const LEAGUE_MODES = [
  { id: 'open', label: 'Open Weight', short: 'Open', desc: 'Workouts + raw 7-day weight volume decide the edge.' },
  { id: 'consistency', label: 'Consistency League', short: 'Consistency', desc: 'Weights workout days & completed sets for close matches.' }
];

export const PR_TIER_THRESHOLDS = [15000, 30000, 50000, 80000];

/**
 * Smooth diminishing-returns curve for lifting volume -> Attack multiplier bonus.
 * Strictly increasing for all v >= 0 (heavier weight ALWAYS yields a real edge)
 * without turning into a 1-hit exploit.
 */
export function volumeAttackBonus(volume7d = 0) {
  const v = Math.max(0, Number(volume7d) || 0);
  if (v <= 0) return 0;
  const s = Math.sqrt(v);
  // v=5k -> +0.21, v=12k -> +0.28, v=28k -> +0.37, v=50k -> +0.43, v=100k -> +0.50
  return (s / (s + 220)) * 0.85;
}

export function normalizeLeagueMode(mode = 'open') {
  return String(mode || '').toLowerCase() === 'consistency' ? 'consistency' : 'open';
}

export function normalizeTrainingSnapshot(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const sc = createEmptySplitCounts();
  if (src.splitCounts && typeof src.splitCounts === 'object') {
    for (const k of Object.keys(sc)) {
      sc[k] = Math.max(0, Math.floor(Number(src.splitCounts[k]) || 0));
    }
  }
  const workouts7d = Math.max(0, Math.floor(Number(src.workouts7d ?? src.workouts) || 0));
  const volume7d = Math.max(0, Math.round(Number(src.volume7d ?? src.volume) || 0));
  const tonnage7d = Math.max(0, Math.round(Number(src.tonnage7d ?? src.tonnage ?? volume7d) || 0));
  const sets7d = Math.max(0, Math.floor(Number(src.sets7d ?? src.totalSets) || 0));
  const cardioMinutes7d = Math.max(0, Math.floor(Number(src.cardioMinutes7d ?? src.cardioMinutes) || 0));
  const prevVolume7d = Math.max(0, Math.round(Number(src.prevVolume7d) || 0));

  return {
    workouts7d,
    volume7d,
    tonnage7d,
    sets7d,
    cardioMinutes7d,
    splitCounts: sc,
    prevVolume7d,
    updatedAt: Number.isFinite(Number(src.updatedAt)) && Number(src.updatedAt) >= 0 ? Number(src.updatedAt) : 0
  };
}

/**
 * Compute deterministic 7-Day Training Power object from a snapshot OR summary.
 * Works identically for players and challengers (live Plaza or offline Guild).
 */
export function computeTrainingPower(snapshotInput = {}, { leagueMode = 'open' } = {}) {
  const snap = normalizeTrainingSnapshot(snapshotInput);
  const mode = normalizeLeagueMode(leagueMode);
  const sc = snap.splitCounts;

  const workoutsCapped = Math.min(6, snap.workouts7d);
  const setScore = Math.min(120, snap.sets7d);

  // Split bonus counts (capped per split so balanced weeks also shine)
  const pushBonus = Math.min(4, sc.push || 0);
  const pullBonus = Math.min(4, sc.pull || 0);
  const legsBonus = Math.min(4, sc.legs || 0);
  const fullBonus = Math.min(4, sc.full || 0);
  const cardioBonus = Math.min(4, sc.cardio || 0);

  // PR Surge: beat previous 7-day volume block, OR cross a weekly tier when starting fresh
  const beatPrev = snap.prevVolume7d > 0 && snap.volume7d > snap.prevVolume7d;
  const tierCrossed = snap.prevVolume7d === 0 && snap.volume7d >= PR_TIER_THRESHOLDS[0];
  const prTier = PR_TIER_THRESHOLDS.filter(t => snap.volume7d >= t).length;
  const prSurge = snap.volume7d > 0 && (beatPrev || tierCrossed);

  let hpMult;
  let atkMult;
  let defMult;
  let spaMult;
  let spdDefMult;
  let speMult;
  let levelBonus;

  if (mode === 'consistency') {
    // Consistency League: workout count & completed sets carry the lion's share;
    // volume still provides a gentle tie-breaker edge.
    hpMult = 1 + workoutsCapped * 0.1 + setScore * 0.001 + legsBonus * 0.03 + fullBonus * 0.015;
    const gentleVolBonus = volumeAttackBonus(snap.volume7d) * 0.25;
    atkMult = 1 + workoutsCapped * 0.04 + setScore * 0.002 + gentleVolBonus + pushBonus * 0.03 + fullBonus * 0.015;
    defMult = 1 + workoutsCapped * 0.03 + setScore * 0.001 + legsBonus * 0.04 + fullBonus * 0.015;
    spaMult = 1 + workoutsCapped * 0.035 + setScore * 0.0015 + gentleVolBonus + pullBonus * 0.04 + fullBonus * 0.015;
    spdDefMult = 1 + workoutsCapped * 0.03 + setScore * 0.001 + pullBonus * 0.035 + fullBonus * 0.015;
    speMult = 1 + workoutsCapped * 0.02 + cardioBonus * 0.065 + fullBonus * 0.015;
    levelBonus = Math.min(4, Math.floor(snap.workouts7d / 2) + (setScore >= 40 ? 1 : 0));
  } else {
    // Open Weight (default): Consistency scales HP, raw 7-day Volume scales ATK via sqrt curve.
    hpMult = 1 + workoutsCapped * 0.1 + legsBonus * 0.04 + fullBonus * 0.02;
    const volBonus = volumeAttackBonus(snap.volume7d);
    atkMult = 1 + volBonus + pushBonus * 0.05 + fullBonus * 0.02;
    defMult = 1 + workoutsCapped * 0.025 + legsBonus * 0.05 + fullBonus * 0.02;
    spaMult = 1 + volBonus * 0.85 + pullBonus * 0.05 + fullBonus * 0.02;
    spdDefMult = 1 + workoutsCapped * 0.02 + pullBonus * 0.045 + fullBonus * 0.02;
    speMult = 1 + cardioBonus * 0.07 + fullBonus * 0.02 + Math.min(0.08, Math.sqrt(snap.cardioMinutes7d) * 0.006);
    levelBonus = Math.min(3, Math.floor(snap.workouts7d / 2));
  }

  const critBonus = prSurge ? 0.06 : 0;
  const dmgMult = prSurge ? 1.06 : 1.0;

  // Deterministic composite Power Rating (100 = untrained baseline)
  const rawScore = (
    hpMult * 1.15 +
    atkMult * 1.35 +
    defMult * 0.65 +
    spaMult * 0.9 +
    spdDefMult * 0.55 +
    speMult * 0.7
  ) / 5.3;
  const powerRating = Math.round(rawScore * 100 + levelBonus * 12 + (prSurge ? 8 : 0));

  const activeBadges = [];
  if (pushBonus > 0) activeBadges.push({ id: 'push', label: `Push +${Math.round(pushBonus * 5)}% ATK` });
  if (pullBonus > 0) activeBadges.push({ id: 'pull', label: `Pull +${Math.round(pullBonus * 5)}% SP` });
  if (legsBonus > 0) activeBadges.push({ id: 'legs', label: `Legs +${Math.round(legsBonus * 4)}% HP/DEF` });
  if (cardioBonus > 0) activeBadges.push({ id: 'cardio', label: `Cardio +${Math.round(cardioBonus * 7)}% SPD` });
  if (fullBonus > 0) activeBadges.push({ id: 'full', label: `Full ×${fullBonus}` });
  if (prSurge) activeBadges.push({ id: 'pr', label: 'PR Surge' });

  return {
    leagueMode: mode,
    workouts7d: snap.workouts7d,
    volume7d: snap.volume7d,
    tonnage7d: snap.tonnage7d,
    sets7d: snap.sets7d,
    cardioMinutes7d: snap.cardioMinutes7d,
    splitCounts: sc,
    prevVolume7d: snap.prevVolume7d,
    levelBonus,
    hpMult: Math.round(hpMult * 1000) / 1000,
    atkMult: Math.round(atkMult * 1000) / 1000,
    defMult: Math.round(defMult * 1000) / 1000,
    spaMult: Math.round(spaMult * 1000) / 1000,
    spdDefMult: Math.round(spdDefMult * 1000) / 1000,
    speMult: Math.round(speMult * 1000) / 1000,
    critBonus,
    dmgMult,
    prSurge,
    prTier,
    powerRating,
    hpBonusPct: Math.round((hpMult - 1) * 100),
    atkBonusPct: Math.round((atkMult - 1) * 100),
    speBonusPct: Math.round((speMult - 1) * 100),
    badges: activeBadges,
    updatedAt: snap.updatedAt
  };
}

export function computePlayerTrainingPower(db = {}, { now = Date.now(), leagueMode = 'open' } = {}) {
  const logs = Array.isArray(db?.workoutLogs) ? db.workoutLogs : [];
  const summary = logs.length
    ? summarizeRollingWindow(logs, { now, days: 7 })
    : normalizeTrainingSnapshot(db?.trainingSnapshot || {});
  return computeTrainingPower(summary, { leagueMode });
}

export function applyTrainingPowerToUnit(unit, power = null) {
  if (!unit) return unit;
  const p = power && typeof power === 'object' ? power : computeTrainingPower({});
  const baseStats = unit.baseStats ? { ...unit.baseStats } : { ...unit.stats };
  const nextStats = {
    hp: Math.max(10, Math.round(baseStats.hp * p.hpMult)),
    atk: Math.max(4, Math.round(baseStats.atk * p.atkMult)),
    def: Math.max(4, Math.round(baseStats.def * p.defMult)),
    spa: Math.max(4, Math.round(baseStats.spa * p.spaMult)),
    spdDef: Math.max(4, Math.round(baseStats.spdDef * p.spdDefMult)),
    spe: Math.max(4, Math.round(baseStats.spe * p.speMult))
  };
  return {
    ...unit,
    baseStats,
    stats: nextStats,
    maxHp: nextStats.hp,
    hp: unit.fainted ? 0 : nextStats.hp,
    trainingCritBonus: p.critBonus || 0,
    trainingDmgMult: p.dmgMult || 1.0,
    trainingPower: {
      powerRating: p.powerRating,
      workouts7d: p.workouts7d,
      volume7d: p.volume7d,
      hpBonusPct: p.hpBonusPct,
      atkBonusPct: p.atkBonusPct,
      speBonusPct: p.speBonusPct,
      prSurge: p.prSurge,
      leagueMode: p.leagueMode
    }
  };
}

export function compareTrainingPower(playerPower, foePower) {
  const a = playerPower || computeTrainingPower({});
  const b = foePower || computeTrainingPower({});

  const edgeFor = (va, vb, eps = 0.005) => {
    if (va - vb > eps) return 'player';
    if (vb - va > eps) return 'enemy';
    return 'even';
  };

  return {
    overall: edgeFor(a.powerRating, b.powerRating, 1),
    powerDelta: a.powerRating - b.powerRating,
    hp: edgeFor(a.hpMult, b.hpMult),
    atk: edgeFor(a.atkMult, b.atkMult),
    spd: edgeFor(a.speMult, b.speMult),
    workoutsDelta: a.workouts7d - b.workouts7d,
    volumeDelta: a.volume7d - b.volume7d,
    player: a,
    enemy: b
  };
}

/**
 * Builds the lightweight public 7-day training snapshot synced to Supabase Plaza.
 * NEVER includes raw exercise logs, notes, or private drafts.
 */
export function buildTrainingSnapshot(db = {}, { now = null, leagueMode = 'open', squad = null, level = 1 } = {}) {
  const effectiveNow = Number.isFinite(Number(now)) && Number(now) > 0
    ? Number(now)
    : (db?.trainingSnapshot?.updatedAt || db?.workoutLogs?.at?.(-1)?.timestamp || 0);
  const power = computePlayerTrainingPower(db, { now: effectiveNow || Date.now(), leagueMode });
  const partyUids = Array.isArray(db?.party) ? db.party.slice(0, 3) : [];
  const roster = Array.isArray(db?.roster) ? db.roster : [];
  const resolvedSquad = Array.isArray(squad) && squad.length
    ? squad.slice(0, 3).map(s => ({ speciesId: s.speciesId, level: Math.max(1, Math.floor(Number(s.level) || level)) }))
    : partyUids
      .map(uid => roster.find(r => r.uid === uid))
      .filter(Boolean)
      .map(r => ({ speciesId: r.speciesId, level: Math.max(1, Math.floor(Number(level) || 1)) }));

  if (!resolvedSquad.length) {
    resolvedSquad.push({ speciesId: 'mossby', level: Math.max(1, Math.floor(Number(level) || 1)) });
  }

  return {
    displayName: String(db?.trainerName || db?.trainer?.name || 'Trainer').slice(0, 24),
    trainerSpriteConfig: publicAppearance(db?.trainer?.appearance, db?.trainer),
    squad: resolvedSquad,
    workouts7d: power.workouts7d,
    volume7d: power.volume7d,
    tonnage7d: power.tonnage7d,
    sets7d: power.sets7d,
    cardioMinutes7d: power.cardioMinutes7d,
    splitCounts: { ...power.splitCounts },
    prevVolume7d: power.prevVolume7d,
    prSurge: power.prSurge,
    powerRating: power.powerRating,
    updatedAt: power.updatedAt,
    fitathlon: buildFitathlonSnapshot(db, now ?? Date.now())
  };
}
