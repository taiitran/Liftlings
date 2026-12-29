// Phase 6F: Versus Colosseum data, 5-round Gauntlet Boss Ladder, roguelike rewards,
// and Async Plaza Versus challengers with clean offline/solo Guild fallbacks.
// Pure module — zero DOM dependencies, zero ctx.getImageData().

import {
  SPECIES,
  createLiftlingInstance,
  getEvolvedSpeciesId,
  getStarterSpeciesId
} from './creatures.js';
import { createBattleUnit } from '../battle/engine.js';
import { publicAppearance } from './wardrobe.js';
import { isOnlineNow } from '../net/supabase.js';

export const GAUNTLET_TOTAL_ROUNDS = 5;

export const GAUNTLET_REWARDS = [
  {
    id: 'squad-rest',
    name: 'Squad Rest',
    badge: '+40% HP',
    desc: 'Restore +40% Max HP across your entire squad (lifts KO’d partners back up to 40% HP!).',
    accent: 'mint'
  },
  {
    id: 'attack-boost',
    name: 'Attack Boost',
    badge: '+15% ATK/SPA',
    desc: 'Boost every squad member’s ATK & SP.ATK by +15% for the rest of this Gauntlet run.',
    accent: 'crimson'
  },
  {
    id: 'bonus-item',
    name: 'Bonus Pack Item',
    badge: '+1 Dew & Tea',
    desc: 'Pack +1 Clover Dew and +1 Warm Tea into your Battle Pack for the next rounds.',
    accent: 'gold'
  }
];

const GAUNTLET_ROUNDS = [
  {
    round: 1,
    name: 'Scout Wren',
    role: 'Round 1 · Trail Scout',
    portrait: 'master',
    biome: 'grove',
    levelOffset: -1,
    baseSquad: ['dewkit', 'thornip'],
    tier: 'Rookie'
  },
  {
    round: 2,
    name: 'Runner Tavi',
    role: 'Round 2 · Tide Sprinter',
    portrait: 'rival',
    archetype: 'sprinter',
    biome: 'coast',
    levelOffset: 0,
    baseSquad: ['baskit', 'breezow'],
    tier: 'Steady'
  },
  {
    round: 3,
    name: 'Keeper Bryn',
    role: 'Round 3 · Dojo Guard',
    portrait: 'master',
    biome: 'dojo',
    levelOffset: 0,
    baseSquad: ['plumbit', 'thornip', 'dewkit'],
    tier: 'Veteran'
  },
  {
    round: 4,
    name: 'Veteran Cass',
    role: 'Round 4 · Shrine Warden',
    portrait: 'captain',
    biome: 'shrine',
    levelOffset: 0,
    baseSquad: ['breezow', 'lumashell', 'baskit'],
    tier: 'Elite'
  }
];

export function pickGauntletBoss(db = {}, { variant = null } = {}) {
  const clears = Number(db?.colosseum?.gauntletClears || 0);
  const pick = variant || (clears % 3 === 1 ? 'rowan' : clears % 3 === 2 ? 'captain' : 'rival');
  const rivalName = db?.rival?.name || 'Koa';

  if (pick === 'rowan') {
    return {
      key: 'rowan',
      name: 'Master Rowan',
      role: 'Boss 5/5 · Bramble Dojo Master',
      portrait: 'master',
      appearance: null,
      archetype: null,
      biome: 'dojo',
      levelOffset: 1,
      baseSquad: ['thornip', 'plumbit', 'lumashell'],
      tier: 'Boss'
    };
  }
  if (pick === 'captain') {
    return {
      key: 'captain',
      name: 'Captain Ilex',
      role: 'Boss 5/5 · Harbor Watch Champion',
      portrait: 'captain',
      appearance: null,
      archetype: null,
      biome: 'coast',
      levelOffset: 1,
      baseSquad: ['ripplet', 'breezow', 'lumashell'],
      tier: 'Boss'
    };
  }
  // Default: player's customized Rival using their exact Mana Seed look!
  const rivalPet = (db?.pet === 0 ? 1 : db?.pet === 1 ? 2 : 0);
  const rivalAce = getStarterSpeciesId(rivalPet, 0);
  return {
    key: 'rival',
    name: `Rival ${rivalName}`,
    role: 'Boss 5/5 · Colosseum Rival',
    portrait: 'rival',
    appearance: db?.rival?.appearance || null,
    archetype: db?.rival?.archetype || 'sprinter',
    biome: 'shrine',
    levelOffset: 1,
    baseSquad: [rivalAce, 'breezow', 'plumbit'],
    tier: 'Boss'
  };
}

export function getGauntletLadderPreview(db = {}, { bossVariant = null } = {}) {
  const boss = pickGauntletBoss(db, { variant: bossVariant });
  return [
    ...GAUNTLET_ROUNDS.map(r => ({ ...r, isBoss: false })),
    { round: GAUNTLET_TOTAL_ROUNDS, ...boss, isBoss: true }
  ];
}

function makeScaledUnit(speciesBaseId, level, uidPrefix, idx, side = 'enemy') {
  const lv = Math.max(1, Math.floor(Number(level) || 1));
  const safeBase = SPECIES[speciesBaseId] ? speciesBaseId : 'mossby';
  const evolved = getEvolvedSpeciesId(safeBase, lv);
  const inst = createLiftlingInstance({
    uid: `${uidPrefix}-${idx}-${evolved}`,
    speciesId: evolved,
    level: lv
  });
  return createBattleUnit(inst, lv, side);
}

export function clonePlayerTeamForRun(baseTeam = [], boostPct = 0) {
  const mult = 1 + Math.max(0, Number(boostPct) || 0) / 100;
  return (baseTeam || []).map(u => {
    const baseAtk = u.baseAtk ?? u.stats.atk;
    const baseSpa = u.baseSpa ?? u.stats.spa;
    return {
      ...u,
      baseAtk,
      baseSpa,
      stats: {
        ...u.stats,
        atk: Math.max(1, Math.round(baseAtk * mult)),
        spa: Math.max(1, Math.round(baseSpa * mult))
      },
      pp: { ...u.pp },
      stages: { atk: 0, def: 0, spa: 0, spdDef: 0, spe: 0 },
      status: null,
      statusTurns: 0,
      fainted: !!u.fainted || u.hp <= 0,
      types: u.types.slice(),
      moves: u.moves.slice()
    };
  });
}

export function createGauntletRun({
  playerTeam = [],
  playerLevel = 1,
  db = {},
  bossVariant = null,
  startRound = 1
} = {}) {
  const safeStart = Math.max(1, Math.min(GAUNTLET_TOTAL_ROUNDS, Math.floor(Number(startRound) || 1)));
  return {
    kind: 'gauntlet',
    round: safeStart,
    totalRounds: GAUNTLET_TOTAL_ROUNDS,
    playerLevel: Math.max(1, Math.floor(Number(playerLevel) || 1)),
    attackBoostPct: 0,
    rewardsChosen: [],
    bossVariant,
    bossInfo: pickGauntletBoss(db, { variant: bossVariant }),
    squad: clonePlayerTeamForRun(playerTeam, 0),
    cleared: false,
    failed: false
  };
}

export function applyGauntletReward(runState, rewardId) {
  if (!runState) return { ok: false, reward: null };
  const reward = GAUNTLET_REWARDS.find(r => r.id === rewardId);
  if (!reward) return { ok: false, reward: null };

  const grantItems = [];
  if (rewardId === 'squad-rest') {
    for (const u of runState.squad || []) {
      const heal = Math.max(1, Math.round(u.maxHp * 0.4));
      if (u.fainted || u.hp <= 0) {
        u.hp = Math.min(u.maxHp, heal);
        u.fainted = false;
      } else {
        u.hp = Math.min(u.maxHp, u.hp + heal);
      }
      u.status = null;
      u.statusTurns = 0;
    }
  } else if (rewardId === 'attack-boost') {
    runState.attackBoostPct = (runState.attackBoostPct || 0) + 15;
    runState.squad = clonePlayerTeamForRun(runState.squad, runState.attackBoostPct);
  } else if (rewardId === 'bonus-item') {
    grantItems.push({ id: 'cloverDew', qty: 1 }, { id: 'warmTea', qty: 1 });
  }

  runState.rewardsChosen = [...(runState.rewardsChosen || []), rewardId];
  return { ok: true, reward, grantItems };
}

export function syncRunSquadFromBattle(runState, battleState) {
  if (!runState || !battleState) return;
  const byUid = new Map((battleState.playerTeam || []).map(u => [u.uid, u]));
  for (const u of runState.squad || []) {
    const post = byUid.get(u.uid);
    if (!post) continue;
    u.hp = Math.max(0, Math.min(u.maxHp, post.hp));
    u.fainted = !!post.fainted || u.hp <= 0;
    u.pp = { ...post.pp };
    u.status = null;
    u.statusTurns = 0;
    u.stages = { atk: 0, def: 0, spa: 0, spdDef: 0, spe: 0 };
  }
}

export function buildGauntletRoundConfig(runState, db = {}) {
  const round = Math.max(1, Math.min(GAUNTLET_TOTAL_ROUNDS, Number(runState?.round) || 1));
  const isBoss = round === GAUNTLET_TOTAL_ROUNDS;
  const spec = isBoss
    ? (runState?.bossInfo || pickGauntletBoss(db, { variant: runState?.bossVariant }))
    : GAUNTLET_ROUNDS[round - 1];
  const lv = Math.max(1, Math.floor((runState?.playerLevel || 1) + (spec.levelOffset || 0)));

  const enemyTeam = spec.baseSquad.map((baseId, idx) => {
    const uLv = idx === spec.baseSquad.length - 1 ? lv : Math.max(1, lv - (isBoss ? 0 : 1));
    return makeScaledUnit(baseId, uLv, `col-g${round}`, idx, 'enemy');
  });

  // Ensure at least one healthy player unit starts the round
  const squad = clonePlayerTeamForRun(runState?.squad || [], runState?.attackBoostPct || 0);
  const firstAliveIdx = Math.max(0, squad.findIndex(u => !u.fainted && u.hp > 0));
  if (firstAliveIdx > 0) {
    const [lead] = squad.splice(firstAliveIdx, 1);
    squad.unshift(lead);
  }

  return {
    mode: 'colosseum',
    title: isBoss ? `Boss · ${spec.name}` : `Gauntlet ${round}/${GAUNTLET_TOTAL_ROUNDS}`,
    subtitle: spec.role,
    playerTeam: squad,
    enemyTeam,
    enemyTrainer: {
      name: spec.name,
      role: spec.role,
      portrait: spec.portrait || 'master',
      appearance: spec.appearance || null,
      archetype: spec.archetype || null
    },
    healItemCap: isBoss ? 3 : 2,
    allowBefriend: false,
    allowRetreat: true,
    context: {
      colosseumKind: 'gauntlet',
      round,
      totalRounds: GAUNTLET_TOTAL_ROUNDS,
      isBoss,
      biome: spec.biome || 'shrine',
      attackBoostPct: runState?.attackBoostPct || 0
    }
  };
}

// === Async Plaza Versus ===

function complementarySpecies(leadId = 'mossby') {
  const lead = SPECIES[leadId] || SPECIES.mossby;
  const primary = lead.types?.[0] || 'Leaf';
  const poolByType = {
    Leaf: ['baskit', 'dewkit'],
    Fire: ['dewkit', 'breezow'],
    Water: ['thornip', 'plumbit'],
    Stone: ['breezow', 'lumashell'],
    Gale: ['plumbit', 'baskit'],
    Glow: ['thornip', 'dewkit']
  };
  return [lead.id, ...(poolByType[primary] || ['baskit', 'dewkit'])];
}

export function createFallbackVersusChallengers(db = {}, playerLevel = 1) {
  const lv = Math.max(1, Math.floor(Number(playerLevel) || 1));
  const rivalName = db?.rival?.name || 'Koa';
  const rivalPet = (db?.pet === 0 ? 1 : db?.pet === 1 ? 2 : 0);
  const rivalLead = getEvolvedSpeciesId(getStarterSpeciesId(rivalPet, 0), lv);
  const rivalSquad = [
    rivalLead,
    getEvolvedSpeciesId('breezow', lv),
    getEvolvedSpeciesId('plumbit', Math.max(1, lv - 1))
  ];

  return [
    {
      id: 'guild-rival',
      source: 'guild',
      trainerName: `Rival ${rivalName}`,
      trainerRank: 'Sparring Rival',
      plazaTitle: 'Guild Challenger',
      portrait: 'rival',
      appearance: db?.rival?.appearance || null,
      archetype: db?.rival?.archetype || 'sprinter',
      tier: 'Balanced',
      badgeCount: Math.max(1, Object.keys(db?.badges || {}).length),
      totalVisits: lv,
      biome: 'grove',
      squad: rivalSquad.map((spId, idx) => ({ speciesId: spId, level: Math.max(1, lv - (idx === 2 ? 1 : 0)) }))
    },
    {
      id: 'guild-rowan',
      source: 'guild',
      trainerName: 'Master Rowan',
      trainerRank: 'Dojo Master',
      plazaTitle: 'Bramble Pass',
      portrait: 'master',
      appearance: null,
      archetype: null,
      tier: 'Tough',
      badgeCount: 6,
      totalVisits: lv + 6,
      biome: 'dojo',
      squad: [
        { speciesId: getEvolvedSpeciesId('thornip', lv), level: lv },
        { speciesId: getEvolvedSpeciesId('plumbit', lv), level: lv },
        { speciesId: getEvolvedSpeciesId('lumashell', lv), level: lv }
      ]
    },
    {
      id: 'guild-captain',
      source: 'guild',
      trainerName: 'Captain Ilex',
      trainerRank: 'Harbor Captain',
      plazaTitle: 'Lantern Watch',
      portrait: 'captain',
      appearance: null,
      archetype: null,
      tier: 'Expert',
      badgeCount: 9,
      totalVisits: lv + 12,
      biome: 'coast',
      squad: [
        { speciesId: getEvolvedSpeciesId('ripplet', lv), level: lv },
        { speciesId: getEvolvedSpeciesId('breezow', lv), level: lv },
        { speciesId: getEvolvedSpeciesId('baskit', lv), level: Math.max(1, lv + 1) }
      ]
    },
    {
      id: 'guild-wren',
      source: 'guild',
      trainerName: 'Scout Wren',
      trainerRank: 'Trail Scout',
      plazaTitle: 'Daisy Lake',
      portrait: 'master',
      appearance: null,
      archetype: null,
      tier: 'Warm-Up',
      badgeCount: 2,
      totalVisits: Math.max(1, lv - 1),
      biome: 'grove',
      squad: [
        { speciesId: getEvolvedSpeciesId('dewkit', Math.max(1, lv - 1)), level: Math.max(1, lv - 1) },
        { speciesId: getEvolvedSpeciesId('thornip', Math.max(1, lv - 1)), level: Math.max(1, lv - 1) }
      ]
    }
  ];
}

export function mapPlazaProfileToChallenger(row = {}, playerLevel = 1) {
  const lv = Math.max(1, Math.floor(Number(playerLevel) || 1));
  const rawLead = typeof row.lead_species_id === 'string' && SPECIES[row.lead_species_id]
    ? row.lead_species_id
    : 'mossby';
  const trio = complementarySpecies(rawLead);
  const badgeCount = Number.isFinite(Number(row.badge_count)) ? Number(row.badge_count) : 0;
  const tier = badgeCount >= 6 ? 'Expert' : badgeCount >= 3 ? 'Tough' : 'Balanced';
  const diffLv = tier === 'Expert' ? lv : Math.max(1, lv);

  return {
    id: `plaza-${String(row.user_id || 'peer')}`,
    source: 'plaza',
    trainerName: String(row.trainer_name || 'Plaza Trainer').slice(0, 24),
    trainerRank: String(row.trainer_rank || 'Rookie').slice(0, 32),
    plazaTitle: String(row.plaza_title || 'Grove Newcomer').slice(0, 32),
    portrait: 'trainer',
    appearance: row.appearance ? publicAppearance(row.appearance) : null,
    archetype: 'sprinter',
    tier,
    badgeCount,
    totalVisits: Number.isFinite(Number(row.total_visits)) ? Number(row.total_visits) : 0,
    biome: 'shrine',
    squad: trio.map((spId, idx) => ({
      speciesId: idx === 0 ? rawLead : getEvolvedSpeciesId(spId, diffLv),
      level: Math.max(1, diffLv - (idx === 2 ? 1 : 0))
    }))
  };
}

export async function fetchPlazaChallengers({
  client = null,
  currentUserId = null,
  db = {},
  playerLevel = 1,
  limit = 6,
  online = isOnlineNow()
} = {}) {
  const live = [];
  let source = 'fallback';
  let error = null;

  if (client && online && typeof client.from === 'function') {
    try {
      let query = client
        .from('profiles')
        .select('user_id, trainer_name, trainer_rank, plaza_title, lead_species_id, lead_stage, appearance, badge_count, total_visits')
        .limit(limit);
      if (currentUserId) query = query.neq('user_id', currentUserId);
      const { data, error: qErr } = await query;
      if (qErr) {
        error = qErr.message;
      } else if (Array.isArray(data)) {
        for (const row of data) {
          if (currentUserId && row?.user_id === currentUserId) continue;
          live.push(mapPlazaProfileToChallenger(row, playerLevel));
        }
        if (live.length > 0) source = live.length >= 3 ? 'plaza' : 'mixed';
      }
    } catch (err) {
      error = err?.message || 'Unable to load Plaza squads.';
    }
  }

  const fallbacks = createFallbackVersusChallengers(db, playerLevel);
  const challengers = live.slice();
  if (challengers.length < 3) {
    for (const fb of fallbacks) {
      if (challengers.length >= 4) break;
      challengers.push(fb);
    }
  }

  return {
    challengers,
    liveCount: live.length,
    source,
    error
  };
}

export function buildVersusBattleConfig(challenger, playerLevel = 1, { matchSquadCount = null } = {}) {
  const c = challenger || createFallbackVersusChallengers({}, playerLevel)[0];
  let squadSpec = Array.isArray(c.squad) && c.squad.length ? c.squad.slice() : [{ speciesId: 'mossby', level: playerLevel }];
  if (matchSquadCount && matchSquadCount >= 1) {
    squadSpec = squadSpec.slice(0, Math.max(1, Math.min(3, matchSquadCount)));
  }
  const enemyTeam = squadSpec.map((entry, idx) =>
    makeScaledUnit(entry.speciesId, entry.level || playerLevel, `col-vs-${c.id}`, idx, 'enemy')
  );

  return {
    mode: 'colosseum',
    title: `Versus · ${c.trainerName}`,
    subtitle: `${c.source === 'plaza' ? 'Async Plaza' : 'Guild Challenger'} · ${c.tier}`,
    enemyTeam,
    enemyTrainer: {
      name: c.trainerName,
      role: c.trainerRank || 'Colosseum Challenger',
      portrait: c.portrait || 'rival',
      appearance: c.appearance || null,
      archetype: c.archetype || null
    },
    healItemCap: 3,
    allowBefriend: false,
    allowRetreat: true,
    context: {
      colosseumKind: 'versus',
      challengerId: c.id,
      challengerName: c.trainerName,
      challengerSource: c.source,
      biome: c.biome || 'shrine'
    }
  };
}
