import { localDateKey, SANITY_CAPS } from '../training/workoutLog.js';
import {
  bounded, CROWN_DURATION, encodeFitathlonRules, decodeFitathlonRules, fitathlonId, fitathlonEnded,
  fitathlonRecords, fitathlonTime, fitathlonWorkoutCredit, isFitathlonDate, sanitizeFitathlonLobby, scoreFitathlon
} from '../training/fitathlon.js';

export const FITATHLON_TROPHIES = {
  'first-crown': ['First Crown', 'Win your first Fitathlon.'],
  'crown-streak': ['3-Day Crown Streak', 'Win on three consecutive calendar days.'],
  'full-house': ['8-Player Champion', 'Win in an eight-player lobby.'],
  'cardio-king': ['Cardio King', 'Win a solo-event Stamina match.'],
  'heavyweight': ['Heavyweight Crown', 'Win a solo-event Power match.'],
  'tri-event': ['Tri-Event Victor', 'Win a three-event cup.']
};

const ITEMS = {
  treats: { name: 'Grove Treat Bundle', description: '3 Grove Treats for befriending wild Liftlings.', cost: 45, pack: { groveTreat: 3 } },
  dew: { name: 'Clover Dew Bundle', description: '3 Clover Dew for your Pack.', cost: 50, pack: { cloverDew: 3 } },
  tea: { name: 'Warm Tea Bundle', description: '3 Warm Tea for your Pack.', cost: 50, pack: { warmTea: 3 } },
  recovery: { name: 'Recovery Crate', description: '2 Clover Dew and 2 Warm Tea.', cost: 65, pack: { cloverDew: 2, warmTea: 2 } },
  provisions: { name: 'Expedition Pack', description: '2 Grove Treats, 1 Clover Dew, and 1 Warm Tea.', cost: 60, pack: { groveTreat: 2, cloverDew: 1, warmTea: 1 } },
  'double-fp': { name: 'Double-FP Booster', description: 'Doubles participation FP for your next eligible Workout Lab session.', cost: 15, booster: 20 },
  'pr-charm': { name: 'PR Charm', description: 'Adds 60 FP the next time you improve a Fitathlon personal record.', cost: 45, booster: 60 },
  'plaza-track': { name: 'Midnight Track Suit', cost: 280, gear: 'plaza-track' },
  'plaza-cap': { name: 'Cyan Circuit Cap', cost: 180, gear: 'plaza-cap' },
  'plaza-jacket': { name: 'Champion Jacket', cost: 320, gear: 'plaza-jacket' },
  'plaza-scarf': { name: 'Podium Scarf', cost: 200, gear: 'plaza-scarf' },
  'plaza-cloak': { name: 'Stadium Cloak', cost: 360, gear: 'plaza-cloak' },
  'plaza-band': { name: 'Victory Headband', cost: 180, gear: 'plaza-band' },
  'plaza-cape': { name: 'Gold Medal Cape', cost: 260, gear: 'plaza-cape' }
};

const FEATURED = ['plaza-track', 'plaza-cap', 'plaza-jacket', 'plaza-scarf', 'plaza-cloak', 'plaza-band', 'plaza-cape'];
const PACK_ROTATION = ['recovery', 'provisions', 'recovery', 'provisions', 'recovery', 'provisions', 'recovery'];
const PODIUM = [0, 300, 120, 60];
const byTime = (a, b) => a.at - b.at || a.id.localeCompare(b.id);
const compareDuplicates = (a, b) => byTime(b, a) || JSON.stringify(b).localeCompare(JSON.stringify(a));
const logId = id => typeof id === 'string' && id.trim() && id.length <= 64;
const unique = (entries, key = entry => entry.id) => [...new Map(entries.map(entry => [key(entry), entry])).values()];
const sourceArray = value => Array.isArray(value) ? value : [];

export function fitathlonShopStock(at = Date.now()) {
  const date = typeof at === 'string' && isFitathlonDate(at) ? at : localDateKey(at);
  const weekday = new Date(date).getUTCDay();
  const ids = [weekday % 2 ? 'tea' : 'dew', 'treats', 'double-fp', 'pr-charm', PACK_ROTATION[weekday], FEATURED[weekday]];
  return ids.map(id => ({ id, ...ITEMS[id], featured: id === FEATURED[weekday] }));
}

function cleanMatch(raw) {
  if (!fitathlonId(raw?.id) || !fitathlonTime(raw.at) || !isFitathlonDate(raw.date)) return null;
  const { id, date } = raw;
  const at = fitathlonTime(raw.at);
  if (raw.qa === true) return { id, at, date, qa: true, rank: 1, winner: String(raw.winner || 'Trainer').slice(0, 32), points: 500 };
  const rules = decodeFitathlonRules(raw.code);
  if (!rules || !Number.isInteger(raw.rank) || raw.rank < 1 || raw.rank > (rules.mode === 'teams' ? 2 : rules.size)) return null;
  const logIds = [...new Set(sourceArray(raw.logIds).filter(logId))].sort();
  if (!logIds.length && rules.legacy) return null;
  const tied = raw.tied === true;
  return {
    id, at, date, rank: raw.rank, tied, logIds, code: raw.code,
    participantCount: Number.isInteger(raw.participantCount) && raw.participantCount >= 2 && raw.participantCount <= rules.size
      ? raw.participantCount : rules.size,
    winner: String(raw.winner || '').slice(0, 72),
    points: !logIds.length || (tied && raw.rank === 1) ? 0 : PODIUM[raw.rank] || 0
  };
}

function cleanCredit(raw) {
  if (!logId(raw?.id) || !fitathlonTime(raw.at) || !isFitathlonDate(raw.date)) return null;
  return {
    id: raw.id, at: fitathlonTime(raw.at), date: raw.date,
    boosters: [...new Set(sourceArray(raw.boosters).filter(pair => typeof pair === 'string' &&
      /^\d{4}-\d{2}-\d{2}:(double-fp|pr-charm)$/.test(pair)))].sort()
  };
}

function purchaseIntents(raw) {
  const intents = [];
  for (const [date, purchases] of Object.entries(raw || {})) {
    if (!isFitathlonDate(date)) continue;
    const stock = fitathlonShopStock(date);
    for (const item of stock) {
      if (!Array.isArray(purchases) && fitathlonTime(purchases?.[item.id])) {
        intents.push({ at: fitathlonTime(purchases[item.id]), date, item, id: date + ':' + item.id });
      }
    }
  }
  return intents.sort(byTime);
}

function crownRun(wins, now) {
  const dates = [...new Set(wins.map(result => result.date))].sort();
  let previous = null;
  let run = 0;
  let best = 0;
  for (const date of dates) {
    const yesterday = new Date(Date.parse(date) - CROWN_DURATION).toISOString().slice(0, 10);
    run = yesterday === previous ? run + 1 : 1;
    best = Math.max(best, run);
    previous = date;
  }
  const date = localDateKey(now);
  const yesterday = new Date(Date.parse(date) - CROWN_DURATION).toISOString().slice(0, 10);
  return { streak: previous === date || previous === yesterday ? run : 0, best };
}

function wonMatch(match) {
  return match.rank === 1 && !match.tied && (match.qa || match.logIds.length > 0);
}

function trophyIds(wins, best) {
  const rules = wins.filter(match => !match.qa).map(match => decodeFitathlonRules(match.code));
  return [
    wins.length && 'first-crown', best >= 3 && 'crown-streak', wins.some(match => match.participantCount === 8) && 'full-house',
    rules.some(rule => rule.events.length === 1 && rule.events[0] === 'stamina') && 'cardio-king',
    rules.some(rule => rule.events.length === 1 && rule.events[0] === 'power') && 'heavyweight',
    rules.some(rule => rule.events.length === 3) && 'tri-event'
  ].filter(Boolean);
}

function replayEconomy(matches, credits, intents) {
  let points = 0;
  const accepted = {};
  const availableBoosters = new Set();
  const ownedGear = new Set();
  const dailyCredits = new Map();
  const timeline = [
    ...credits.map(credit => ({ ...credit, type: 0 })),
    ...matches.map(match => ({ ...match, type: 1 })),
    ...intents.map(intent => ({ ...intent, type: 2 }))
  ].sort((a, b) => a.at - b.at || a.type - b.type || a.id.localeCompare(b.id));

  for (const event of timeline) {
    if (event.type === 0) {
      const count = dailyCredits.get(event.date) || 0;
      if (count >= SANITY_CAPS.maxCountedSessionsPerDay) continue;
      dailyCredits.set(event.date, count + 1);
      points += 20;
      for (const booster of event.boosters) {
        if (availableBoosters.delete(booster)) points += ITEMS[booster.split(':')[1]].booster;
      }
    } else if (event.type === 1) {
      points += event.points;
    } else {
      const { item, date, at, id } = event;
      if (points < item.cost || (item.gear && ownedGear.has(item.gear))) continue;
      points -= item.cost;
      (accepted[date] ??= {})[item.id] = at;
      if (item.gear) ownedGear.add(item.gear);
      if (item.booster) availableBoosters.add(id);
    }
  }
  return { points, accepted, availableBoosters };
}

function validMatchHistory(raw) {
  const submitted = unique(sourceArray(raw).map(cleanMatch).filter(Boolean).sort(compareDuplicates)).sort(byTime);
  const used = new Set();
  return submitted.filter(match => {
    if (match.qa) return true;
    if (match.logIds.length && match.logIds.every(id => used.has(id))) return false;
    for (const id of match.logIds) used.add(id);
    return true;
  });
}

export function sanitizeFitathlon(raw, logs = [], now = Date.now()) {
  const matchHistory = validMatchHistory(raw?.matchHistory);
  const workoutCredits = unique(sourceArray(raw?.workoutCredits).map(cleanCredit).filter(Boolean)
    .sort(compareDuplicates)).sort(byTime);
  const intents = purchaseIntents(raw?.shopPurchasesByDate);
  const economy = replayEconomy(matchHistory, workoutCredits, intents);
  const wins = matchHistory.filter(wonMatch);
  const crownClearedAt = fitathlonTime(raw?.crownClearedAt);
  const reigning = wins.at(-1);
  const activeLobby = sanitizeFitathlonLobby(raw?.activeLobby);
  const { streak, best } = crownRun(wins, now);
  const records = fitathlonRecords(logs, now);
  for (const key of Object.keys(records)) records[key] = Math.max(records[key], bounded(raw?.records?.[key]));
  return {
    points: economy.points, dailyCrownUntil: reigning && reigning.at > crownClearedAt ? reigning.at + CROWN_DURATION : 0,
    crownStreak: streak, bestCrownStreak: best, wins: wins.length,
    activeLobby: activeLobby && !matchHistory.some(match => match.id === activeLobby.id) ? activeLobby : null,
    lobbyUpdatedAt: fitathlonTime(raw?.lobbyUpdatedAt),
    matchHistory, trophies: trophyIds(wins, best), records,
    shopPurchasesByDate: economy.accepted, workoutCredits, crownClearedAt
  };
}

export function currentCrownStreak(fitathlon, now = Date.now()) {
  return crownRun(fitathlon.matchHistory.filter(wonMatch), now).streak;
}

export function fitathlonWorkoutReward(db, entry) {
  const { fitathlon, workoutLogs } = db;
  const logs = [...workoutLogs, entry];
  if (!fitathlonWorkoutCredit(logs, entry) || fitathlon.workoutCredits.some(credit => credit.id === entry.id)) return fitathlon;
  const { availableBoosters } = replayEconomy(fitathlon.matchHistory, fitathlon.workoutCredits, purchaseIntents(fitathlon.shopPurchasesByDate));
  const improved = Object.entries(fitathlonRecords(logs, entry.timestamp)).some(([key, score]) => score > fitathlon.records[key]);
  const boosters = [];
  for (const item of ['double-fp', 'pr-charm']) {
    const available = [...availableBoosters].find(id => id.endsWith(':' + item)
      && fitathlon.shopPurchasesByDate[id.split(':')[0]][item] < entry.timestamp);
    if (available && (item !== 'pr-charm' || improved)) boosters.push(available);
  }
  return { ...fitathlon, workoutCredits: [...fitathlon.workoutCredits, { id: entry.id, at: entry.timestamp, date: entry.date, boosters }] };
}

export function lobbyProgress(db, now = Date.now()) {
  const scores = scoreFitathlon(db, db.fitathlon.activeLobby, now);
  const lobby = db.fitathlon.activeLobby;
  const reason = !scores ? 'Start a lobby first.' : !fitathlonEnded(lobby, now)
    || (lobby.remote && lobby.status !== 'finished') ? 'The match is still in progress.' : '';
  return { scores, reason };
}

export function settleFitathlon(db, now = Date.now()) {
  const { scores, reason } = lobbyProgress(db, now);
  if (reason) return { ok: false, reason };
  const lobby = db.fitathlon.activeLobby;
  const consumed = new Set(db.fitathlon.matchHistory.flatMap(match => match.logIds || []));
  const logIds = scores.contributing ? scores.logIds.filter(id => !consumed.has(id)) : [];
  const wasLocked = lobby.rules.window === 'session' && lobby.participants.every(player => player.lockedAt);
  const at = lobby.finishedAt || (wasLocked ? Math.max(...lobby.participants.map(player => player.lockedAt)) : lobby.endsAt);
  const match = cleanMatch({
    id: lobby.id, at, date: localDateKey(at), rank: scores.self.rank, tied: scores.self.tied,
    logIds, code: encodeFitathlonRules(lobby.rules), winner: scores.winner?.name, participantCount: lobby.participants.length
  });
  return {
    ok: true, match,
    fitathlon: sanitizeFitathlon({
      ...db.fitathlon, activeLobby: null, lobbyUpdatedAt: Math.max(now, db.fitathlon.lobbyUpdatedAt + 1),
      matchHistory: [...db.fitathlon.matchHistory, match]
    }, db.workoutLogs, now)
  };
}

export function simulateFitathlonWin(db, now = Date.now()) {
  const match = {
    id: 'qa-' + now + '-' + Math.random().toString(36).slice(2, 10),
    at: now, date: localDateKey(now), qa: true, winner: db.trainer.name
  };
  return sanitizeFitathlon({ ...db.fitathlon, matchHistory: [...db.fitathlon.matchHistory, match] }, db.workoutLogs, now);
}

export function fitathlonGearOwned(fitathlon, id) {
  return Boolean(Object.values(fitathlon?.shopPurchasesByDate || {}).some(items =>
    Object.keys(items).some(item => ITEMS[item]?.gear === id)));
}

export function fitathlonShopStatus(fitathlon, item, now = Date.now()) {
  if (item.gear && fitathlonGearOwned(fitathlon, item.gear)) return 'Owned';
  if (fitathlon.shopPurchasesByDate[localDateKey(now)]?.[item.id]) return 'Bought today';
  return fitathlon.points < item.cost ? 'Need ' + (item.cost - fitathlon.points) + ' more FP' : '';
}

function packGrants(fitathlon) {
  const grants = { groveTreat: 0, cloverDew: 0, warmTea: 0 };
  for (const { item } of purchaseIntents(fitathlon?.shopPurchasesByDate)) {
    for (const [key, qty] of Object.entries(item.pack || {})) grants[key] += qty;
  }
  return grants;
}

export function reconcileFitathlonPack(inventory, previous, next) {
  const before = packGrants(previous);
  const after = packGrants(next);
  const pack = { ...inventory };
  for (const id of Object.keys(after)) pack[id] = Math.max(0, (pack[id] || 0) + after[id] - before[id]);
  return pack;
}

export function buyFitathlonPrize(db, id, now = Date.now()) {
  const item = fitathlonShopStock(now).find(reward => reward.id === id);
  if (!item) return { ok: false, reason: 'This prize is out of rotation.' };
  const reason = fitathlonShopStatus(db.fitathlon, item, now);
  if (reason) return { ok: false, reason };
  const date = localDateKey(now);
  const byDate = db.fitathlon.shopPurchasesByDate;
  const fitathlon = sanitizeFitathlon({
    ...db.fitathlon, shopPurchasesByDate: { ...byDate, [date]: { ...byDate[date], [id]: now } }
  }, db.workoutLogs, now);
  return {
    ok: true, item, fitathlon,
    inventory: reconcileFitathlonPack(db.inventory, db.fitathlon, fitathlon)
  };
}

export function fitathlonHallLeader(db, profiles, now = Date.now()) {
  const self = { name: db.trainer.name, until: db.fitathlon.dailyCrownUntil };
  return [self, ...profiles.map(profile => ({ name: profile.name, until: profile.snapshot.crownUntil }))]
    .filter(champion => champion.until > now && champion.until <= now + CROWN_DURATION)
    .sort((a, b) => b.until - a.until || a.name.localeCompare(b.name))[0] || null;
}

export function mergeFitathlon(older, newer, logs, now = Date.now()) {
  const sameLobby = older.activeLobby && newer.activeLobby && older.activeLobby.id === newer.activeLobby.id;
  const order = { waiting: 0, active: 1, finished: 2 };
  const lobbyOrder = (sameLobby && order[older.activeLobby.status] - order[newer.activeLobby.status])
    || older.lobbyUpdatedAt - newer.lobbyUpdatedAt;
  const latestLobby = lobbyOrder > 0 || (lobbyOrder === 0 && String(older.activeLobby?.id || '').localeCompare(newer.activeLobby?.id || '') > 0)
    ? older : newer;
  const purchases = unique([
    ...purchaseIntents(older.shopPurchasesByDate), ...purchaseIntents(newer.shopPurchasesByDate)
  ].sort((a, b) => byTime(b, a)));
  const shopPurchasesByDate = {};
  for (const { date, at, item } of purchases) (shopPurchasesByDate[date] ??= {})[item.id] = at;
  const records = Object.fromEntries(Object.keys(newer.records).map(key => [key, Math.max(older.records[key], newer.records[key])]));
  return sanitizeFitathlon({
    ...latestLobby, lobbyUpdatedAt: Math.max(older.lobbyUpdatedAt, newer.lobbyUpdatedAt), shopPurchasesByDate, records,
    matchHistory: [...older.matchHistory, ...newer.matchHistory],
    workoutCredits: [...older.workoutCredits, ...newer.workoutCredits],
    crownClearedAt: Math.max(older.crownClearedAt, newer.crownClearedAt)
  }, logs, now);
}
