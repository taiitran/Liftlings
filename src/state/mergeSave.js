import { getEvolvedSpeciesId, SPECIES } from '../data/creatures.js';
import { DEFAULT_REGION_ID } from '../data/plans/index.js';
import { BADGE_TIERS, migrateSave } from './schema.js';
import { getLevel, isFrontierKey } from './selectors.js';
import { sanitizeWorkoutRoutines } from '../training/workoutLog.js';
import { mergeFitathlon, reconcileFitathlonPack, sanitizeFitathlon } from './fitathlon.js';

export function sameSave(left, right) {
  if (left === right) return true;
  if (!left || !right || typeof left !== 'object' || typeof right !== 'object'
    || Array.isArray(left) !== Array.isArray(right)) return false;
  // JSON omits optional object fields whose value is undefined.
  const keys = Object.keys(left).filter(key => left[key] !== undefined);
  return keys.length === Object.keys(right).filter(key => right[key] !== undefined).length
    && keys.every(key => Object.hasOwn(right, key) && sameSave(left[key], right[key]));
}

const union = (older = [], newer = []) => [...new Set([...older, ...newer])];

function byId(older = [], newer = [], key = item => item.id, combine = (_, incoming) => incoming) {
  const entries = new Map();
  for (const entry of [...older, ...newer]) {
    const id = key(entry);
    entries.set(id, entries.has(id) ? combine(entries.get(id), entry) : entry);
  }
  return [...entries.values()];
}

function mergeLogs(older = {}, newer = {}) {
  const entries = new Map(Object.entries(older));
  for (const [key, entry] of Object.entries(newer)) {
    if (Number(entries.get(key)?.time || 0) <= Number(entry.time || 0)) entries.set(key, entry);
  }
  return Object.fromEntries(entries);
}

function splitDrafts(drafts, frontier) {
  return Object.fromEntries(Object.entries(drafts || {}).filter(([key]) => isFrontierKey(key) === frontier));
}

function regionProgress(save) {
  return {
    ...save.regionProgress,
    [save.activeRegionId]: {
      start: save.start, week: save.week, logs: save.logs, refs: save.refs, drafts: splitDrafts(save.drafts, false)
    }
  };
}

function mergeRegion(older, newer) {
  const logs = mergeLogs(older.logs, newer.logs);
  const drafts = { ...older.drafts, ...newer.drafts };
  for (const key of Object.keys(logs)) delete drafts[key];
  return {
    ...older, ...newer,
    week: Math.max(older.week || 0, newer.week || 0),
    logs, drafts, refs: { ...older.refs, ...newer.refs }
  };
}

function overlaps(left = {}, right = {}) {
  return Object.entries(left).some(([key, log]) =>
    right[key] && (log.time ? log.time === right[key].time : sameSave(log, right[key])));
}

function mergeCycles(older, newer) {
  const cycles = older.past.slice();
  for (const cycle of newer.past) {
    const index = cycles.findIndex(existing => existing.regionId === cycle.regionId &&
      ((cycle.completedAt && existing.completedAt === cycle.completedAt)
        || overlaps(existing.logs, cycle.logs) || sameSave(existing, cycle)));
    if (index === -1) cycles.push(cycle);
    else cycles[index] = { ...cycle, logs: mergeLogs(cycles[index].logs, cycle.logs), refs: { ...cycles[index].refs, ...cycle.refs } };
  }
  return cycles;
}

function archiveMovedProgress(progress, cycles) {
  for (const [regionId, entry] of Object.entries(progress)) {
    const index = cycles.findLastIndex(cycle => cycle.regionId === regionId && overlaps(cycle.logs, entry.logs));
    if (index === -1) continue;
    const cycle = cycles[index];
    const logs = { ...entry.logs };
    const moved = {};
    for (const [key, entryLog] of Object.entries(logs)) {
      if (overlaps(cycle.logs, { [key]: entryLog })
        || (entry.start === cycle.start && Number(entryLog.time) <= Number(cycle.completedAt))) {
        moved[key] = entryLog;
        delete logs[key];
      }
    }
    cycles[index] = { ...cycle, logs: mergeLogs(cycle.logs, moved) };
    progress[regionId] = { ...entry, logs };
  }
}

function mergeBadges(older, newer) {
  return Object.fromEntries(union(Object.keys(older), Object.keys(newer)).map(id => {
    const badges = new Map(Object.entries(older[id] || {}));
    for (const [key, badge] of Object.entries(newer[id] || {})) {
      const previous = badges.get(key);
      if (!previous || BADGE_TIERS.indexOf(badge.tier) > BADGE_TIERS.indexOf(previous.tier)
        || (badge.tier === previous.tier && badge.cycles >= previous.cycles)) badges.set(key, badge);
    }
    return [id, Object.fromEntries(badges)];
  }));
}

function mergeStory(older, newer) {
  const claimed = { ...older.claimed };
  for (const [id, record] of Object.entries(newer.claimed)) {
    if (!claimed[id] || record.at < claimed[id].at) claimed[id] = record;
  }
  return {
    introComplete: older.introComplete || newer.introComplete,
    qualified: union(older.qualified, newer.qualified),
    claimed
  };
}

function mergeIdentity(a, b) {
  const identity = a.identityEditedAt > b.identityEditedAt ? a : b;
  const look = a.appearanceEditedAt === b.appearanceEditedAt ? identity
    : a.appearanceEditedAt > b.appearanceEditedAt ? a : b;
  const legacy = look.style ? { style: look.style, accent: look.accent } : { archetype: look.archetype };
  return { ...identity, ...legacy, appearance: look.appearance, appearanceEditedAt: look.appearanceEditedAt,
    editedAt: Math.max(a.editedAt, b.editedAt) };
}

/** Merge independent histories. Each region/session slot earns at most one visit per cycle. */
export function mergeSaveProgress(older, newer) {
  const oldRegions = regionProgress(older);
  const newRegions = regionProgress(newer);
  const past = mergeCycles(older, newer);
  archiveMovedProgress(oldRegions, past);
  archiveMovedProgress(newRegions, past);
  const regions = Object.fromEntries(union(Object.keys(oldRegions), Object.keys(newRegions))
    .map(id => [id, mergeRegion(oldRegions[id] || {}, newRegions[id] || {})]));
  const activeRegionId = newer.activeRegionId || DEFAULT_REGION_ID;
  const active = regions[activeRegionId];
  delete regions[activeRegionId];
  const submitted = union(older.raidState.submittedFingerprints, newer.raidState.submittedFingerprints);
  const strikesByWeek = { ...older.raidState.strikesByWeek };
  for (const [key, count] of Object.entries(newer.raidState.strikesByWeek)) {
    strikesByWeek[key] = Math.max(count, strikesByWeek[key] || 0);
  }
  const weighIn = older.trainer.weighInEditedAt > newer.trainer.weighInEditedAt ? older.trainer : newer.trainer;
  const storyLocation = older.lastStoryLocation && (!newer.lastStoryLocation
    || older.lastStoryLocationAt > newer.lastStoryLocationAt) ? older : newer;
  const merged = {
    ...older, ...newer,
    ...active,
    pet: newer.pet ?? older.pet,
    trainer: { ...mergeIdentity(older.trainer, newer.trainer), bodyweightLbs: weighIn.bodyweightLbs,
      dotsDivision: weighIn.dotsDivision, weighInEditedAt: weighIn.weighInEditedAt },
    rival: mergeIdentity(older.rival, newer.rival),
    purchases: Object.fromEntries(byId(Object.entries(older.purchases || {}), Object.entries(newer.purchases || {}),
      ([id]) => id, (a, b) => a[1] < b[1] ? a : b)),
    story: mergeStory(older.story, newer.story),
    storyStarted: older.storyStarted || newer.storyStarted,
    lastStoryLocation: storyLocation.lastStoryLocation,
    lastStoryLocationAt: storyLocation.lastStoryLocationAt,
    settings: (older.settings?.controlModeEditedAt || 0) > (newer.settings?.controlModeEditedAt || 0)
      ? older.settings : newer.settings,
    workoutRoutines: sanitizeWorkoutRoutines([...(older.workoutRoutines || []), ...(newer.workoutRoutines || [])]),
    activeWorkoutProgram: (older.activeWorkoutProgram?.updatedAt || 0) > (newer.activeWorkoutProgram?.updatedAt || 0)
      ? older.activeWorkoutProgram : newer.activeWorkoutProgram,
    liftlingCondition: Object.fromEntries(byId(
      Object.entries(older.liftlingCondition || {}), Object.entries(newer.liftlingCondition || {}),
      ([uid]) => uid, (a, b) => a[1].updatedAt > b[1].updatedAt ? a : b
    )),
    regionProgress: regions,
    past,
    drafts: { ...active.drafts, ...splitDrafts(older.drafts, true), ...splitDrafts(newer.drafts, true) },
    frontierLogs: byId(older.frontierLogs, newer.frontierLogs, entry => entry.id || `${entry.frontierId}:${entry.time}`,
      (a, b) => Number(a.time) > Number(b.time) ? a : b),
    frontierStamps: byId(older.frontierStamps, newer.frontierStamps),
    customRegions: byId(older.customRegions, newer.customRegions),
    customExercises: byId(older.customExercises, newer.customExercises),
    hearts: Math.max(older.hearts, newer.hearts),
    arenaWins: Math.max(older.arenaWins, newer.arenaWins),
    colosseum: {
      bestStreak: Math.max(older.colosseum?.bestStreak || 0, newer.colosseum?.bestStreak || 0),
      colosseumWins: Math.max(older.colosseum?.colosseumWins || 0, newer.colosseum?.colosseumWins || 0),
      gauntletClears: Math.max(older.colosseum?.gauntletClears || 0, newer.colosseum?.gauntletClears || 0),
      versusWins: Math.max(older.colosseum?.versusWins || 0, newer.colosseum?.versusWins || 0),
      trophyEarned: !!(older.colosseum?.trophyEarned || newer.colosseum?.trophyEarned)
    },
    workoutLogs: byId(older.workoutLogs || [], newer.workoutLogs || [], entry => entry.id,
      (a, b) => Number(a.timestamp) > Number(b.timestamp) ? a : b),
    versusRecords: Object.fromEntries(
      union(Object.keys(older.versusRecords || {}), Object.keys(newer.versusRecords || {})).map(id => {
        const a = older.versusRecords?.[id] || { wins: 0, losses: 0, lastAt: 0, lastOutcome: null, trainerName: '' };
        const b = newer.versusRecords?.[id] || { wins: 0, losses: 0, lastAt: 0, lastOutcome: null, trainerName: '' };
        const latest = (b.lastAt || 0) >= (a.lastAt || 0) ? b : a;
        return [id, {
          wins: Math.max(a.wins || 0, b.wins || 0),
          losses: Math.max(a.losses || 0, b.losses || 0),
          lastOutcome: latest.lastOutcome || null,
          lastAt: Math.max(a.lastAt || 0, b.lastAt || 0),
          trainerName: latest.trainerName || a.trainerName || b.trainerName || ''
        }];
      })
    ),
    badges: mergeBadges(older.badges, newer.badges),
    seenStoryBeats: { ...older.seenStoryBeats, ...newer.seenStoryBeats },
    stickers: union(older.stickers, newer.stickers),
    discoveredSpecies: union(older.discoveredSpecies, newer.discoveredSpecies),
    unlockedTitles: union(older.unlockedTitles, newer.unlockedTitles),
    campDecor: { ...newer.campDecor, owned: union(older.campDecor.owned, newer.campDecor.owned) },
    inventory: { ...newer.inventory, manuals: union(older.inventory.manuals, newer.inventory.manuals) },
    raidState: {
      ...newer.raidState,
      submittedFingerprints: submitted,
      strikesByWeek,
      practiceWins: Math.max(older.raidState.practiceWins, newer.raidState.practiceWins),
      pendingStrikes: byId(older.raidState.pendingStrikes, newer.raidState.pendingStrikes, strike => strike.visitFingerprint)
        .filter(strike => !submitted.includes(strike.visitFingerprint))
    }
  };
  const oldFitathlon = older.fitathlon || sanitizeFitathlon(null, older.workoutLogs);
  const newFitathlon = newer.fitathlon || sanitizeFitathlon(null, newer.workoutLogs);
  merged.fitathlon = mergeFitathlon(oldFitathlon, newFitathlon, merged.workoutLogs);
  merged.inventory = reconcileFitathlonPack(merged.inventory, newFitathlon, merged.fitathlon);
  const changedStarter = older.pet != null && newer.pet != null && older.pet !== newer.pet;
  const olderRoster = older.roster.map(entry => changedStarter && entry.uid === 'starter-0'
    ? { ...entry, uid: `starter-${older.pet}` } : entry);
  const level = getLevel(merged);
  merged.roster = byId(olderRoster, newer.roster, entry => entry.uid,
    (a, b) => ({ ...b,
      accessory: (a.accessoryEditedAt || 0) > (b.accessoryEditedAt || 0) ? a.accessory : b.accessory,
      accessoryEditedAt: Math.max(a.accessoryEditedAt || 0, b.accessoryEditedAt || 0),
      nickname: (a.nicknameEditedAt || 0) > (b.nicknameEditedAt || 0) ? a.nickname : b.nickname,
      nicknameEditedAt: Math.max(a.nicknameEditedAt || 0, b.nicknameEditedAt || 0),
      unlockedMoves: union(a.unlockedMoves, b.unlockedMoves) })).map(entry => {
    if (entry.preventEvolution) return entry;
    const speciesId = getEvolvedSpeciesId(entry.speciesId, level);
    const nickname = entry.nickname === SPECIES[entry.speciesId]?.name ? SPECIES[speciesId]?.name : entry.nickname;
    return { ...entry, speciesId, nickname };
  });
  return migrateSave(merged);
}
