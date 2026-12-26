import { DEFAULT_REGION_ID, getRegionById } from '../data/plans/index.js';
import { normalizeCartridge, validateCartridge } from '../data/plans/cartridge.js';
import { findFrontierById } from '../data/frontier.js';
import { SAVE_KEY, createDefaultSave, migrateSave } from './schema.js';
import {
  isFrontierKey,
  frontierIdFromKey,
  getActiveRegion,
  isRegionComplete,
  shortDateISO,
  totalSets
} from './selectors.js';

export function createStore(storage = globalThis.localStorage) {
  let db = createDefaultSave();
  let writeError = false;

  try {
    const raw = storage?.getItem?.(SAVE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const migrated = migrateSave(parsed);
      if (migrated) db = migrated;
    }
  } catch {
    writeError = true;
  }

  function persist() {
    try {
      storage?.setItem?.(SAVE_KEY, JSON.stringify(db));
      writeError = false;
      return true;
    } catch {
      writeError = true;
      return false;
    }
  }

  function getDb() { return db; }
  function hasWriteError() { return writeError; }

  function replaceDb(next, { persistNow = true } = {}) {
    const migrated = migrateSave(next);
    if (!migrated) return false;
    db = migrated;
    return persistNow ? persist() : true;
  }

  function applyExternalStorage(newValue, activeDraftKey = null) {
    let incoming;
    try {
      incoming = JSON.parse(newValue);
    } catch {
      return { ok: false, reason: 'bad-json' };
    }
    const migrated = migrateSave(incoming);
    if (!migrated) return { ok: false, reason: 'invalid-shape' };
    const activeDraft = activeDraftKey && db.drafts[activeDraftKey] ? db.drafts[activeDraftKey] : null;
    db = migrated;
    if (activeDraft) {
      db.drafts[activeDraftKey] = activeDraft;
      return { ok: true, preservedDraft: true };
    }
    return { ok: true, preservedDraft: false };
  }

  function splitDrafts(drafts) {
    const regionDrafts = {};
    const frontierDrafts = {};
    for (const [k, v] of Object.entries(drafts || {})) {
      if (isFrontierKey(k)) frontierDrafts[k] = v;
      else regionDrafts[k] = v;
    }
    return { regionDrafts, frontierDrafts };
  }

  function switchRegion(targetRegionId) {
    const target = getRegionById(targetRegionId, db.customRegions);
    if (!target || target.id === db.activeRegionId) return { ok: false, region: getActiveRegion(db) };

    const { regionDrafts, frontierDrafts } = splitDrafts(db.drafts);
    const currentId = db.activeRegionId || DEFAULT_REGION_ID;
    const prevRegionProgress = { ...(db.regionProgress || {}) };
    prevRegionProgress[currentId] = {
      week: db.week,
      start: db.start,
      logs: { ...db.logs },
      refs: { ...db.refs },
      drafts: regionDrafts
    };

    const incoming = prevRegionProgress[target.id];
    delete prevRegionProgress[target.id];

    const nextWeek = incoming && Number.isInteger(incoming.week)
      ? Math.max(0, Math.min(target.weeks.length - 1, incoming.week))
      : 0;

    db = {
      ...db,
      activeRegionId: target.id,
      week: nextWeek,
      start: incoming?.start || shortDateISO(new Date()),
      logs: incoming?.logs ? { ...incoming.logs } : {},
      refs: incoming?.refs ? { ...incoming.refs } : {},
      drafts: { ...frontierDrafts, ...(incoming?.drafts || {}) },
      regionProgress: prevRegionProgress
    };
    persist();
    return { ok: true, region: target };
  }

  function startNewCycle() {
    const region = getActiveRegion(db);
    if (!isRegionComplete(db, region)) return false;
    db.past ??= [];
    db.past.push({
      regionId: region.id,
      regionName: region.regionName,
      logs: db.logs,
      refs: db.refs,
      start: db.start,
      completedAt: Date.now()
    });
    const { frontierDrafts } = splitDrafts(db.drafts);
    db.week = 0;
    db.start = shortDateISO(new Date());
    db.logs = {};
    db.refs = {};
    db.drafts = frontierDrafts;
    return persist();
  }

  function finishWorkout(id) {
    const d = db.drafts[id];
    if (!d || !totalSets(d)) return null;

    if (isFrontierKey(id)) {
      const fid = frontierIdFromKey(id);
      const frontier = findFrontierById(fid);
      if (!frontier) return null;
      const record = JSON.parse(JSON.stringify(d));
      record.id = `${fid}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      record.frontierId = fid;
      record.title = frontier.title;
      record.stamp = frontier.stamp;
      record.time = Date.now();
      delete record.rest;
      for (const k in record.sets) if (!record.sets[k].done) delete record.sets[k];

      db.frontierLogs ??= [];
      db.frontierStamps ??= [];
      db.frontierLogs.push(record);
      db.frontierStamps.push({
        id: record.id,
        frontierId: fid,
        title: frontier.title,
        stamp: frontier.stamp,
        time: record.time
      });
      delete db.drafts[id];
      if (!persist()) {
        db.frontierLogs.pop();
        db.frontierStamps.pop();
        db.drafts[id] = d;
        return null;
      }
      return { kind: 'frontier', record, frontier };
    }

    if (db.logs[id]) return null;
    const record = JSON.parse(JSON.stringify(d));
    record.time = Date.now();
    delete record.rest;
    for (const k in record.sets) if (!record.sets[k].done) delete record.sets[k];

    db.logs[id] = record;
    delete db.drafts[id];
    if (!persist()) {
      delete db.logs[id];
      db.drafts[id] = d;
      return null;
    }
    return { kind: 'region', record };
  }

  function saveCustomRegion(rawCartridge) {
    const res = validateCartridge(rawCartridge);
    if (!res.ok) return res;
    const norm = normalizeCartridge({ ...res.cartridge, kind: 'region' });
    db.customRegions ??= [];
    const idx = db.customRegions.findIndex(r => r.id === norm.id);
    if (idx >= 0) db.customRegions[idx] = norm;
    else db.customRegions.push(norm);
    persist();
    return { ok: true, errors: [], cartridge: norm };
  }

  function deleteCustomRegion(regionId) {
    if (db.activeRegionId === regionId) switchRegion(DEFAULT_REGION_ID);
    db.customRegions = (db.customRegions || []).filter(r => r.id !== regionId);
    if (db.regionProgress?.[regionId]) delete db.regionProgress[regionId];
    return persist();
  }

  return {
    getDb,
    hasWriteError,
    save: persist,
    replaceDb,
    applyExternalStorage,
    switchRegion,
    startNewCycle,
    finishWorkout,
    saveCustomRegion,
    deleteCustomRegion
  };
}
