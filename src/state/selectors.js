import { getRegionById } from '../data/plans/index.js';
import { findFrontierById } from '../data/frontier.js';
import { BADGE_TIERS, tierForCycleCount } from './schema.js';

export { BADGE_TIERS, tierForCycleCount };

export const FRONTIER_PREFIX = 'frontier:';

export const isFrontierKey = id => typeof id === 'string' && id.startsWith(FRONTIER_PREFIX);
export const frontierKey = fid => FRONTIER_PREFIX + fid;
export const frontierIdFromKey = key => isFrontierKey(key) ? key.slice(FRONTIER_PREFIX.length) : '';

export function getActiveRegion(db) {
  return getRegionById(db.activeRegionId, db.customRegions);
}

export function allEntries(db) {
  const past = (db.past || []).flatMap(p => Object.values(p?.logs || {}));
  const stored = Object.values(db.regionProgress || {}).flatMap(p => Object.values(p?.logs || {}));
  const current = Object.values(db.logs || {});
  const frontier = Array.isArray(db.frontierLogs) ? db.frontierLogs : [];
  return [...past, ...stored, ...current, ...frontier];
}

export const getCount = db => allEntries(db).length;
export const getLevel = db => getCount(db) + 1;
export const getStage = db => +(getLevel(db) >= 5) + +(getLevel(db) >= 11);

export function getSession(db, id, region = getActiveRegion(db)) {
  if (isFrontierKey(id)) {
    const f = findFrontierById(frontierIdFromKey(id));
    if (!f) return null;
    return {
      id: 'F',
      frontierId: f.id,
      name: f.title,
      stamp: f.stamp,
      summary: f.summary,
      optional: false,
      isFrontier: true,
      shortVersion: f.shortVersion,
      exercises: f.exercises
    };
  }
  const match = /^(\d+)([A-Z0-9]+)$/.exec(String(id || ''));
  if (!match) return null;
  const wIdx = Number(match[1]);
  const sId = match[2];
  return region.weeks[wIdx]?.sessions.find(s => s.id === sId) || null;
}

export function parseSessionKey(id) {
  if (isFrontierKey(id)) return { weekIndex: null, sessionId: 'F', frontierId: frontierIdFromKey(id) };
  const match = /^(\d+)([A-Z0-9]+)$/.exec(String(id || ''));
  if (!match) return null;
  return { weekIndex: Number(match[1]), sessionId: match[2], frontierId: null };
}

export function isShortAllowed(db, id, region = getActiveRegion(db)) {
  if (isFrontierKey(id)) return true;
  const parsed = parseSessionKey(id);
  if (!parsed) return false;
  const s = region.weeks[parsed.weekIndex]?.sessions.find(x => x.id === parsed.sessionId);
  if (!s || s.optional) return false;
  return (region.shortVersion?.workouts || region.weeklyGoal).includes(parsed.sessionId);
}

export function getLifts(db, id, short, region = getActiveRegion(db)) {
  const s = getSession(db, id, region);
  if (!s) return [];
  const count = s.shortVersion?.exerciseCount || region.shortVersion?.exerciseCount || 3;
  const sets = s.shortVersion?.setsPerExercise || region.shortVersion?.setsPerExercise || 1;
  return s.exercises.slice(0, short ? count : undefined).map(e => ({
    ...e,
    sets: short ? sets : e.sets
  }));
}

export const totalSets = log => Object.values(log?.sets || {}).filter(x => x?.done).length;

export function isWeekCleared(db, wIdx, region = getActiveRegion(db)) {
  const week = region.weeks[wIdx];
  if (!week) return false;
  const core = region.weeklyGoal.filter(sid => week.sessions.some(s => s.id === sid));
  const required = core.length ? core : week.sessions.filter(s => !s.optional).map(s => s.id);
  return required.length > 0 && required.every(sid => !!db.logs[wIdx + sid]);
}

export function getRegionClears(db, region = getActiveRegion(db)) {
  return region.weeks.filter((_, i) => isWeekCleared(db, i, region)).length;
}

export function getClears(db, region = getActiveRegion(db)) {
  if (db.past?.length) return 6;
  return Math.min(6, getRegionClears(db, region));
}

export function isRegionComplete(db, region = getActiveRegion(db)) {
  return region.weeks.every((_, i) => isWeekCleared(db, i, region));
}

export function getLastSet(db, id, name) {
  if (isFrontierKey(id)) return null;
  const parsed = parseSessionKey(id);
  if (!parsed || parsed.weekIndex <= 0) return null;
  return Object.entries(db.logs || {})
    .filter(([k]) => parseSessionKey(k)?.weekIndex === parsed.weekIndex - 1)
    .map(([, l]) => Object.entries(l.sets || {}).find(([code, x]) => code.endsWith('.0') && x?.done && x?.name === name)?.[1])
    .find(Boolean) || null;
}

export const shortDateISO = d => [
  d.getFullYear(),
  String(d.getMonth() + 1).padStart(2, '0'),
  String(d.getDate()).padStart(2, '0')
].join('-');

export const dayOffset = (startISO, n) => {
  const parts = String(startISO || '').split('-').map(Number);
  if (parts.length !== 3 || parts.some(v => !Number.isFinite(v))) {
    const fallback = new Date();
    return new Date(fallback.getFullYear(), fallback.getMonth(), fallback.getDate() + n, 12, 0, 0, 0);
  }
  // Construct via local calendar Y/M/D at noon so DST spring-forward/fall-back never shifts the date.
  return new Date(parts[0], parts[1] - 1, parts[2] + n, 12, 0, 0, 0);
};

export const shortDate = d => (d.getMonth() + 1) + '.' + d.getDate();
export const periodLabel = (startISO, w) => shortDate(dayOffset(startISO, w * 7)) + '-' + shortDate(dayOffset(startISO, w * 7 + 6));

export function getNextRecoveryDate(db) {
  const previous = Math.max(0, ...allEntries(db).map(v => Number(v?.time) || 0));
  if (!previous) return null;
  const lastVisit = new Date(previous);
  // Pure local calendar increment avoids DST midnight gaps or 23h/25h drift.
  return new Date(lastVisit.getFullYear(), lastVisit.getMonth(), lastVisit.getDate() + 2, 0, 0, 0, 0);
}

export function getRegionCycleCount(db, regionId = db.activeRegionId) {
  return (db.past || []).filter(p => (p?.regionId || 'back-to-bodybuilding-v1') === regionId).length;
}

export function getBadgeRecord(db, regionId, badgeId) {
  return db.badges?.[regionId]?.[badgeId] || null;
}

export function getRegionEarnedBadgeCount(db, regionId, region = getRegionById(regionId, db.customRegions)) {
  if (!region) return 0;
  return (region.badges || []).filter(b => !!getBadgeRecord(db, regionId, b.id)).length;
}

export function getTotalBadges(db) {
  return Object.values(db.badges || {}).reduce((n, m) => n + Object.keys(m || {}).length, 0);
}

export function hasStoryBeat(db, beatKey) {
  return !!db.seenStoryBeats?.[beatKey];
}

export const TRAINER_RANKS = [
  { name: 'Rookie', minVisits: 0, maxVisits: 2 },
  { name: 'Trailblazer', minVisits: 3, maxVisits: 5 },
  { name: 'Circuit Ace', minVisits: 6, maxVisits: 11 },
  { name: 'Regional Champion', minVisits: 12, maxVisits: 23 },
  { name: 'Grand Warden', minVisits: 24, maxVisits: Infinity }
];

export function getTrainerRank(db) {
  const visits = getCount(db);
  const totalBadges = getTotalBadges(db);
  const pastCycles = (db.past || []).length;
  const hasStarlight = Object.values(db.badges || {}).some(m => Object.values(m || {}).some(b => b?.tier === 'starlight'));

  let idx = 0;
  for (let i = 0; i < TRAINER_RANKS.length; i++) {
    if (visits >= TRAINER_RANKS[i].minVisits) idx = i;
  }
  if (hasStarlight || pastCycles >= 2) idx = Math.max(idx, 4);
  else if (pastCycles >= 1) idx = Math.max(idx, 3);

  const rank = TRAINER_RANKS[idx];
  const next = TRAINER_RANKS[idx + 1] || null;
  const progress = next
    ? Math.max(0, Math.min(100, Math.round(((visits - rank.minVisits) / (next.minVisits - rank.minVisits)) * 100)))
    : 100;

  return {
    name: rank.name,
    tierIndex: idx,
    visits,
    level: visits + 1,
    totalBadges,
    pastCycles,
    nextName: next ? next.name : null,
    nextAt: next ? next.minVisits : null,
    progress
  };
}

export function getPartyLiftlings(db) {
  const roster = Array.isArray(db.roster) ? db.roster : [];
  const partyUids = Array.isArray(db.party) ? db.party : [];
  const list = partyUids.map(uid => roster.find(r => r.uid === uid)).filter(Boolean);
  if (!list.length && roster.length) return [roster[0]];
  return list.slice(0, 4);
}

export function getLeadLiftling(db) {
  return getPartyLiftlings(db)[0] || null;
}

export function getLiftlingByUid(db, uid) {
  return (db.roster || []).find(r => r.uid === uid) || null;
}

export function hasSticker(db, stickerId) {
  return Array.isArray(db.stickers) && db.stickers.includes(stickerId);
}

export function getPlacedDecorIds(db) {
  const owned = new Set(db.campDecor?.owned || []);
  return (db.campDecor?.placed || []).filter(id => owned.has(id));
}
