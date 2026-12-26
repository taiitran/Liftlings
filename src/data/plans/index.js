import verdantRaw from './verdant-archipelago.json' with { type: 'json' };
import { normalizeCartridge } from './cartridge.js';
import { cinderforgePeaks } from './cinderforge-peaks.js';
import { galeCoast } from './gale-coast.js';
import { timberTrail } from './timber-trail.js';

export const DEFAULT_REGION_ID = 'back-to-bodybuilding-v1';

export const PREMADE_REGIONS = [
  normalizeCartridge(verdantRaw),
  normalizeCartridge(cinderforgePeaks),
  normalizeCartridge(galeCoast),
  normalizeCartridge(timberTrail)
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
