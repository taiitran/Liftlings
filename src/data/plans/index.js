import verdantRaw from './verdant-archipelago.json' with { type: 'json' };
import { normalizeCartridge } from './cartridge.js';
import { cinderforgePeaks } from './cinderforge-peaks.js';
import { galeCoast } from './gale-coast.js';
import { ironSummit, obsidianFoundry } from './classic-splits.js';
import { timberTrail } from './timber-trail.js';

export const DEFAULT_REGION_ID = 'back-to-bodybuilding-v1';

export const PREMADE_REGIONS = [
  normalizeCartridge({ ...verdantRaw, splitType: 'Full Body', splitSchedule: '2–3 days/wk' }),
  normalizeCartridge({ ...cinderforgePeaks, splitType: 'Push / Pull / Legs', splitSchedule: '3–6 days/wk' }),
  normalizeCartridge({ ...galeCoast, splitType: 'Upper / Lower', splitSchedule: '2–4 days/wk' }),
  normalizeCartridge({ ...timberTrail, splitType: 'Bodyweight / Travel', splitSchedule: 'No machines' }),
  normalizeCartridge(ironSummit),
  normalizeCartridge(obsidianFoundry)
];

export function getAllRegions(customRegions = []) {
  const map = new Map();
  for (const r of PREMADE_REGIONS) map.set(r.id, r);
  for (const raw of customRegions || []) {
    const norm = normalizeCartridge(raw);
    if (norm) map.set(norm.id, norm);
  }
  return [...map.values()];
}

export function getRegionById(id, customRegions = []) {
  return getAllRegions(customRegions).find(r => r.id === id) || PREMADE_REGIONS[0];
}
