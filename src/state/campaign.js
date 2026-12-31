import { defaultDotsDivision, validBodyweightLbs, validDotsDivision } from '../training/weighIn.js';
import { appearance, legacyStyle } from '../data/wardrobe.js';
import { CHAPTERS, GUILD_TITLES, RIVAL_TYPES, TRAINER_ACCENTS } from '../data/campaign.js';
import { allEntries, getTotalBadges, totalSets } from './selectors.js';

const DAY = 86400000;
const choice = (options, value, fallback) => Object.hasOwn(options, value) ? value : fallback;
const cleanName = (value, fallback, max) => typeof value === 'string'
  ? value.replace(/\s+/g, ' ').trim().slice(0, max) || fallback
  : fallback;
const count = value => Number.isSafeInteger(value) && value > 0 ? value : 0;
const timestamp = value => count(value) <= 8.64e15 ? count(value) : 0;

export function sanitizeTrainer(raw, legacyName) {
  const look = appearance(raw?.appearance, { style: raw?.style, accent: raw?.accent });
  return {
    name: cleanName(raw?.name, cleanName(legacyName, 'Trainer', 24), 24),
    appearance: look,
    bodyweightLbs: validBodyweightLbs(raw?.bodyweightLbs) ? raw.bodyweightLbs : null,
    dotsDivision: validDotsDivision(raw?.dotsDivision) ? raw.dotsDivision : defaultDotsDivision(look.gender),
    weighInEditedAt: timestamp(raw?.weighInEditedAt),
    appearanceEditedAt: timestamp(raw?.appearanceEditedAt ?? raw?.editedAt),
    identityEditedAt: timestamp(raw?.identityEditedAt ?? raw?.editedAt),
    style: legacyStyle(raw?.style) || 'cap',
    accent: choice(TRAINER_ACCENTS, raw?.accent, 'fern'),
    title: choice(GUILD_TITLES, raw?.title, 'newcomer'),
    editedAt: timestamp(raw?.editedAt)
  };
}

export function sanitizeRival(raw) {
  return {
    name: cleanName(raw?.name, 'Koa', 24),
    appearance: appearance(raw?.appearance, { archetype: choice(RIVAL_TYPES, raw?.archetype, 'lifter') }),
    appearanceEditedAt: timestamp(raw?.appearanceEditedAt ?? raw?.editedAt),
    identityEditedAt: timestamp(raw?.identityEditedAt ?? raw?.editedAt),
    archetype: choice(RIVAL_TYPES, raw?.archetype, 'lifter'),
    editedAt: timestamp(raw?.editedAt)
  };
}

export function createStory() {
  return { introComplete: false, qualified: [], claimed: {} };
}

function workoutDay(log) {
  const time = timestamp(Number(log?.time));
  if (!time) return null;
  const date = new Date(time);
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY;
}

function readTraining(save) {
  const visits = allEntries(save).filter(log => log && typeof log === 'object');
  const dated = visits.map(log => ({ log, day: workoutDay(log) })).filter(entry => entry.day != null);
  const days = [...new Set(dated.map(entry => entry.day))].sort((a, b) => a - b);
  let week = 0;
  let first = 0;
  for (const [last, day] of days.entries()) {
    while (day - days[first] >= 7) first++;
    week = Math.max(week, last - first + 1);
  }
  const lastDay = days.at(-1);
  const recent = lastDay == null ? visits.slice(-7) : dated.filter(entry => lastDay - entry.day < 7).map(entry => entry.log);
  return {
    metrics: { visits: visits.length, week, badges: getTotalBadges(save) },
    recent: {
      visits: recent.length, sets: recent.reduce((sum, log) => sum + totalSets(log), 0),
      days: days.filter(day => lastDay - day < 7).length
    }
  };
}

export function qualifyStory(save, story = save.story, training = readTraining(save)) {
  const qualified = CHAPTERS.filter(chapter => story.claimed[chapter.id] || story.qualified.includes(chapter.id)
    || chapter.paths.some(path => training.metrics[path.metric] >= path.goal)).map(chapter => chapter.id);
  return qualified.length === story.qualified.length && qualified.every((id, i) => id === story.qualified[i])
    ? story : { ...story, qualified };
}

export function hydrateStory(raw, save, returning) {
  const claimed = {};
  for (const chapter of CHAPTERS) {
    const entry = raw?.claimed?.[chapter.id];
    if (!timestamp(entry?.at)) continue;
    claimed[chapter.id] = {
      at: entry.at,
      visits: count(entry.visits), days: count(entry.days), sets: count(entry.sets),
      rivalVisits: count(entry.rivalVisits), rivalSets: count(entry.rivalSets)
    };
  }
  const qualified = Array.isArray(raw?.qualified)
    ? CHAPTERS.filter(chapter => raw.qualified.includes(chapter.id)).map(chapter => chapter.id)
    : [];
  return qualifyStory(save, { introComplete: raw?.introComplete === true || returning, qualified, claimed });
}

export function getCampaign(save) {
  const training = readTraining(save);
  const story = qualifyStory(save, save.story, training);
  const earned = CHAPTERS.filter(chapter => story.claimed[chapter.id]);
  const chapter = CHAPTERS.find(chapter => !story.claimed[chapter.id]);
  return {
    chapter,
    number: chapter ? CHAPTERS.indexOf(chapter) + 1 : CHAPTERS.length,
    ready: Boolean(chapter && story.qualified.includes(chapter.id)),
    paths: (chapter?.paths || []).map(path => ({ ...path, value: training.metrics[path.metric] })),
    earned,
    xp: earned.reduce((total, item) => total + item.xp, 0),
    stamps: earned.reduce((total, item) => total + item.stamps, 0)
  };
}

export function getEncounterStats(save, chapter) {
  const recorded = save.story.claimed[chapter.id];
  if (recorded) return recorded;
  const { recent } = readTraining(save);
  const rival = RIVAL_TYPES[save.rival.archetype];
  const rivalVisits = Math.min(4, Math.max(1, Math.ceil(recent.visits / 2), rival.visits - 1 + Math.floor(CHAPTERS.indexOf(chapter) / 2)));
  return { ...recent, rivalVisits, rivalSets: rivalVisits * rival.setsPerVisit };
}
