import { DEFAULT_REGION_ID } from '../data/plans/index.js';
import { validateCartridge } from '../data/plans/cartridge.js';

export const SAVE_KEY = 'liftlings.v1';
export const SAVE_SCHEMA_VERSION = 2;

export function isValidISODate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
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
    customRegions: []
  };
}

export function migrateSave(raw, defaultStart = '2026-12-28') {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || !raw.logs || typeof raw.logs !== 'object') {
    return null;
  }
  const base = createDefaultSave(defaultStart);
  const migrated = {
    ...base,
    ...raw,
    schemaVersion: SAVE_SCHEMA_VERSION,
    pet: raw.pet === 0 || raw.pet === 1 || raw.pet === 2 ? raw.pet : null,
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
    customRegions: Array.isArray(raw.customRegions) ? raw.customRegions.slice() : []
  };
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
  return {
    schemaVersion: s.schemaVersion,
    pet: s.pet,
    level: visits + 1,
    visits,
    regionVisits,
    frontierVisits,
    hearts: s.hearts,
    pastCycles: (s.past || []).length,
    customRegions: (s.customRegions || []).length,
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
    customRegions: (s.customRegions || []).map(c => c.id).sort()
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
  if (raw.schemaVersion != null && raw.schemaVersion !== 1 && raw.schemaVersion !== 2) {
    errors.push(`Unsupported schemaVersion: ${raw.schemaVersion}.`);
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
