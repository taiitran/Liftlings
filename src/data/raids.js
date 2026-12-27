import {
  SPECIES,
  createLiftlingInstance,
  getEvolvedSpeciesId
} from './creatures.js';
import { createBattleUnit } from '../battle/engine.js';

export const RAID_STRIKE_DAMAGE = 100;
export const RAID_BOSS_MAX_HP = 1200;

export const ROAMING_TITANS = [
  {
    id: 'mossback-colossus',
    name: 'Mossback Colossus',
    type: 'Leaf',
    speciesId: 'grovecrest',
    sprite: './20.png',
    title: 'Ancient Meadow Guardian',
    lore: 'A gentle giant whose mossy antlers bloom whenever the Guild logs steady sessions.',
    rewardSticker: 'raid-first-strike',
    rewardTitle: 'titan-striker'
  },
  {
    id: 'cinderhorn-titan',
    name: 'Cinderhorn Titan',
    type: 'Fire',
    speciesId: 'solram',
    sprite: './21.png',
    title: 'Hearthfire Ridge Wanderer',
    lore: 'Warm embers trail every hoofstep. Short visits and Full visits dim its mane equally.',
    rewardSticker: 'raid-first-strike',
    rewardTitle: 'titan-striker'
  },
  {
    id: 'tidecrest-leviathan',
    name: 'Tidecrest Leviathan',
    type: 'Water',
    speciesId: 'oceara',
    sprite: './22.png',
    title: 'Harbor Wave Keeper',
    lore: 'Circles the sunlit pier each tide, welcoming rested Trainers to a calm spar.',
    rewardSticker: 'raid-first-strike',
    rewardTitle: 'titan-striker'
  },
  {
    id: 'orchard-golem',
    name: 'Orchard Golem',
    type: 'Stone',
    speciesId: 'pebblord',
    sprite: './wild/pebblord.png',
    title: 'Terrace Stone Sentry',
    lore: 'Carved from smooth river cobbles and crowned with blossoms from Stonefruit Hill.',
    rewardSticker: 'raid-first-strike',
    rewardTitle: 'titan-striker'
  },
  {
    id: 'tempest-roc',
    name: 'Tempest Roc',
    type: 'Gale',
    speciesId: 'galewing',
    sprite: './wild/galewing.png',
    title: 'High-Cloud Glider',
    lore: 'Rides the weekly breeze across Grove Plaza, rewarding consistency over speed.',
    rewardSticker: 'raid-first-strike',
    rewardTitle: 'titan-striker'
  },
  {
    id: 'astral-monarch',
    name: 'Astral Monarch',
    type: 'Glow',
    speciesId: 'lumaspire',
    sprite: './wild/lumaspire.png',
    title: 'Starlit Pier Beacon',
    lore: 'Visits beneath the lantern festival sky to salute every Guild member who showed up.',
    rewardSticker: 'raid-first-strike',
    rewardTitle: 'titan-striker'
  }
];

export const PLAZA_TITLES = [
  { id: 'newcomer', label: 'Grove Newcomer', desc: 'Default Plaza title for every Trainer.' },
  { id: 'titan-striker', label: 'Titan Striker', desc: 'Land your first weekly Raid Strike.' },
  { id: 'guild-defender', label: 'Guild Defender', desc: 'Contribute 3 or more Raid Strikes.' },
  { id: 'plaza-friend', label: 'Plaza Friend', desc: 'Send a Cheer or emote in Grove Plaza.' }
];

export const PLAZA_EMOTES = [
  { id: 'wave', symbol: '👋', label: 'Wave', toast: 'waved hello!' },
  { id: 'cheer', symbol: '🎉', label: 'Cheer', toast: 'cheered you on!' },
  { id: 'flex', symbol: '💪', label: 'Flex', toast: 'showed steady form!' },
  { id: 'heart', symbol: '♥', label: 'Heart', toast: 'sent a cozy heart!' },
  { id: 'rest', symbol: '🍵', label: 'Rest Day', toast: 'is enjoying a rest day.' }
];

export function getPlazaTitleMeta(titleId) {
  return PLAZA_TITLES.find(t => t.id === titleId) || PLAZA_TITLES[0];
}

export function getEmoteMeta(emoteId) {
  return PLAZA_EMOTES.find(e => e.id === emoteId) || PLAZA_EMOTES[0];
}

/**
 * Computes a DST-stable ISO-8601 week key (`YYYY-Www`) using local calendar Y/M/D
 * converted to UTC noon so spring-forward/fall-back never shifts the week boundary.
 */
export function getIsoWeekKey(inputDate = new Date()) {
  const d = inputDate instanceof Date ? inputDate : new Date(inputDate);
  const utc = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), 12, 0, 0));
  const isoDay = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - isoDay);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1, 12, 0, 0));
  const weekNo = Math.ceil((((utc - yearStart) / 86400000) + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

/**
 * Deterministic Titan selection by ISO week key (matches supabase/schema.sql exactly).
 */
export function getWeeklyTitan(dateOrWeekKey = new Date()) {
  const weekKey = typeof dateOrWeekKey === 'string' && /^\d{4}-W\d{2}$/.test(dateOrWeekKey)
    ? dateOrWeekKey
    : getIsoWeekKey(dateOrWeekKey);
  const [yearStr, weekStr] = weekKey.split('-W');
  const idx = Math.abs(Number(weekStr) + Number(yearStr) * 53) % ROAMING_TITANS.length;
  return {
    weekKey,
    ...ROAMING_TITANS[idx],
    maxHp: RAID_BOSS_MAX_HP
  };
}

export function makeVisitFingerprint(kind, sessionKey, uniqueToken = '') {
  const cleanKind = String(kind || 'region').replace(/[^a-z0-9_-]/gi, '').slice(0, 16) || 'region';
  const cleanKey = String(sessionKey || 'visit').replace(/[^a-z0-9:_-]/gi, '').slice(0, 48) || 'visit';
  const cleanTok = String(uniqueToken || '').replace(/[^a-z0-9_-]/gi, '').slice(0, 40);
  return cleanTok ? `${cleanKind}:${cleanKey}:${cleanTok}` : `${cleanKind}:${cleanKey}`;
}

export function createSimulatedGuildFeed(titan, weekKey) {
  const baseTs = Date.now();
  const seed = Math.abs(Number(String(weekKey).slice(-2)) || 1);
  const names = ['Lin', 'Rowan', 'Koa', 'Sol', 'Fern', 'Mira'];
  const count = 3 + (seed % 3);
  const strikes = [];
  for (let i = 0; i < count; i++) {
    strikes.push({
      id: `preview-${weekKey}-${i}`,
      trainerName: names[(seed + i) % names.length],
      damage: RAID_STRIKE_DAMAGE,
      createdAt: baseTs - (i + 1) * 42 * 60 * 1000,
      simulated: true
    });
  }
  const usedHp = count * RAID_STRIKE_DAMAGE;
  return {
    weekKey,
    bossId: titan.id,
    bossName: titan.name,
    bossType: titan.type,
    maxHp: RAID_BOSS_MAX_HP,
    currentHp: Math.max(RAID_STRIKE_DAMAGE, RAID_BOSS_MAX_HP - usedHp),
    defeats: 0,
    strikes,
    simulated: true
  };
}

export function ensureLocalBossForWeek(localBoss, dateOrWeekKey = new Date()) {
  const titan = getWeeklyTitan(dateOrWeekKey);
  if (localBoss && localBoss.weekKey === titan.weekKey && Number.isFinite(localBoss.maxHp) && Number.isFinite(localBoss.currentHp)) {
    return {
      ...localBoss,
      bossId: titan.id,
      bossName: titan.name,
      bossType: titan.type,
      strikes: Array.isArray(localBoss.strikes) ? localBoss.strikes : []
    };
  }
  return createSimulatedGuildFeed(titan, titan.weekKey);
}

/**
 * Pure idempotent reducer applying a single flat-damage Raid Strike to a boss state.
 * Never double-counts a duplicate `visitFingerprint`.
 */
export function applyRaidStrikeToBoss(bossState, strike, { maxHp = RAID_BOSS_MAX_HP } = {}) {
  const current = ensureLocalBossForWeek(bossState, strike?.weekKey || new Date());
  const fp = String(strike?.visitFingerprint || '').trim();
  const seen = new Set((current.strikes || []).map(s => s.visitFingerprint).filter(Boolean));
  if (fp && seen.has(fp)) {
    return { applied: false, duplicate: true, defeated: false, damage: 0, boss: current };
  }

  const damage = RAID_STRIKE_DAMAGE; // Always equal regardless of weight/sets/mode!
  const nextHpRaw = current.currentHp - damage;
  const defeated = nextHpRaw <= 0;
  const nextBoss = {
    ...current,
    maxHp: current.maxHp || maxHp,
    currentHp: defeated ? (current.maxHp || maxHp) : nextHpRaw,
    defeats: (current.defeats || 0) + (defeated ? 1 : 0),
    strikes: [
      {
        id: strike?.id || `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        visitFingerprint: fp,
        trainerName: String(strike?.trainerName || 'Trainer').slice(0, 24),
        damage,
        createdAt: Number(strike?.createdAt) || Date.now(),
        simulated: false,
        pending: Boolean(strike?.pending)
      },
      ...(current.strikes || [])
    ].slice(0, 30)
  };

  return { applied: true, duplicate: false, defeated, damage, boss: nextBoss };
}

export function buildTitanPracticeTeam(titan, playerLevel = 1) {
  const lv = Math.max(1, Number(playerLevel) || 1);
  const safeSpeciesId = SPECIES[titan?.speciesId] ? titan.speciesId : 'grovecrest';
  const spId = getEvolvedSpeciesId(safeSpeciesId, lv);
  const inst = createLiftlingInstance({
    uid: `titan-${titan?.id || 'boss'}`,
    speciesId: spId,
    level: lv,
    nickname: titan?.name || 'Roaming Titan'
  });
  return {
    mode: 'arena',
    title: `${titan?.name || 'Titan'} (Practice Spar)`,
    subtitle: `${titan?.type || 'Leaf'} Titan · Earns Hearts (No workout XP)`,
    enemyTrainer: { name: titan?.name || 'Titan', role: 'Weekly World Boss', portrait: 'badge' },
    enemyTeam: [createBattleUnit(inst, lv, 'enemy')],
    healItemCap: 3,
    allowBefriend: false,
    allowRetreat: true,
    context: { isRaidPractice: true, titanId: titan?.id || '' }
  };
}
