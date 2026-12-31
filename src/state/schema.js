import { gearFor } from '../data/wardrobe.js';
import { restoreWardrobe } from './wardrobe.js';
import { sanitizeFitathlon } from './fitathlon.js';
import { DEFAULT_REGION_ID, getRegionById } from '../data/plans/index.js';
import { validateCartridge } from '../data/plans/cartridge.js';
import { createStory, hydrateStory, sanitizeRival, sanitizeTrainer } from './campaign.js';
import { hasSaveProgress } from './guild.js';
import { HUB_SPAWN, SPAWN_HUB, INTERIOR_SPAWN, WORKOUT_LAB, MULTIPLAYER_LOBBY, STORY_MAPS, MAP_COLS, MAP_ROWS } from '../world/maps.js';
import { sanitizeLiftlingCondition } from './liftlingCondition.js';
import { sanitizeControlMode } from '../world/controls.js';
import {
  CAMP_DECOR,
  MANUALS,
  MOVES,
  SPECIES,
  STICKERS,
  createLiftlingInstance,
  getEvolvedSpeciesId,
  getStarterSpeciesId,
  getUnlockedMovesForLevel
} from '../data/creatures.js';

import {
  PLAZA_TITLES,
  RAID_BOSS_MAX_HP,
  RAID_STRIKE_DAMAGE,
  ensureLocalBossForWeek
} from '../data/raids.js';
import {
  sanitizeActiveWorkoutProgram,
  sanitizeVersusRecords,
  sanitizeWorkoutLogs,
  sanitizeWorkoutRoutines,
  summarizeRollingWindow
} from '../training/workoutLog.js';

export const SAVE_KEY = 'liftlings.v1';
export const SAVE_SCHEMA_VERSION = 17;

export const VALID_DIRS = ['up', 'down', 'left', 'right'];
export const VALID_MAPS = [SPAWN_HUB, ...STORY_MAPS, WORKOUT_LAB, MULTIPLAYER_LOBBY];
export const BADGE_TIERS = ['bronze', 'silver', 'gold', 'starlight'];

export function tierForCycleCount(cycles = 0) {
  const idx = Math.max(0, Math.min(BADGE_TIERS.length - 1, Math.floor(Number(cycles) || 0)));
  return BADGE_TIERS[idx];
}

export const sanitizeTrainerName = name => sanitizeTrainer(null, name).name;

export function createDefaultOverworldPos() {
  return {
    [SPAWN_HUB]: { ...HUB_SPAWN },
    'grove-camp': { x: 7, y: 5, dir: 'down' },
    island: { x: 7, y: 7, dir: 'up' },
    'grove-plaza': { x: 7, y: 8, dir: 'up' },
    [WORKOUT_LAB]: { ...INTERIOR_SPAWN },
    [MULTIPLAYER_LOBBY]: { ...INTERIOR_SPAWN }
  };
}

function sanitizePosEntry(entry, fallback) {
  if (!entry || typeof entry !== 'object') return { ...fallback };
  const x = Number.isInteger(entry.x) && entry.x >= 0 && entry.x <= 31 ? entry.x : fallback.x;
  const y = Number.isInteger(entry.y) && entry.y >= 0 && entry.y <= 31 ? entry.y : fallback.y;
  const dir = VALID_DIRS.includes(entry.dir) ? entry.dir : fallback.dir;
  return { x, y, dir };
}

function sanitizeOverworldPos(rawPos) {
  const defaults = createDefaultOverworldPos();
  if (!rawPos || typeof rawPos !== 'object' || Array.isArray(rawPos)) return defaults;
  return Object.fromEntries(VALID_MAPS.map(id => [id, sanitizePosEntry(rawPos[id], defaults[id])]));
}

function sanitizeStoryLocation(location) {
  if (!STORY_MAPS.includes(location?.mapId)
    || !Number.isInteger(location.x) || location.x < 0 || location.x >= MAP_COLS
    || !Number.isInteger(location.y) || location.y < 0 || location.y >= MAP_ROWS) return null;
  return {
    mapId: location.mapId, x: location.x, y: location.y,
    facing: VALID_DIRS.includes(location.facing) ? location.facing : 'down'
  };
}

function migrateStoryLocation(raw, migrated) {
  if ((raw.schemaVersion || 1) >= 15) return sanitizeStoryLocation(raw.lastStoryLocation);
  const mapId = STORY_MAPS.includes(raw.activeMap) ? raw.activeMap
    : raw.seenStoryBeats?.['grove-welcome'] ? 'grove-camp' : null;
  if (!mapId) return null;
  const { x, y, dir } = migrated.overworldPos[mapId];
  return sanitizeStoryLocation({ mapId, x, y, facing: dir });
}

export function createDefaultColosseumState() {
  return {
    bestStreak: 0,
    colosseumWins: 0,
    gauntletClears: 0,
    versusWins: 0,
    trophyEarned: false
  };
}

function sanitizeColosseumState(rawCol, rawRoot = {}) {
  const defaults = createDefaultColosseumState();
  const src = rawCol && typeof rawCol === 'object' && !Array.isArray(rawCol) ? rawCol : {};
  const bestStreak = Math.min(5, sanitizeNonNegInt(src.bestStreak ?? rawRoot?.bestStreak, defaults.bestStreak));
  const colosseumWins = sanitizeNonNegInt(src.colosseumWins ?? rawRoot?.colosseumWins, defaults.colosseumWins);
  const gauntletClears = sanitizeNonNegInt(src.gauntletClears, defaults.gauntletClears);
  const versusWins = sanitizeNonNegInt(src.versusWins, defaults.versusWins);
  return {
    bestStreak,
    colosseumWins: Math.max(colosseumWins, gauntletClears + versusWins),
    gauntletClears,
    versusWins,
    trophyEarned: !!(src.trophyEarned || gauntletClears > 0)
  };
}

export function createDefaultRaidState() {
  return {
    pendingStrikes: [],
    submittedFingerprints: [],
    strikesByWeek: {},
    localBoss: null,
    practiceWins: 0
  };
}

function sanitizeRaidState(rawRaid) {
  const defaults = createDefaultRaidState();
  if (!rawRaid || typeof rawRaid !== 'object' || Array.isArray(rawRaid)) return defaults;
  const pendingStrikes = Array.isArray(rawRaid.pendingStrikes)
    ? rawRaid.pendingStrikes
      .filter(s => s && typeof s === 'object' && /^\d{4}-W\d{2}$/.test(String(s.weekKey || '')) && typeof s.visitFingerprint === 'string' && s.visitFingerprint.trim().length >= 4)
      .map(s => ({
        weekKey: String(s.weekKey),
        visitFingerprint: String(s.visitFingerprint).trim().slice(0, 120),
        sessionKind: String(s.sessionKind || 'region').slice(0, 16),
        label: String(s.label || 'Workout Visit').slice(0, 48),
        damage: RAID_STRIKE_DAMAGE,
        createdAt: Number.isFinite(Number(s.createdAt)) && Number(s.createdAt) > 0 ? Number(s.createdAt) : Date.now()
      }))
      .slice(-100)
    : [];
  const submittedFingerprints = Array.isArray(rawRaid.submittedFingerprints)
    ? [...new Set(rawRaid.submittedFingerprints.filter(fp => typeof fp === 'string' && fp.trim()).map(fp => fp.trim().slice(0, 120)))].slice(-200)
    : [];
  const strikesByWeek = {};
  if (rawRaid.strikesByWeek && typeof rawRaid.strikesByWeek === 'object' && !Array.isArray(rawRaid.strikesByWeek)) {
    for (const [wk, cnt] of Object.entries(rawRaid.strikesByWeek)) {
      if (/^\d{4}-W\d{2}$/.test(wk)) strikesByWeek[wk] = sanitizeNonNegInt(cnt, 0);
    }
  }
  let localBoss = null;
  if (rawRaid.localBoss && typeof rawRaid.localBoss === 'object' && !Array.isArray(rawRaid.localBoss) && /^\d{4}-W\d{2}$/.test(String(rawRaid.localBoss.weekKey || ''))) {
    const oldBoss = rawRaid.localBoss;
    const base = ensureLocalBossForWeek(null, oldBoss.weekKey);
    const maxHp = sanitizeNonNegInt(oldBoss.maxHp, RAID_BOSS_MAX_HP) || RAID_BOSS_MAX_HP;
    const strikes = Array.isArray(oldBoss.strikes) ? oldBoss.strikes
      .filter(strike => strike && strike.simulated !== true)
      .slice(0, 30)
      .map(({ simulated, ...strike }) => strike) : [];
    // Legacy local bosses started partly damaged by invented strikes. Rebuild from real visits.
    const legacyLocal = oldBoss.simulated === true;
    const realDamage = Math.max(strikes.length, strikesByWeek[base.weekKey] || 0) * RAID_STRIKE_DAMAGE;
    localBoss = {
      ...base,
      maxHp,
      currentHp: legacyLocal ? maxHp - realDamage % maxHp
        : Math.min(maxHp, sanitizeNonNegInt(oldBoss.currentHp, maxHp)),
      defeats: legacyLocal ? Math.floor(realDamage / maxHp) : sanitizeNonNegInt(oldBoss.defeats, 0),
      strikes,
      source: oldBoss.source === 'guild' || oldBoss.simulated === false ? 'guild' : 'local'
    };
  }
  return {
    pendingStrikes,
    submittedFingerprints,
    strikesByWeek,
    localBoss,
    practiceWins: sanitizeNonNegInt(rawRaid.practiceWins, 0)
  };
}

function sanitizeTitles(rawPlazaTitle, rawUnlocked) {
  const validIds = new Set(PLAZA_TITLES.map(t => t.id));
  const unlockedTitles = Array.isArray(rawUnlocked)
    ? [...new Set(['newcomer', ...rawUnlocked.filter(id => validIds.has(id))])]
    : ['newcomer'];
  const plazaTitle = validIds.has(rawPlazaTitle) && unlockedTitles.includes(rawPlazaTitle)
    ? rawPlazaTitle
    : 'newcomer';
  return { plazaTitle, unlockedTitles };
}

function sanitizeSeenStoryBeats(rawBeats) {
  const out = {};
  if (!rawBeats || typeof rawBeats !== 'object' || Array.isArray(rawBeats)) return out;
  for (const [k, v] of Object.entries(rawBeats)) {
    if (!k) continue;
    out[k] = Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : (v ? 1 : 0);
    if (!out[k]) delete out[k];
  }
  return out;
}

function sanitizeBadges(rawBadges) {
  const out = {};
  if (!rawBadges || typeof rawBadges !== 'object' || Array.isArray(rawBadges)) return out;
  for (const [regionId, regionMap] of Object.entries(rawBadges)) {
    if (!regionId || !regionMap || typeof regionMap !== 'object' || Array.isArray(regionMap)) continue;
    const cleaned = {};
    for (const [badgeId, rec] of Object.entries(regionMap)) {
      if (!badgeId || !rec || typeof rec !== 'object') continue;
      const tier = BADGE_TIERS.includes(rec.tier) ? rec.tier : 'bronze';
      cleaned[badgeId] = {
        id: String(rec.id || badgeId),
        name: String(rec.name || badgeId),
        island: String(rec.island || ''),
        master: String(rec.master || ''),
        week: Number.isInteger(rec.week) && rec.week >= 1 ? rec.week : 1,
        tier,
        cycles: Number.isInteger(rec.cycles) && rec.cycles >= 1 ? rec.cycles : (BADGE_TIERS.indexOf(tier) + 1),
        earnedAt: Number.isFinite(Number(rec.earnedAt)) && Number(rec.earnedAt) > 0 ? Number(rec.earnedAt) : Date.now()
      };
    }
    if (Object.keys(cleaned).length) out[regionId] = cleaned;
  }
  return out;
}

function isClearedForLogs(logs, weekData, weeklyGoal) {
  if (!weekData || !logs || typeof logs !== 'object') return false;
  const wIdx = weekData.week - 1;
  const core = (weeklyGoal || []).filter(sid => weekData.sessions.some(s => s.id === sid));
  const required = core.length ? core : weekData.sessions.filter(s => !s.optional).map(s => s.id);
  return required.length > 0 && required.every(sid => !!logs[wIdx + sid]);
}

function backfillBadgesFromSave(save) {
  const badges = sanitizeBadges(save.badges);
  const customRegions = Array.isArray(save.customRegions) ? save.customRegions : [];
  const pastCyclesByRegion = {};
  const pastLatestByRegion = {};

  for (const p of (save.past || [])) {
    const rid = p?.regionId || DEFAULT_REGION_ID;
    pastCyclesByRegion[rid] = (pastCyclesByRegion[rid] || 0) + 1;
    const t = Number(p?.completedAt) || Math.max(0, ...Object.values(p?.logs || {}).map(v => Number(v?.time) || 0));
    if (t > (pastLatestByRegion[rid] || 0)) pastLatestByRegion[rid] = t;
    const region = getRegionById(rid, customRegions);
    if (!region) continue;
    for (let i = 0; i < region.weeks.length; i++) {
      const wk = region.weeks[i];
      const b = region.badges?.[i];
      if (!b || !isClearedForLogs(p?.logs, wk, region.weeklyGoal)) continue;
      const tier = tierForCycleCount(pastCyclesByRegion[rid] - 1);
      const earnedAt = Math.max(0, ...region.weeklyGoal.map(sid => Number(p?.logs?.[i + sid]?.time) || 0)) || t || Date.now();
      badges[rid] ??= {};
      const existing = badges[rid][b.id];
      if (!existing || BADGE_TIERS.indexOf(tier) > BADGE_TIERS.indexOf(existing.tier)) {
        badges[rid][b.id] = {
          id: b.id,
          name: b.name,
          island: b.island || '',
          master: b.master || '',
          week: b.week || i + 1,
          tier,
          cycles: pastCyclesByRegion[rid],
          earnedAt
        };
      }
    }
  }

  const checkRegionLogs = (rid, logs) => {
    const region = getRegionById(rid, customRegions);
    if (!region || !logs) return;
    const cycleNum = pastCyclesByRegion[rid] || 0;
    const tier = tierForCycleCount(cycleNum);
    for (let i = 0; i < region.weeks.length; i++) {
      const wk = region.weeks[i];
      const b = region.badges?.[i];
      if (!b || !isClearedForLogs(logs, wk, region.weeklyGoal)) continue;
      const times = (region.weeklyGoal || []).map(sid => Number(logs[i + sid]?.time) || 0).filter(Boolean);
      const earnedAt = times.length ? Math.max(...times) : Date.now();
      badges[rid] ??= {};
      const existing = badges[rid][b.id];
      if (!existing || BADGE_TIERS.indexOf(tier) > BADGE_TIERS.indexOf(existing.tier)) {
        badges[rid][b.id] = {
          id: b.id,
          name: b.name,
          island: b.island || '',
          master: b.master || '',
          week: b.week || i + 1,
          tier,
          cycles: cycleNum + 1,
          earnedAt
        };
      }
    }
  };

  checkRegionLogs(save.activeRegionId || DEFAULT_REGION_ID, save.logs);
  for (const [rid, rp] of Object.entries(save.regionProgress || {})) {
    checkRegionLogs(rid, rp?.logs);
  }
  return badges;
}

export function isValidISODate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function createDefaultInventory() {
  return {
    cloverDew: 2,
    warmTea: 1,
    groveTreat: 3,
    manuals: []
  };
}

function sanitizeNonNegInt(v, fallback = 0) {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.floor(n);
}

function sanitizeInventory(rawInv, isPreV4 = false) {
  if (!rawInv || typeof rawInv !== 'object' || Array.isArray(rawInv)) {
    return createDefaultInventory();
  }
  const defaults = createDefaultInventory();
  const validManualIds = new Set(MANUALS.map(m => m.id));
  const manuals = Array.isArray(rawInv.manuals)
    ? [...new Set(rawInv.manuals.filter(id => validManualIds.has(id)))]
    : [];
  return {
    cloverDew: rawInv.cloverDew != null ? sanitizeNonNegInt(rawInv.cloverDew, defaults.cloverDew) : (isPreV4 ? defaults.cloverDew : 0),
    warmTea: rawInv.warmTea != null ? sanitizeNonNegInt(rawInv.warmTea, defaults.warmTea) : (isPreV4 ? defaults.warmTea : 0),
    groveTreat: rawInv.groveTreat != null ? sanitizeNonNegInt(rawInv.groveTreat, defaults.groveTreat) : (isPreV4 ? defaults.groveTreat : 0),
    manuals
  };
}

function sanitizeCampDecor(rawDecor) {
  const validIds = new Set(CAMP_DECOR.map(d => d.id));
  if (!rawDecor || typeof rawDecor !== 'object' || Array.isArray(rawDecor)) {
    return { owned: [], placed: [] };
  }
  const owned = Array.isArray(rawDecor.owned)
    ? [...new Set(rawDecor.owned.filter(id => validIds.has(id)))]
    : [];
  const placed = Array.isArray(rawDecor.placed)
    ? [...new Set(rawDecor.placed.filter(id => owned.includes(id)))]
    : [];
  return { owned, placed };
}

function sanitizeStickers(rawStickers) {
  const validIds = new Set(STICKERS.map(s => s.id));
  if (!Array.isArray(rawStickers)) return [];
  return [...new Set(rawStickers.filter(id => validIds.has(id)))];
}

function countVisitsFromSave(s) {
  const activeCount = Object.keys(s.logs || {}).length;
  const pastCount = (s.past || []).reduce((n, p) => n + Object.keys(p?.logs || {}).length, 0);
  const storedRegionCount = Object.values(s.regionProgress || {}).reduce((n, p) => n + Object.keys(p?.logs || {}).length, 0);
  const frontierVisits = (s.frontierLogs || []).length;
  return activeCount + pastCount + storedRegionCount + frontierVisits;
}

function sanitizeRosterEntry(entry, level) {
  if (!entry || typeof entry !== 'object' || !entry.uid || !entry.speciesId) return null;
  const sp = SPECIES[entry.speciesId];
  if (!sp) return null;
  const unlockedFromRaw = Array.isArray(entry.unlockedMoves)
    ? entry.unlockedMoves.filter(id => !!MOVES[id])
    : [];
  const unlockedFromLevel = getUnlockedMovesForLevel(sp.id, level);
  const unlocked = [...new Set([...unlockedFromLevel, ...unlockedFromRaw])];
  if (!unlocked.length) unlocked.push('clover-tap');

  const rawActive = Array.isArray(entry.activeMoves)
    ? [...new Set(entry.activeMoves.filter(id => !!MOVES[id] && unlocked.includes(id)))]
    : [];
  const activeMoves = rawActive.slice(0, 4);
  if (!activeMoves.length) activeMoves.push(...unlocked.slice(-4));

  const nickname = String(entry.nickname || sp.name).replace(/\s+/g, ' ').trim().slice(0, 18) || sp.name;
  return {
    uid: String(entry.uid),
    speciesId: sp.id,
    nickname,
    accessory: gearFor('partner', entry.accessory),
    accessoryEditedAt: Number.isSafeInteger(entry.accessoryEditedAt) && entry.accessoryEditedAt > 0 ? entry.accessoryEditedAt : 0,
    nicknameEditedAt: Number.isSafeInteger(entry.nicknameEditedAt) && entry.nicknameEditedAt > 0 ? entry.nicknameEditedAt : 0,
    activeMoves,
    unlockedMoves: unlocked,
    abilityId: entry.abilityId && entry.abilityId === sp.abilityId ? entry.abilityId : (sp.abilityId || entry.abilityId),
    variant: typeof entry.variant === 'string' && entry.variant ? entry.variant : 'default',
    preventEvolution: !!entry.preventEvolution
  };
}

function sanitizeRosterAndParty(rawRoster, rawParty, pet, level, { isLegacy = false } = {}) {
  const seenUids = new Set();
  const roster = [];
  if (Array.isArray(rawRoster)) {
    for (const item of rawRoster) {
      const clean = sanitizeRosterEntry(item, level);
      if (clean && !seenUids.has(clean.uid)) {
        seenUids.add(clean.uid);
        roster.push(clean);
      }
    }
  }

  // Auto-backfill starter Liftling if player has adopted a starter and no roster starter exists
  if ((pet === 0 || pet === 1 || pet === 2) && !roster.length) {
    const stage = +(level >= 5) + +(level >= 11);
    const spId = getStarterSpeciesId(pet, stage);
    const starter = createLiftlingInstance({
      uid: 'starter-0',
      speciesId: spId,
      level
    });
    roster.push(sanitizeRosterEntry(starter, level));
    seenUids.add(starter.uid);
  } else if (isLegacy && (pet === 0 || pet === 1 || pet === 2) && roster.some(r => r.uid === 'starter-0')) {
    // Keep legacy pre-v11 starter-0 evolved up to current level cleanly on migration (unless evolution is locked).
    const st = roster.find(r => r.uid === 'starter-0');
    if (st && !st.preventEvolution) {
      const oldName = SPECIES[st.speciesId]?.name;
      const evolvedId = getEvolvedSpeciesId(st.speciesId, level);
      if (evolvedId !== st.speciesId) {
        st.speciesId = evolvedId;
        st.abilityId = SPECIES[evolvedId]?.abilityId || st.abilityId;
        if (st.nickname === oldName) st.nickname = SPECIES[evolvedId]?.name || st.nickname;
      }
    }
  }

  const party = [];
  if (Array.isArray(rawParty)) {
    for (const uid of rawParty) {
      if (typeof uid === 'string' && seenUids.has(uid) && !party.includes(uid) && party.length < 4) {
        party.push(uid);
      }
    }
  }
  if (!party.length && roster.length) {
    party.push(roster[0].uid);
  }
  return { roster, party };
}

function sanitizeDiscoveredSpecies(rawList, { roster = [], pet = null, level = 1, pendingEvolutions = [], isLegacy = false } = {}) {
  const pendingTargets = new Set(pendingEvolutions.map(e => e.toSpeciesId));
  const set = new Set();
  if (Array.isArray(rawList)) {
    for (const id of rawList) {
      if (typeof id === 'string' && Object.hasOwn(SPECIES, id) && !pendingTargets.has(id)) set.add(id);
    }
  }
  // Always ensure current roster species are discovered (unless awaiting its evolution cutscene).
  for (const entry of roster) {
    if (entry?.speciesId && Object.hasOwn(SPECIES, entry.speciesId) && !pendingTargets.has(entry.speciesId)) {
      set.add(entry.speciesId);
    }
  }
  // Auto-migrate legacy pre-v11 saves: discover adopted starter up to current stage only (no future spoilers).
  if (isLegacy && (pet === 0 || pet === 1 || pet === 2)) {
    const curStage = +(level >= 5) + +(level >= 11);
    for (let st = 0; st <= curStage; st++) {
      const spId = getStarterSpeciesId(pet, st);
      if (!pendingTargets.has(spId)) set.add(spId);
    }
  }
  return [...set];
}

function sanitizePendingEvolutions(rawList, roster = []) {
  if (!Array.isArray(rawList)) return [];
  const uids = new Set(roster.map(r => r.uid));
  const seen = new Set();
  const out = [];
  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const uid = String(item.uid || '');
    const fromSpeciesId = String(item.fromSpeciesId || '');
    const toSpeciesId = String(item.toSpeciesId || '');
    if (!uids.has(uid) || !SPECIES[fromSpeciesId] || !SPECIES[toSpeciesId] || fromSpeciesId === toSpeciesId) continue;
    const key = `${uid}:${fromSpeciesId}:${toSpeciesId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      uid,
      fromSpeciesId,
      toSpeciesId,
      nickname: String(item.nickname || SPECIES[fromSpeciesId].name).replace(/\s+/g, ' ').trim().slice(0, 18)
    });
  }
  return out;
}

export function createDefaultSave(defaultStart = '2026-12-28') {
  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    pet: null,
    sound: false,
    week: 0,
    logs: {},
    drafts: {},
    hearts: 0,
    start: defaultStart,
    refs: {},
    past: [],
    activeRegionId: DEFAULT_REGION_ID,
    regionProgress: {},
    frontierLogs: [],
    frontierStamps: [],
    customRegions: [],
    customExercises: [],
    trainerName: 'Trainer',
    purchases: {},
    trainer: sanitizeTrainer(),
    rival: sanitizeRival(),
    story: createStory(),
    activeMap: SPAWN_HUB,
    storyStarted: false,
    lastStoryLocation: null,
    lastStoryLocationAt: 0,
    settings: { controlMode: 'tap', controlModeEditedAt: 0 },
    seenStoryBeats: {},
    badges: {},
    overworldPos: createDefaultOverworldPos(),
    roster: [],
    party: [],
    liftlingCondition: {},
    discoveredSpecies: [],
    pendingEvolutions: [],
    inventory: createDefaultInventory(),
    campDecor: { owned: [], placed: [] },
    stickers: [],
    arenaWins: 0,
    colosseum: createDefaultColosseumState(),
    workoutLogs: [],
    fitathlon: sanitizeFitathlon(),
    workoutRoutines: [],
    activeWorkoutProgram: sanitizeActiveWorkoutProgram(),
    trainingSnapshot: summarizeRollingWindow([]),
    versusRecords: {},
    plazaTitle: 'newcomer',
    unlockedTitles: ['newcomer'],
    raidState: createDefaultRaidState(),
    devUnlockWardrobe: false
  };
}

export function migrateSave(raw, defaultStart = '2026-12-28') {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || !raw.logs || typeof raw.logs !== 'object') {
    return null;
  }
  const base = createDefaultSave(defaultStart);
  const isPreV4 = (raw.schemaVersion || 1) < 4;
  const isPreV14 = (raw.schemaVersion || 1) < 14;
  const savedStarter = Array.isArray(raw.roster) && raw.roster.find(entry =>
    entry?.uid === 'starter-0' && SPECIES[entry.speciesId]?.isStarter);
  const pet = [0, 1, 2].includes(raw.pet) ? raw.pet : SPECIES[savedStarter?.speciesId]?.petIdx ?? null;
  const migrated = {
    ...base,
    ...raw,
    schemaVersion: SAVE_SCHEMA_VERSION,
    pet,
    sound: !!raw.sound,
    week: Number.isInteger(raw.week) && raw.week >= 0 ? raw.week : 0,
    logs: raw.logs && typeof raw.logs === 'object' && !Array.isArray(raw.logs) ? { ...raw.logs } : {},
    drafts: raw.drafts && typeof raw.drafts === 'object' && !Array.isArray(raw.drafts) ? { ...raw.drafts } : {},
    hearts: Number.isFinite(Number(raw.hearts)) && Number(raw.hearts) >= 0 ? Math.floor(Number(raw.hearts)) : 0,
    start: isValidISODate(raw.start) ? raw.start : defaultStart,
    refs: raw.refs && typeof raw.refs === 'object' && !Array.isArray(raw.refs) ? { ...raw.refs } : {},
    past: Array.isArray(raw.past) ? raw.past.map(p => ({ ...p, regionId: p.regionId || DEFAULT_REGION_ID })) : [],
    activeRegionId: typeof raw.activeRegionId === 'string' && raw.activeRegionId.trim()
      ? raw.activeRegionId.trim()
      : DEFAULT_REGION_ID,
    regionProgress: raw.regionProgress && typeof raw.regionProgress === 'object' && !Array.isArray(raw.regionProgress)
      ? { ...raw.regionProgress }
      : {},
    frontierLogs: Array.isArray(raw.frontierLogs) ? raw.frontierLogs.slice() : [],
    frontierStamps: Array.isArray(raw.frontierStamps) ? raw.frontierStamps.slice() : [],
    customRegions: Array.isArray(raw.customRegions) ? raw.customRegions.slice() : [],
    customExercises: Array.isArray(raw.customExercises) ? raw.customExercises.filter(ex => ex && typeof ex.id === "string" && typeof ex.name === "string" && typeof ex.primaryMuscle === "string" && Array.isArray(ex.secondaryMuscles) && Array.isArray(ex.defaultRepRange) && Array.isArray(ex.swapTags)).map(ex => ({ ...ex })) : [],
    // V10 normalizes the gender-specific hair IDs and derives missing shirt color from accent.
    trainer: sanitizeTrainer(raw.trainer ?? { style: raw.style }, raw.trainerName),
    rival: sanitizeRival(raw.rival),
    activeMap: VALID_MAPS.includes(raw.activeMap) ? raw.activeMap : isPreV14 ? 'grove-camp' : SPAWN_HUB,
    settings: {
      controlMode: sanitizeControlMode(raw.settings?.controlMode),
      controlModeEditedAt: sanitizeNonNegInt(raw.settings?.controlModeEditedAt, 0)
    },
    seenStoryBeats: sanitizeSeenStoryBeats(raw.seenStoryBeats),
    badges: {},
    overworldPos: sanitizeOverworldPos(raw.overworldPos),
    roster: [],
    party: [],
    inventory: sanitizeInventory(raw.inventory, isPreV4),
    campDecor: sanitizeCampDecor(raw.campDecor),
    stickers: sanitizeStickers(raw.stickers),
    arenaWins: sanitizeNonNegInt(raw.arenaWins, 0),
    colosseum: sanitizeColosseumState(raw.colosseum, raw),
    workoutLogs: sanitizeWorkoutLogs(raw.workoutLogs),
    workoutRoutines: sanitizeWorkoutRoutines(raw.workoutRoutines),
    activeWorkoutProgram: sanitizeActiveWorkoutProgram(raw.activeWorkoutProgram),
    trainingSnapshot: null,
    versusRecords: sanitizeVersusRecords(raw.versusRecords),
    ...sanitizeTitles(raw.plazaTitle, raw.unlockedTitles),
    raidState: sanitizeRaidState(raw.raidState),
    devUnlockWardrobe: !!raw.devUnlockWardrobe
  };
  const level = countVisitsFromSave(migrated) + 1;
  const isLegacy = (raw.schemaVersion || 1) < 11;
  const rp = sanitizeRosterAndParty(raw.roster, raw.party, pet, level, { isLegacy });
  migrated.roster = rp.roster;
  migrated.party = rp.party;
  migrated.liftlingCondition = Object.fromEntries(rp.roster.filter(inst =>
    Object.hasOwn(raw.liftlingCondition || {}, inst.uid)).map(inst => [
    inst.uid, sanitizeLiftlingCondition(raw.liftlingCondition[inst.uid])
  ]));
  migrated.lastStoryLocation = migrateStoryLocation(raw, migrated);
  migrated.storyStarted = raw.storyStarted === true || Boolean(migrated.lastStoryLocation);
  migrated.lastStoryLocationAt = migrated.lastStoryLocation ? sanitizeNonNegInt(raw.lastStoryLocationAt, 0) : 0;
  migrated.pendingEvolutions = sanitizePendingEvolutions(raw.pendingEvolutions, rp.roster);
  migrated.discoveredSpecies = sanitizeDiscoveredSpecies(raw.discoveredSpecies, {
    roster: rp.roster,
    pet,
    level,
    pendingEvolutions: migrated.pendingEvolutions,
    isLegacy
  });
  migrated.trainingSnapshot = summarizeRollingWindow(migrated.workoutLogs);
  migrated.fitathlon = sanitizeFitathlon((raw.schemaVersion || 1) >= 16 ? raw.fitathlon : null, migrated.workoutLogs);
  migrated.badges = backfillBadgesFromSave({ ...migrated, badges: raw.badges });
  migrated.trainerName = migrated.trainer.name;
  migrated.story = hydrateStory(raw.story, migrated, hasSaveProgress(migrated));
  migrated.purchases = raw.purchases;
  restoreWardrobe(migrated);
  return migrated;
}

function validateSetEntry(entry, label, errors) {
  if (!entry || typeof entry !== 'object') {
    errors.push(`${label} is not a valid object.`);
    return;
  }
  if (entry.done) {
    const lbStr = entry.lb == null ? '' : String(entry.lb).trim();
    const repStr = entry.rep == null ? '' : String(entry.rep).trim();
    const lb = Number(lbStr);
    const rep = Number(repStr);
    if (!lbStr || !Number.isFinite(lb) || lb < 0) {
      errors.push(`${label} has invalid weight "${entry.lb}".`);
    }
    if (!repStr || !Number.isInteger(rep) || rep < 1) {
      errors.push(`${label} has invalid reps "${entry.rep}".`);
    }
  }
}

function validateLogMap(logs, label, errors) {
  if (!logs || typeof logs !== 'object' || Array.isArray(logs)) {
    errors.push(`${label} must be an object.`);
    return;
  }
  for (const [k, rec] of Object.entries(logs)) {
    if (!rec || typeof rec !== 'object' || Array.isArray(rec)) {
      errors.push(`${label}.${k} is invalid.`);
      continue;
    }
    if (!rec.sets || typeof rec.sets !== 'object' || Array.isArray(rec.sets)) {
      errors.push(`${label}.${k} is missing sets.`);
      continue;
    }
    if (rec.time != null && (!Number.isFinite(Number(rec.time)) || Number(rec.time) <= 0)) {
      errors.push(`${label}.${k} has invalid timestamp.`);
    }
    for (const [code, setEntry] of Object.entries(rec.sets)) {
      validateSetEntry(setEntry, `${label}.${k}.sets.${code}`, errors);
    }
  }
}

export function summarizeSave(save) {
  const s = migrateSave(save);
  if (!s) return null;
  const activeCount = Object.keys(s.logs || {}).length;
  const pastCount = (s.past || []).reduce((n, p) => n + Object.keys(p?.logs || {}).length, 0);
  const storedRegionCount = Object.values(s.regionProgress || {}).reduce((n, p) => n + Object.keys(p?.logs || {}).length, 0);
  const frontierVisits = (s.frontierLogs || []).length;
  const regionVisits = activeCount + pastCount + storedRegionCount;
  const visits = regionVisits + frontierVisits;
  const timestamps = [
    ...Object.values(s.logs || {}).map(v => Number(v?.time) || 0),
    ...(s.past || []).flatMap(p => Object.values(p?.logs || {}).map(v => Number(v?.time) || 0)),
    ...Object.values(s.regionProgress || {}).flatMap(p => Object.values(p?.logs || {}).map(v => Number(v?.time) || 0)),
    ...(s.frontierLogs || []).map(v => Number(v?.time) || 0)
  ].filter(t => t > 0);
  const totalBadges = Object.values(s.badges || {}).reduce((n, m) => n + Object.keys(m || {}).length, 0);
  return {
    schemaVersion: s.schemaVersion,
    pet: s.pet,
    purchases: s.purchases,
    trainer: s.trainer,
    rival: s.rival,
    story: s.story,
    storyStarted: s.storyStarted,
    lastStoryLocation: s.lastStoryLocation,
    level: visits + 1,
    visits,
    regionVisits,
    frontierVisits,
    totalBadges,
    hearts: s.hearts,
    pastCycles: (s.past || []).length,
    customRegions: (s.customRegions || []).length,
    rosterCount: (s.roster || []).length,
    partyCount: (s.party || []).length,
    decorOwned: (s.campDecor?.owned || []).length,
    stickersCount: (s.stickers || []).length,
    pendingStrikes: (s.raidState?.pendingStrikes || []).length,
    activeRegionId: s.activeRegionId,
    latestVisit: timestamps.length ? Math.max(...timestamps) : null
  };
}

function saveFingerprint(save) {
  const s = migrateSave(save);
  if (!s) return '';
  const logSig = map => Object.entries(map || {})
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}:${v?.time || 0}:${Object.keys(v?.sets || {}).length}`)
    .join(',');
  return JSON.stringify({
    pet: s.pet,
    purchases: s.purchases,
    trainer: s.trainer,
    rival: s.rival,
    story: s.story,
    hearts: s.hearts,
    week: s.week,
    start: s.start,
    activeRegionId: s.activeRegionId,
    logs: logSig(s.logs),
    past: (s.past || []).map(p => `${p.regionId || ''}:${p.start || ''}:${logSig(p.logs)}`),
    regionProgress: Object.entries(s.regionProgress || {})
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([id, p]) => `${id}:${p.week || 0}:${p.start || ''}:${logSig(p.logs)}`),
    frontierLogs: (s.frontierLogs || []).map(f => `${f.id}:${f.time}`).sort(),
    customRegions: (s.customRegions || []).map(c => c.id).sort(),
    customExercises: (s.customExercises || []).map(ex => JSON.stringify(ex)).sort(),
    badges: Object.entries(s.badges || {})
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([rid, m]) => `${rid}:${Object.entries(m || {}).sort(([a], [b]) => a.localeCompare(b)).map(([bid, b]) => `${bid}=${b.tier}`).join(',')}`),
    roster: (s.roster || []).map(r => `${r.uid}:${r.accessory}:${r.speciesId}:${r.nickname}:${r.activeMoves.join('/')}:${r.unlockedMoves.length}`).sort(),
    party: s.party || [],
    liftlingCondition: s.liftlingCondition,
    inventory: s.inventory,
    campDecor: s.campDecor,
    stickers: (s.stickers || []).slice().sort(),
    arenaWins: s.arenaWins || 0,
    colosseum: s.colosseum || createDefaultColosseumState(),
    settings: s.settings,
    workoutLogs: s.workoutLogs,
    fitathlon: s.fitathlon,
    workoutRoutines: s.workoutRoutines,
    activeWorkoutProgram: s.activeWorkoutProgram,
    versusRecords: Object.entries(s.versusRecords || {})
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([id, r]) => `${id}:${r.wins}-${r.losses}`),
    plazaTitle: s.plazaTitle || 'newcomer',
    unlockedTitles: (s.unlockedTitles || ['newcomer']).slice().sort(),
    raidStrikesCount: Object.values(s.raidState?.strikesByWeek || {}).reduce((a, b) => a + b, 0)
  });
}

export function isDuplicateSave(candidate, current) {
  if (!current) return false;
  return saveFingerprint(candidate) === saveFingerprint(current);
}

export function validateSaveBackup(raw, currentDb = null) {
  const errors = [];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, errors: ['Backup must be a JSON object.'], duplicate: false, save: null, summary: null };
  }
  if (raw.schemaVersion != null && (!Number.isInteger(raw.schemaVersion) || raw.schemaVersion < 1 || raw.schemaVersion > SAVE_SCHEMA_VERSION)) {
    errors.push(`Unsupported schemaVersion: ${raw.schemaVersion}.`);
  }
  if (raw.raidState != null && (typeof raw.raidState !== 'object' || Array.isArray(raw.raidState))) {
    errors.push('raidState must be an object.');
  }
  if (raw.colosseum != null && (typeof raw.colosseum !== 'object' || Array.isArray(raw.colosseum))) {
    errors.push('colosseum must be an object.');
  }
  if (raw.workoutLogs != null && !Array.isArray(raw.workoutLogs)) {
    errors.push('workoutLogs must be an array.');
  }
  if (raw.versusRecords != null && (typeof raw.versusRecords !== 'object' || Array.isArray(raw.versusRecords))) {
    errors.push('versusRecords must be an object.');
  }
  if (raw.unlockedTitles != null && !Array.isArray(raw.unlockedTitles)) {
    errors.push('unlockedTitles must be an array.');
  }
  if (raw.plazaTitle != null && typeof raw.plazaTitle !== 'string') {
    errors.push('plazaTitle must be a string.');
  }
  if (raw.roster != null && !Array.isArray(raw.roster)) {
    errors.push('roster must be an array.');
  } else if (Array.isArray(raw.roster)) {
    raw.roster.forEach((entry, i) => {
      if (!entry || typeof entry !== 'object' || !entry.uid || !entry.speciesId) {
        errors.push(`roster[${i}] is invalid.`);
      } else if (!SPECIES[entry.speciesId]) {
        errors.push(`roster[${i}] has unknown speciesId "${entry.speciesId}".`);
      }
    });
  }
  if (raw.discoveredSpecies != null && !Array.isArray(raw.discoveredSpecies)) {
    errors.push('discoveredSpecies must be an array.');
  }
  if (raw.pendingEvolutions != null && !Array.isArray(raw.pendingEvolutions)) {
    errors.push('pendingEvolutions must be an array.');
  }
  if (raw.party != null && !Array.isArray(raw.party)) {
    errors.push('party must be an array.');
  } else if (Array.isArray(raw.party) && raw.party.length > 4) {
    errors.push('party cannot have more than 4 Liftlings.');
  }
  if (raw.inventory != null && (typeof raw.inventory !== 'object' || Array.isArray(raw.inventory))) {
    errors.push('inventory must be an object.');
  }
  if (raw.campDecor != null && (typeof raw.campDecor !== 'object' || Array.isArray(raw.campDecor))) {
    errors.push('campDecor must be an object.');
  }
  if (raw.stickers != null && !Array.isArray(raw.stickers)) {
    errors.push('stickers must be an array.');
  }
  if (raw.trainerName != null && typeof raw.trainerName !== 'string') {
    errors.push('trainerName must be a string.');
  }
  if (raw.activeMap != null && !VALID_MAPS.includes(raw.activeMap)) {
    errors.push(`Invalid activeMap: ${raw.activeMap}.`);
  }
  if (raw.seenStoryBeats != null && (typeof raw.seenStoryBeats !== 'object' || Array.isArray(raw.seenStoryBeats))) {
    errors.push('seenStoryBeats must be an object.');
  }
  if (raw.badges != null && (typeof raw.badges !== 'object' || Array.isArray(raw.badges))) {
    errors.push('badges must be an object.');
  }
  if (raw.overworldPos != null && (typeof raw.overworldPos !== 'object' || Array.isArray(raw.overworldPos))) {
    errors.push('overworldPos must be an object.');
  }
  if (raw.pet != null && raw.pet !== 0 && raw.pet !== 1 && raw.pet !== 2) {
    errors.push('Starter pet must be 0, 1, 2, or null.');
  }
  if (raw.week != null && (!Number.isInteger(raw.week) || raw.week < 0 || raw.week > 52)) {
    errors.push('Week must be a whole number between 0 and 52.');
  }
  if (raw.hearts != null && (!Number.isInteger(raw.hearts) || raw.hearts < 0 || raw.hearts > 1000000)) {
    errors.push('Hearts must be a non-negative whole number.');
  }
  if (raw.start != null && !isValidISODate(raw.start)) {
    errors.push(`Start date "${raw.start}" is not a valid YYYY-MM-DD date.`);
  }
  if (!raw.logs || typeof raw.logs !== 'object' || Array.isArray(raw.logs)) {
    errors.push('Missing or invalid logs object.');
  } else {
    validateLogMap(raw.logs, 'logs', errors);
  }
  if (raw.drafts != null) {
    if (typeof raw.drafts !== 'object' || Array.isArray(raw.drafts)) {
      errors.push('drafts must be an object.');
    } else {
      validateLogMap(raw.drafts, 'drafts', errors);
    }
  }
  if (raw.refs != null && (typeof raw.refs !== 'object' || Array.isArray(raw.refs))) {
    errors.push('refs must be an object.');
  }
  if (raw.past != null) {
    if (!Array.isArray(raw.past)) {
      errors.push('past must be an array.');
    } else {
      raw.past.forEach((p, i) => {
        if (!p || typeof p !== 'object') {
          errors.push(`past[${i}] is invalid.`);
          return;
        }
        if (p.start != null && !isValidISODate(p.start)) {
          errors.push(`past[${i}].start is invalid.`);
        }
        validateLogMap(p.logs, `past[${i}].logs`, errors);
      });
    }
  }
  if (raw.regionProgress != null) {
    if (typeof raw.regionProgress !== 'object' || Array.isArray(raw.regionProgress)) {
      errors.push('regionProgress must be an object.');
    } else {
      for (const [rid, rp] of Object.entries(raw.regionProgress)) {
        if (!rp || typeof rp !== 'object') {
          errors.push(`regionProgress.${rid} is invalid.`);
          continue;
        }
        if (rp.start != null && !isValidISODate(rp.start)) {
          errors.push(`regionProgress.${rid}.start is invalid.`);
        }
        validateLogMap(rp.logs || {}, `regionProgress.${rid}.logs`, errors);
      }
    }
  }
  if (raw.frontierLogs != null) {
    if (!Array.isArray(raw.frontierLogs)) {
      errors.push('frontierLogs must be an array.');
    } else {
      raw.frontierLogs.forEach((fl, i) => {
        if (!fl || typeof fl !== 'object' || !fl.frontierId || !fl.sets || typeof fl.sets !== 'object') {
          errors.push(`frontierLogs[${i}] is invalid.`);
          return;
        }
        if (!Number.isFinite(Number(fl.time)) || Number(fl.time) <= 0) {
          errors.push(`frontierLogs[${i}] has invalid timestamp.`);
        }
        for (const [code, setEntry] of Object.entries(fl.sets)) {
          validateSetEntry(setEntry, `frontierLogs[${i}].sets.${code}`, errors);
        }
      });
    }
  }
  if (raw.customRegions != null) {
    if (!Array.isArray(raw.customRegions)) {
      errors.push('customRegions must be an array.');
    } else {
      raw.customRegions.forEach((cr, i) => {
        const res = validateCartridge(cr);
        if (!res.ok) errors.push(`customRegions[${i}]: ${res.errors[0]}`);
      });
    }
  }

  if (raw.customExercises != null && (!Array.isArray(raw.customExercises) || raw.customExercises.some(ex => !ex || typeof ex.id !== 'string' || typeof ex.name !== 'string' || typeof ex.primaryMuscle !== 'string' || !Array.isArray(ex.secondaryMuscles) || !Array.isArray(ex.defaultRepRange) || !Array.isArray(ex.swapTags)))) errors.push('customExercises contains invalid exercise data.');

  if (errors.length) {
    return { ok: false, errors: errors.slice(0, 8), duplicate: false, save: null, summary: null };
  }

  const normalized = migrateSave(raw);
  const duplicate = isDuplicateSave(normalized, currentDb);
  const summary = summarizeSave(normalized);
  if (duplicate) {
    return {
      ok: false,
      errors: ['This backup matches your current save (duplicate import). Nothing was changed.'],
      duplicate: true,
      save: null,
      summary
    };
  }
  return { ok: true, errors: [], duplicate: false, save: normalized, summary };
}
