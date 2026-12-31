import { localDateKey, SANITY_CAPS } from './workoutLog.js';
import { appearance, publicAppearance } from '../data/wardrobe.js';
import { getLevel } from '../state/selectors.js';
import { SPECIES } from '../data/creatures.js';
import { filterChatMessage } from '../net/chatFilter.js';
import { KG_PER_LB, defaultDotsDivision, validBodyweightLbs, validDotsDivision } from './weighIn.js';
import {
  POWER_LIFTS, estimatedPowerKg, fitathlonPowerLifts, powerLift, scoreCardio, scoreDots, scoreVolume,
  validateFitathlonExercise, volumeKg
} from './fitathlonCourses.js';

export const FITATHLON_EVENTS = {
  power: 'Weight Lifted / Power', volume: 'Total Volume', stamina: 'Cardio / Stamina'
};
export const FITATHLON_WINDOWS = { session: 'Single Session', today: 'Today’s Battle', clash: '3-Day Clash', cup: '7-Day Cup' };
export const FITATHLON_FORMATS = { duel: '1v1', pairs: '2v2', trios: '3v3', group: 'Full Group (up to 8)' };
export const CROWN_DURATION = 24 * 60 * 60 * 1000;
export const hasDailyCrown = (fitathlon, now = Date.now()) => (fitathlon?.dailyCrownUntil || 0) > now;

export const FITATHLON_HOURS = { session: 3, today: 24, clash: 72, cup: 168 };
const SEAT_COUNTS = { duel: 2, pairs: 4, trios: 6 };
const EVENT_KEYS = Object.keys(FITATHLON_EVENTS);
const WINDOW_KEYS = Object.keys(FITATHLON_WINDOWS);
const FORMAT_KEYS = Object.keys(FITATHLON_FORMATS);
const NORMALIZATION = { power: 500, volume: 500, stamina: 240 };
const PLACEMENT_POINTS = [100, 80, 65, 50, 40, 30, 20, 10];
const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

export const isFitathlonDate = value => typeof value === 'string' && DATE_KEY.test(value)
  && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
export const fitathlonId = value => typeof value === 'string' && /^[\w-]{1,80}$/.test(value);
export const bounded = (value, max = Number.MAX_SAFE_INTEGER) => typeof value === 'number' && Number.isFinite(value)
  ? Math.min(max, Math.max(0, value)) : 0;
export const fitathlonTime = value => Math.floor(bounded(value, 8.64e15 - CROWN_DURATION));


export function normalizeFitathlonRules(raw = {}) {
  const format = FORMAT_KEYS.includes(raw?.format) ? raw.format : 'duel';
  const mode = format !== 'duel' && raw?.mode === 'teams' ? 'teams' : 'ffa';
  const requested = Number.isInteger(raw?.size) ? raw.size : 8;
  const size = SEAT_COUNTS[format] || (mode === 'teams' ? 2 * Math.min(4, Math.max(2, Math.round(requested / 2)))
    : Math.min(8, Math.max(2, requested)));
  const selected = EVENT_KEYS.filter(event => Array.isArray(raw?.events) && raw.events.includes(event));
  return {
    format, size, mode, events: selected.length === 3 ? selected : [selected[0] || 'power'],
    window: WINDOW_KEYS.includes(raw?.window) ? raw.window : 'today',
    scoring: raw?.scoring === 'dots' || raw?.scoring === 'relative' ? 'dots' : 'open',
    powerFormat: ['big3', 'olympic', 'single'].includes(raw?.powerFormat) ? raw.powerFormat : 'big3',
    singleLift: Object.hasOwn(POWER_LIFTS, raw?.singleLift) ? raw.singleLift : 'squat',
    volumeEquipment: raw?.volumeEquipment === 'free' ? 'free' : 'all'
  };
}

export function encodeFitathlonRules(raw) {
  const rules = normalizeFitathlonRules(raw);
  return 'FIT2-' + [FORMAT_KEYS.indexOf(rules.format), rules.size, Number(rules.mode === 'teams'),
    WINDOW_KEYS.indexOf(rules.window), Number(rules.scoring === 'dots'),
    rules.events.length === 3 ? 3 : EVENT_KEYS.indexOf(rules.events[0]),
    ['big3', 'olympic', 'single'].indexOf(rules.powerFormat), Object.keys(POWER_LIFTS).indexOf(rules.singleLift),
    Number(rules.volumeEquipment === 'free')].join('');
}

export function decodeFitathlonRules(code) {
  const input = String(code ?? '').trim().toUpperCase();
  // Read previous match receipts with their original format and seat counts.
  const legacy = /^FIT1-([0-3])([2-8])([01])([0-3])([01])([1-9A-E])$/.exec(input);
  if (legacy) {
    const [, format, size, teams, window, relative, mask] = legacy;
    const events = ['hustle', ...EVENT_KEYS].filter((_, index) => parseInt(mask, 16) & (1 << index));
    if (events.length !== 1 && events.length !== 3) return null;
    const rules = normalizeFitathlonRules({ format: FORMAT_KEYS[format], size: Number(size), mode: teams === '1' ? 'teams' : 'ffa',
      window: WINDOW_KEYS[window], scoring: relative === '1' ? 'relative' : 'open', events });
    if (rules.size !== Number(size) || Number(rules.mode === 'teams') !== Number(teams)) return null;
    return { ...rules, events, legacy: true, scoring: relative === '1' ? 'relative' : 'open' };
  }
  const parts = /^FIT2-([0-3])([2-8])([01])([0-3])([01])([0-3])([0-2])([0-4])([01])$/.exec(input);
  if (!parts) return null;
  const [, format, size, teams, window, dots, event, power, lift, free] = parts;
  const rules = normalizeFitathlonRules({
    format: FORMAT_KEYS[format], size: Number(size), mode: teams === '1' ? 'teams' : 'ffa',
    window: WINDOW_KEYS[window], scoring: dots === '1' ? 'dots' : 'open', events: event === '3' ? EVENT_KEYS : [EVENT_KEYS[event]],
    powerFormat: ['big3', 'olympic', 'single'][power], singleLift: Object.keys(POWER_LIFTS)[lift],
    volumeEquipment: free === '1' ? 'free' : 'all'
  });
  return encodeFitathlonRules(rules) === input ? rules : null;
}
const STATS_LIMITS = {
  sessions: 14, sets: 4480, weight: SANITY_CAPS.maxWeightLb, estimated1RM: 6500,
  volume: 672000000, minutes: 40320, miles: 33600, calories: 1120000
};

function cleanStats(raw) {
  return Object.fromEntries(Object.entries(STATS_LIMITS).map(([key, cap]) => [key, bounded(raw?.[key], cap)]));
}

function sumStats(a, b) {
  const total = { ...a };
  for (const key of Object.keys(STATS_LIMITS)) {
    total[key] = key === 'weight' || key === 'estimated1RM' ? Math.max(a[key], b[key]) : a[key] + b[key];
  }
  return total;
}

function sessionStats(log) {
  const stats = { ...cleanStats(), sessions: 1, volume: log.tonnage };
  for (const exercise of log.exercises) {
    if (exercise.mode === 'cardio') {
      stats.minutes += exercise.minutes;
      stats.miles += exercise.distanceMiles || 0;
      stats.calories += exercise.calories || 0;
    } else {
      stats.sets += exercise.sets;
      stats.weight = Math.max(stats.weight, exercise.weight);
      const max = exercise.reps === 1 ? exercise.weight : exercise.weight * (1 + exercise.reps / 30);
      stats.estimated1RM = Math.max(stats.estimated1RM, Math.round(max * 10) / 10);
    }
  }
  return stats;
}

function workoutDays(logs, now) {
  const days = new Map();
  const seen = new Set();
  const today = localDateKey(now);
  for (const log of [...logs].sort((a, b) => a.timestamp - b.timestamp || a.id.localeCompare(b.id))) {
    if (log.timestamp > now || !isFitathlonDate(log.date) || log.date > today || !log.exercises.length || seen.has(log.id)) continue;
    seen.add(log.id);
    const day = days.get(log.date) || { logs: [], stats: cleanStats(), session: null };
    if (day.logs.length >= SANITY_CAPS.maxCountedSessionsPerDay) continue;
    day.logs.push(log);
    day.session = sessionStats(log);
    day.stats = sumStats(day.stats, day.session);
    days.set(log.date, day);
  }
  return days;
}


export function buildFitathlonSnapshot(db, now = Date.now()) {
  return { crownUntil: hasDailyCrown(db.fitathlon, now) ? fitathlonTime(db.fitathlon.dailyCrownUntil) : 0 };
}

export function sanitizeFitathlonSnapshot(raw) {
  return { crownUntil: fitathlonTime(raw?.crownUntil) };
}

const text = (value, limit) => typeof value === 'string' ? value.trim().slice(0, limit) : '';
const playerWeight = raw => Number.isFinite(raw) && raw >= 66 * KG_PER_LB && raw <= 250 ? raw : null;

export function fitathlonParticipant(db, id = 'self') {
  const trainer = db.trainer;
  return {
    id, name: trainer.name, appearance: publicAppearance(trainer.appearance, trainer),
    bodyweightKg: validBodyweightLbs(trainer.bodyweightLbs) ? Math.min(250, trainer.bodyweightLbs * KG_PER_LB) : null,
    dotsDivision: trainer.dotsDivision, crownUntil: db.fitathlon.dailyCrownUntil,
    wins: db.fitathlon.wins, streak: db.fitathlon.crownStreak,
    certificates: Array.isArray(db.certificates) ? db.certificates.length : 0,
    party: db.party.slice(0, 4).map(uid => db.roster.find(pet => pet.uid === uid)).filter(Boolean)
      .map(pet => ({ speciesId: pet.speciesId, name: pet.nickname, level: getLevel(db) }))
  };
}

export function sanitizeFitathlonMessages(raw) {
  if (!Array.isArray(raw)) return [];
  const messages = new Map();
  for (const item of raw.slice(-80)) {
    if (!fitathlonId(item?.id) || !fitathlonId(item.senderId)) continue;
    const filtered = filterChatMessage(item.text);
    if (filtered.ok) messages.set(item.id, {
      id: item.id, senderId: item.senderId, text: filtered.text, system: item.system === true,
      at: fitathlonTime(item.at)
    });
  }
  return [...messages.values()];
}

export function sanitizeFitathlonLobby(raw) {
  // Legacy lobbies represented practice sessions with synthetic opponents.
  if (!fitathlonId(raw?.id) || !raw.rules || !['waiting', 'active', 'finished'].includes(raw.status)) return null;
  const rules = normalizeFitathlonRules(raw.rules);
  const participants = new Map();
  const startedAt = raw.status === 'waiting' ? 0 : fitathlonTime(raw.startedAt);
  const endsAt = startedAt ? startedAt + FITATHLON_HOURS[rules.window] * 3600000 : 0;
  if (raw.status !== 'waiting' && !startedAt) return null;
  for (const item of Array.isArray(raw.participants) ? raw.participants : []) {
    if (!fitathlonId(item?.id) || participants.has(item.id) || (item.dev && raw.remote)) continue;
    const look = appearance(item.appearance);
    const party = (Array.isArray(item.party) ? item.party : []).filter(pet => Object.hasOwn(SPECIES, pet?.speciesId)).slice(0, 4);
    participants.set(item.id, {
      id: item.id, name: text(item.name, 24) || 'Trainer', appearance: look, ready: item.ready === true,
      dev: item.dev === true, bodyweightKg: playerWeight(item.bodyweightKg),
      dotsDivision: validDotsDivision(item.dotsDivision) ? item.dotsDivision : defaultDotsDivision(look.gender),
      crownUntil: fitathlonTime(item.crownUntil), wins: Math.floor(bounded(item.wins, 100000)),
      streak: Math.floor(bounded(item.streak, 100000)), certificates: Math.floor(bounded(item.certificates, 8)),
      party: party.map(pet => ({ speciesId: pet.speciesId, name: text(pet.name, 18), level: Math.max(1, Math.floor(bounded(pet.level))) })),
      lockedAt: startedAt && item.lockedAt >= startedAt ? Math.min(endsAt, fitathlonTime(item.lockedAt)) : 0,
      values: Object.fromEntries(EVENT_KEYS.map(event => [event, startedAt ? bounded(item.values?.[event], 1000000) : 0]))
    });
    if (participants.size === rules.size) break;
  }
  const selfId = raw.selfId || 'self';
  if (!participants.has(selfId) || !participants.has(raw.leaderId)) return null;
  if (startedAt && participants.size < 2) return null;
  return {
    id: raw.id, code: fitathlonId(raw.code) ? raw.code : raw.id, status: raw.status, remote: raw.remote === true,
    createdAt: fitathlonTime(raw.createdAt), startedAt, endsAt, finishedAt: fitathlonTime(raw.finishedAt),
    rules, participants: [...participants.values()], selfId, leaderId: raw.leaderId,
    leaderName: participants.get(raw.leaderId).name, isPlayerLeader: selfId === raw.leaderId,
    messages: sanitizeFitathlonMessages(raw.messages)
  };
}

export function fitathlonNotice(lobby, senderId, message, now = Date.now(), system = true) {
  return { ...lobby, messages: sanitizeFitathlonMessages([...lobby.messages, {
    id: 'msg-' + now + '-' + Math.random().toString(36).slice(2, 10), senderId, text: message, at: now, system
  }]) };
}

export function createFitathlonLobby(raw, db, now = Date.now()) {
  const id = 'fit-' + now + '-' + Math.random().toString(36).slice(2, 10);
  const lobby = sanitizeFitathlonLobby({
    id, status: 'waiting', createdAt: now, rules: raw || {}, leaderId: 'self',
    participants: [fitathlonParticipant(db)]
  });
  return fitathlonNotice(lobby, 'self', `${db.trainer.name} joined the lobby!`, now);
}

export const needsWeighIn = rules => rules.events.includes('power') || (rules.events.includes('volume') && rules.scoring === 'dots');

export function fitathlonStartReason(lobby, confirm = false, allowDev = false) {
  if (lobby?.status !== 'waiting' || !lobby.isPlayerLeader) return 'Only the Lobby Leader can start a waiting match.';
  const players = lobby.participants.filter(player => !player.dev || allowDev);
  if (players.length < 2) return 'Waiting for at least 1 other player to join...';
  if (lobby.rules.mode === 'teams' && players.length % 2) return 'Teams need an even number of players.';
  if (needsWeighIn(lobby.rules) && players.some(player => !player.bodyweightKg)) return 'Each player needs a weigh-in in Settings or their Trainer Card.';
  return !confirm && players.some(player => !player.ready) ? 'Wait for everyone to be ready or confirm the roster.' : '';
}

export function beginFitathlon(lobby, now = Date.now(), { confirm = false, allowDev = false } = {}) {
  const reason = fitathlonStartReason(lobby, confirm, allowDev);
  if (reason) return { ok: false, reason };
  const active = sanitizeFitathlonLobby({ ...lobby, status: 'active', startedAt: now,
    participants: lobby.participants.filter(player => !player.dev || allowDev)
      .map(player => ({ ...player, lockedAt: 0, values: {} })) });
  return { ok: true, lobby: fitathlonNotice(active, lobby.leaderId, 'Match started!', now) };
}

export function fitathlonEnded(lobby, now = Date.now()) {
  return lobby?.status === 'finished' || (lobby?.status === 'active' && (now >= lobby.endsAt
    || (lobby.rules.window === 'session' && lobby.participants.every(player => player.lockedAt))));
}

function collectFitathlonLogs(logs, lobby, participant, now) {
  const { rules, startedAt, endsAt } = lobby;
  const cutoff = Math.min(endsAt, now, participant.lockedAt || Infinity);
  const workingSets = new Map();
  const bestLifts = new Map();
  const ids = new Set();
  const seen = new Set();
  let tonnage = 0;
  let cardio = 0;
  for (const log of [...logs].sort((a, b) => a.timestamp - b.timestamp || a.id.localeCompare(b.id))) {
    if (log.timestamp < startedAt || log.timestamp > cutoff || seen.has(log.id)) continue;
    seen.add(log.id);
    const date = localDateKey(log.timestamp);
    const setsByExercise = new Map();
    for (const ex of log.exercises) {
      for (const course of rules.events) {
        if (validateFitathlonExercise(ex, course, rules)) continue;
        if (course === 'power') {
          const lift = powerLift(ex);
          bestLifts.set(lift, Math.max(estimatedPowerKg(ex), bestLifts.get(lift) || 0));
        } else if (course === 'volume') {
          const sets = (workingSets.get(date) || 0) + ex.sets;
          const exercise = ex.name.toLowerCase().replace(/[^a-z0-9]+/g, '');
          const exerciseSets = (setsByExercise.get(exercise) || 0) + ex.sets;
          if (sets > 35 || exerciseSets > 12) continue;
          workingSets.set(date, sets);
          setsByExercise.set(exercise, exerciseSets);
          tonnage += volumeKg(ex);
        } else {
          cardio += scoreCardio(ex);
        }
        ids.add(log.id);
      }
    }
  }
  const total = fitathlonPowerLifts(rules).reduce((sum, lift) => sum + (bestLifts.get(lift) || 0), 0);
  return {
    values: { power: scoreDots(total, participant.bodyweightKg, participant.dotsDivision),
      volume: scoreVolume(tonnage, rules, participant), stamina: cardio },
    logIds: [...ids], workingSets
  };
}

export function fitathlonSubmission(db, lobby, now = Date.now()) {
  const self = lobby.participants.find(player => player.id === lobby.selfId);
  return collectFitathlonLogs(db.workoutLogs || [], lobby, self, now);
}

export function fitathlonWorkingSets(db, lobby, now = Date.now()) {
  return fitathlonSubmission(db, lobby, now).workingSets.get(localDateKey(now)) || 0;
}

export function scoreFitathlon(db, lobby = db.fitathlon?.activeLobby, now = Date.now()) {
  if (!lobby) return null;
  const { rules, participants } = lobby;
  const submission = lobby.status === 'waiting' ? null : fitathlonSubmission(db, lobby, now);
  const players = participants.map(player => {
    const values = player.id === lobby.selfId && submission && !player.lockedAt && lobby.status === 'active'
      ? Object.fromEntries(EVENT_KEYS.map(event => [event, Math.max(submission.values[event], player.values[event])])) : player.values;
    return { ...player, values, contributing: rules.events.some(event => values[event] > 0) };
  });
  const groups = rules.mode === 'teams' && players.length >= 2 ? ['Cyan', 'Gold'].map((name, index) => ({
    id: name, name, members: players.filter((_, seat) => seat % 2 === index)
  })) : players.map(player => ({ id: player.id, name: player.name, members: [player] }));
  for (const group of groups) {
    group.values = Object.fromEntries(rules.events.map(event => [event, Number(group.members.reduce(
      (sum, member) => sum + member.values[event], 0).toFixed(7))]));
    group.eventPoints = Object.fromEntries(rules.events.map(event => [event, 0]));
  }
  for (const event of rules.events) {
    for (const group of groups) {
      if (group.values[event] > 0) {
        group.eventPoints[event] = PLACEMENT_POINTS[groups.filter(other => other.values[event] > group.values[event]).length];
      }
    }
  }
  const tri = rules.events.length === 3;
  for (const group of groups) {
    const complete = group.members.filter(member => rules.events.every(event => member.values[event] > 0)).length;
    group.bonus = tri ? 25 * complete : 0;
    group.score = tri ? Object.values(group.eventPoints).reduce((sum, points) => sum + points, group.bonus)
      : group.values[rules.events[0]];
    group.normalized = tri ? Number(rules.events.reduce((sum, event) => sum + group.values[event] / NORMALIZATION[event], 0).toFixed(7)) : 0;
  }
  const compare = (a, b) => b.score - a.score || b.normalized - a.normalized;
  groups.sort((a, b) => compare(a, b) || a.id.localeCompare(b.id));
  const standings = groups.map(group => ({
    ...group, rank: 1 + groups.filter(other => compare(other, group) < 0).length,
    tied: groups.some(other => other.id !== group.id && compare(other, group) === 0)
  }));
  const self = standings.find(group => group.members.some(member => member.id === lobby.selfId));
  return {
    standings, self, players, contributing: players.some(player => player.id === lobby.selfId && player.contributing),
    logIds: submission?.logIds || [], winner: standings[0]?.score > 0 && !standings[0].tied ? standings[0] : null
  };
}

export function fitathlonWorkoutCredit(logs, entry) {
  return workoutDays(logs, entry.timestamp).get(entry.date)?.logs.some(log => log.id === entry.id) || false;
}

export function fitathlonRecords(logs, now = Date.now()) {
  return [...workoutDays(logs, now).values()].reduce((records, { stats }) => ({
    bestDayVolume: Math.max(records.bestDayVolume, stats.volume),
    bestLiftWeight: Math.max(records.bestLiftWeight, stats.weight),
    bestDayCardio: Math.max(records.bestDayCardio, stats.minutes),
    bestDaySets: Math.max(records.bestDaySets, stats.sets)
  }), { bestDayVolume: 0, bestLiftWeight: 0, bestDayCardio: 0, bestDaySets: 0 });
}


export function fitathlonLogModes(rules) {
  const events = rules?.events || [];
  return [...(events.includes('power') || events.includes('volume') ? ['weighted'] : []),
    ...(events.includes('stamina') ? ['cardio'] : [])];
}
