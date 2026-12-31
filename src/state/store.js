import { GEAR, SLOTS, legacyLook, rivalPreset, gearFor } from '../data/wardrobe.js';
import { wardrobe } from './wardrobe.js';
import { buyFitathlonPrize, fitathlonWorkoutReward, settleFitathlon, simulateFitathlonWin } from './fitathlon.js';
import {
  beginFitathlon, createFitathlonLobby, fitathlonEnded, fitathlonNotice, fitathlonParticipant,
  fitathlonSubmission, fitathlonWorkingSets, normalizeFitathlonRules, sanitizeFitathlonLobby
} from '../training/fitathlon.js';
import { validateFitathlonWorkout } from '../training/fitathlonCourses.js';
import { filterChatMessage } from '../net/chatFilter.js';
import { CONTROL_MODES } from '../world/controls.js';
import { STORY_MAPS } from '../world/maps.js';
import { sanitizeLiftlingCondition } from './liftlingCondition.js';
import { DEFAULT_REGION_ID, getRegionById } from '../data/plans/index.js';
import { normalizeCartridge, validateCartridge } from '../data/plans/cartridge.js';
import { findFrontierById } from '../data/frontier.js';
import {
  CAMP_DECOR,
  MANUALS,
  MOVES,
  SHOP_ITEMS,
  SPECIES,
  STICKERS,
  createLiftlingInstance,
  getEvolvedSpeciesId,
  getNewlyUnlockedMoves,
  getStarterSpeciesId,
  isManualCompatible
} from '../data/creatures.js';
import {
  PLAZA_TITLES,
  RAID_STRIKE_DAMAGE,
  applyRaidStrikeToBoss,
  ensureLocalBossForWeek,
  getIsoWeekKey,
  getWeeklyTitan,
  makeVisitFingerprint
} from '../data/raids.js';
import {
  createWorkoutLogEntry,
  WORKOUT_PROGRAM_PRESETS,
  sanitizeWorkoutRoutine,
  sanitizeVersusRecords,
  summarizeRollingWindow
} from '../training/workoutLog.js';
import {
  SAVE_KEY,
  BADGE_TIERS,
  VALID_DIRS,
  VALID_MAPS,
  createDefaultSave,
  migrateSave,
  tierForCycleCount
} from './schema.js';
import { getCampaign, getEncounterStats, qualifyStory, sanitizeRival, sanitizeTrainer } from './campaign.js';
import {
  isFrontierKey,
  frontierIdFromKey,
  getActiveRegion,
  getLevel,
  getPartyLiftlings,
  getRegionCycleCount,
  isRegionComplete,
  isWeekCleared,
  parseSessionKey,
  shortDateISO,
  totalSets
} from './selectors.js';

export function createStore(storage = globalThis.localStorage) {
  let db = createDefaultSave();
  let writeError = false;
  let lastSaved = '';
  const saveListeners = new Set();

  try {
    const raw = storage?.getItem?.(SAVE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const migrated = migrateSave(parsed);
      if (migrated) {
        db = migrated;
        lastSaved = JSON.stringify(db);
      }
    }
  } catch {
    writeError = true;
  }

  function persist({ fromCloud = false } = {}) {
    let serialized;
    const story = qualifyStory(db);
    try {
      serialized = JSON.stringify({ ...db, story });
      storage?.setItem?.(SAVE_KEY, serialized);
      writeError = false;
    } catch {
      writeError = true;
      return false;
    }
    db.story = story;
    const changed = serialized !== lastSaved;
    lastSaved = serialized;
    if (changed && !fromCloud) saveListeners.forEach(listener => listener());
    return true;
  }

  function getDb() { return db; }
  function hasWriteError() { return writeError; }

  function replaceDb(next, { persistNow = true, fromCloud = false } = {}) {
    const migrated = migrateSave(next);
    if (!migrated) return false;
    const previous = db;
    db = migrated;
    if (!persistNow || persist({ fromCloud })) return true;
    db = previous;
    return false;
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
    lastSaved = JSON.stringify(db);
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

  function discoverSpeciesInternal(speciesId) {
    if (!speciesId || !SPECIES[speciesId]) return false;
    db.discoveredSpecies ??= [];
    if (db.discoveredSpecies.includes(speciesId)) return false;
    db.discoveredSpecies.push(speciesId);
    return true;
  }

  function discoverSpecies(speciesId) {
    const added = discoverSpeciesInternal(speciesId);
    if (added) persist();
    return added;
  }

  function isSpeciesDiscovered(speciesId) {
    return (db.discoveredSpecies || []).includes(speciesId);
  }

  function getPendingEvolutions() {
    return (db.pendingEvolutions || []).slice();
  }

  function completePendingEvolution(uid) {
    const list = db.pendingEvolutions || [];
    const idx = list.findIndex(e => e.uid === uid);
    if (idx < 0) return null;
    const [done] = list.splice(idx, 1);
    db.pendingEvolutions = list;
    const inst = (db.roster || []).find(r => r.uid === uid);
    if (inst && SPECIES[done.toSpeciesId]) {
      const oldName = SPECIES[inst.speciesId]?.name;
      inst.speciesId = done.toSpeciesId;
      inst.abilityId = SPECIES[done.toSpeciesId].abilityId;
      if (inst.nickname === oldName) inst.nickname = SPECIES[done.toSpeciesId].name;
    }
    discoverSpeciesInternal(done.toSpeciesId);
    persist();
    return done;
  }

  function cancelPendingEvolution(uid) {
    const list = db.pendingEvolutions || [];
    const idx = list.findIndex(e => e.uid === uid);
    if (idx < 0) return null;
    const [cancelled] = list.splice(idx, 1);
    db.pendingEvolutions = list;
    const inst = (db.roster || []).find(r => r.uid === uid);
    if (inst && SPECIES[cancelled.fromSpeciesId]) {
      const toName = SPECIES[cancelled.toSpeciesId]?.name;
      inst.speciesId = cancelled.fromSpeciesId;
      inst.abilityId = SPECIES[cancelled.fromSpeciesId].abilityId;
      if (inst.nickname === toName) inst.nickname = cancelled.nickname || SPECIES[cancelled.fromSpeciesId].name;
    }
    persist();
    return { ...cancelled, cancelled: true };
  }

  function setPreventEvolution(uid, locked) {
    const inst = (db.roster || []).find(r => r.uid === uid);
    if (!inst) return false;
    inst.preventEvolution = !!locked;
    if (inst.preventEvolution) {
      db.pendingEvolutions = (db.pendingEvolutions || []).filter(e => e.uid !== uid);
    }
    return persist();
  }

  function triggerEvolutionNow(uid) {
    const inst = (db.roster || []).find(r => r.uid === uid);
    if (!inst || inst.preventEvolution) return null;
    const lv = getLevel(db);
    const evolvedId = getEvolvedSpeciesId(inst.speciesId, lv);
    if (!evolvedId || evolvedId === inst.speciesId || !SPECIES[evolvedId]) return null;
    db.pendingEvolutions ??= [];
    const existing = db.pendingEvolutions.find(e => e.uid === uid && e.toSpeciesId === evolvedId);
    if (existing) return existing;
    const entry = {
      uid: inst.uid,
      fromSpeciesId: inst.speciesId,
      toSpeciesId: evolvedId,
      nickname: inst.nickname || SPECIES[inst.speciesId].name
    };
    db.pendingEvolutions.push(entry);
    persist();
    return entry;
  }

  function applyLevelUpToRoster(oldLevel, newLevel) {
    const evolutions = [];
    const movePrompts = [];
    const autoEquipped = [];
    const partySet = new Set(db.party || []);
    db.pendingEvolutions ??= [];
    for (const inst of (db.roster || [])) {
      // Only party Liftlings (or starter-0) receive level-up prompts cleanly
      const spBefore = SPECIES[inst.speciesId];
      if (!spBefore) continue;
      if (!inst.preventEvolution) {
        const evolvedId = getEvolvedSpeciesId(inst.speciesId, newLevel);
        if (evolvedId !== inst.speciesId && SPECIES[evolvedId]) {
          const fromSpeciesId = inst.speciesId;
          const prevName = inst.nickname || spBefore.name;
          const spAfter = SPECIES[evolvedId];
          inst.speciesId = evolvedId;
          inst.abilityId = spAfter.abilityId;
          if (prevName === spBefore.name) inst.nickname = spAfter.name;
          const evoEntry = {
            uid: inst.uid,
            fromSpeciesId,
            toSpeciesId: evolvedId,
            fromName: spBefore.name,
            toName: spAfter.name,
            nickname: prevName,
            speciesId: evolvedId
          };
          evolutions.push(evoEntry);
          if (!db.pendingEvolutions.some(e => e.uid === inst.uid && e.toSpeciesId === evolvedId)) {
            db.pendingEvolutions.push({
              uid: inst.uid,
              fromSpeciesId,
              toSpeciesId: evolvedId,
              nickname: prevName
            });
          }
        }
      }
      const newlyUnlocked = getNewlyUnlockedMoves(inst.speciesId, oldLevel, newLevel);
      for (const moveId of newlyUnlocked) {
        if (!inst.unlockedMoves.includes(moveId)) {
          inst.unlockedMoves.push(moveId);
        }
        if (inst.activeMoves.includes(moveId)) continue;
        if (inst.activeMoves.length < 4) {
          inst.activeMoves.push(moveId);
          autoEquipped.push({ uid: inst.uid, name: inst.nickname, moveId });
        } else if (partySet.has(inst.uid)) {
          movePrompts.push({ uid: inst.uid, name: inst.nickname, speciesId: inst.speciesId, moveId });
        }
      }
    }
    return { evolutions, movePrompts, autoEquipped };
  }

  function withStarter(petIdx, nickname = '') {
    const lv = getLevel(db);
    const speciesId = getStarterSpeciesId(petIdx, +(lv >= 5) + +(lv >= 11));
    const starter = createLiftlingInstance({ uid: 'starter-0', speciesId, level: lv, nickname });
    if (nickname.trim()) starter.nicknameEditedAt = Date.now();
    const discoveredSpecies = [...new Set([...(db.discoveredSpecies || []), speciesId])];
    const roster = [...db.roster.filter(r => r.uid !== starter.uid), starter];
    const party = [starter.uid, ...db.party.filter(id => id !== starter.uid)].slice(0, 4);
    return { pet: petIdx, roster, party, discoveredSpecies };
  }

  function resetPartner({ resetLevel = false } = {}) {
    const leadUid = db.party?.[0] || null;
    const removed = new Set(['starter-0']);
    if (leadUid) removed.add(leadUid);
    const roster = (db.roster || []).filter(r => !removed.has(r.uid));
    const party = (db.party || []).filter(id => !removed.has(id));
    const pendingEvolutions = resetLevel
      ? []
      : (db.pendingEvolutions || []).filter(e => !removed.has(e.uid));
    const levelResetPatch = resetLevel
      ? {
          week: 0,
          logs: {},
          drafts: {},
          refs: {},
          past: [],
          regionProgress: {},
          frontierLogs: [],
          frontierStamps: [],
          badges: {}
        }
      : {};
    return replaceDb({
      ...db,
      ...levelResetPatch,
      pet: null,
      roster,
      party,
      pendingEvolutions,
      story: { ...db.story, introComplete: true }
    });
  }

  function fullReset() {
    try {
      storage?.removeItem?.(SAVE_KEY);
    } catch {
      writeError = true;
    }
    db = createDefaultSave();
    lastSaved = '';
    writeError = false;
    return db;
  }

  function devAddLevels(amount = 1) {
    const steps = Math.max(1, Math.min(50, Math.floor(Number(amount) || 1)));
    const allEvolutions = [];
    const allMovePrompts = [];
    const allAutoEquipped = [];
    db.frontierLogs ??= [];
    for (let i = 0; i < steps; i++) {
      const oldLevel = getLevel(db);
      const stamp = Date.now() + i;
      db.frontierLogs.push({
        id: `dev-lv-${stamp}-${i}-${Math.random().toString(36).slice(2, 6)}`,
        frontierId: 'dev-qa',
        title: 'QA Boost',
        stamp: 'DEV',
        short: true,
        sets: {},
        time: stamp,
        dev: true
      });
      const newLevel = getLevel(db);
      const info = applyLevelUpToRoster(oldLevel, newLevel);
      allEvolutions.push(...info.evolutions);
      allMovePrompts.push(...info.movePrompts);
      allAutoEquipped.push(...info.autoEquipped);
    }
    persist();
    return {
      level: getLevel(db),
      added: steps,
      evolutions: allEvolutions,
      movePrompts: allMovePrompts,
      autoEquipped: allAutoEquipped
    };
  }

  function devJumpToEvoLevel() {
    const leadUid = db.party?.[0];
    const lead = (db.roster || []).find(r => r.uid === leadUid) || db.roster?.[0];
    if (!lead) return { ok: false, reason: 'no-partner' };
    const sp = SPECIES[lead.speciesId];
    if (!sp?.evolvesTo || sp.evolveLevel == null) return { ok: false, reason: 'max-stage' };
    const currentLevel = getLevel(db);
    if (currentLevel >= sp.evolveLevel) return { ok: false, reason: 'already-at-level', level: currentLevel };
    const res = devAddLevels(sp.evolveLevel - currentLevel);
    return { ok: true, targetSpeciesId: sp.evolvesTo, ...res };
  }

  function devSwitchActivePartner(speciesId) {
    if (!speciesId || !SPECIES[speciesId]) return null;
    const sp = SPECIES[speciesId];
    const lv = getLevel(db);
    db.roster ??= [];
    db.party ??= [];
    let lead = db.roster.find(r => r.uid === db.party[0]);
    if (!lead) {
      lead = createLiftlingInstance({ uid: 'starter-0', speciesId: sp.id, level: lv });
      lead.accessory = 'none';
      lead.accessoryEditedAt = 0;
      db.roster.push(lead);
      db.party = [lead.uid, ...db.party.filter(id => id !== lead.uid)].slice(0, 4);
    } else {
      const prevSp = SPECIES[lead.speciesId];
      lead.speciesId = sp.id;
      lead.abilityId = sp.abilityId;
      if (!lead.nickname || lead.nickname === prevSp?.name) lead.nickname = sp.name;
      const unlocked = createLiftlingInstance({ uid: lead.uid, speciesId: sp.id, level: lv }).unlockedMoves;
      lead.unlockedMoves = [...new Set([...(lead.unlockedMoves || []), ...unlocked])];
      if (!lead.activeMoves?.length) lead.activeMoves = unlocked.slice(-4);
    }
    if (sp.isStarter && [0, 1, 2].includes(sp.petIdx)) db.pet = sp.petIdx;
    db.pendingEvolutions = (db.pendingEvolutions || []).filter(e => e.uid !== lead.uid);
    discoverSpeciesInternal(sp.id);
    persist();
    return lead;
  }

  function devDiscoverAll() {
    db.discoveredSpecies = Object.keys(SPECIES);
    persist();
    return db.discoveredSpecies.length;
  }

  function devResetDiscovery() {
    const lead = (db.roster || []).find(r => r.uid === db.party?.[0]);
    const starterId = [0, 1, 2].includes(db.pet) ? getStarterSpeciesId(db.pet, 0) : null;
    const keepId = lead?.speciesId && SPECIES[lead.speciesId] ? lead.speciesId : starterId;
    db.discoveredSpecies = keepId ? [keepId] : [];
    persist();
    return db.discoveredSpecies.slice();
  }

  function devUnlockAllWardrobe() {
    db.devUnlockWardrobe = true;
    persist();
    return true;
  }

  function adoptStarter(petIdx, nickname = '') {
    if (db.pet !== null || ![0, 1, 2].includes(petIdx)) return false;
    return replaceDb({ ...db, ...withStarter(petIdx, nickname), story: { ...db.story, introComplete: true } });
  }

  function updateIdentity(trainer, rival, { finishIntro = false, petIdx, nickname } = {}) {
    if (finishIntro && (db.story.introComplete || (db.pet === null && ![0, 1, 2].includes(petIdx)))) return false;
    const legacy = trainer?.style && trainer.style !== db.trainer.style ? legacyLook(trainer.style) : {};
    const patch = trainer?.appearance;
    const equipped = { ...db.trainer.appearance.equipped };
    for (const slot of Object.keys(equipped)) {
      equipped[slot] = patch?.equipped?.[slot] ?? patch?.[slot] ?? legacy[slot] ?? equipped[slot];
    }
    const trainerLook = {
      ...db.trainer.appearance,
      ...(legacy.hairStyle ? { hairStyle: legacy.hairStyle } : {}),
      ...(trainer?.accent ? { accentColor: trainer.accent } : {}),
      ...patch, equipped,
      gender: patch?.gender ?? patch?.presentation ?? patch?.bodyType ?? db.trainer.appearance.gender
    };
    const rivalLook = {
      ...db.rival.appearance,
      ...(rival?.archetype && rival.archetype !== db.rival.archetype ? rivalPreset(rival.archetype) : {}),
      ...rival?.appearance,
      gender: rival?.appearance?.gender ?? rival?.appearance?.presentation ?? db.rival.appearance.gender
    };
    const nextTrainer = sanitizeTrainer({ ...db.trainer, ...trainer, appearance: trainerLook, editedAt: db.trainer.editedAt });
    const nextRival = sanitizeRival({ ...db.rival, ...rival, appearance: rivalLook, editedAt: db.rival.editedAt });
    const { locks } = wardrobe(db);
    if (Object.keys(SLOTS).some(slot => locks[nextTrainer.appearance.equipped[slot]])) return false;
    const clock = Date.now();
    for (const [next, old] of [[nextTrainer, db.trainer], [nextRival, db.rival]]) {
      // A gear change on one device must not roll back a name edited on another.
      const changedLook = next.style !== old.style || next.archetype !== old.archetype
        || next.accent !== old.accent || JSON.stringify(next.appearance) !== JSON.stringify(old.appearance);
      const changedIdentity = next.name !== old.name || next.title !== old.title;
      const time = Math.max(clock, old.editedAt + 1);
      next.appearanceEditedAt = changedLook ? time : old.appearanceEditedAt;
      next.identityEditedAt = changedIdentity ? time : old.identityEditedAt;
      next.editedAt = changedLook || changedIdentity ? time : old.editedAt;
    }
    if (nextTrainer.bodyweightLbs !== db.trainer.bodyweightLbs || nextTrainer.dotsDivision !== db.trainer.dotsDivision) {
      nextTrainer.weighInEditedAt = Math.max(clock, db.trainer.weighInEditedAt + 1);
      nextTrainer.editedAt = Math.max(nextTrainer.editedAt, nextTrainer.weighInEditedAt);
    }
    const starter = finishIntro && db.pet === null ? withStarter(petIdx, nickname || '') : {};
    if (!finishIntro && nickname !== undefined) {
      const lead = db.roster.find(item => item.uid === db.party[0]);
      if (lead) starter.roster = db.roster.map(item => item.uid === lead.uid ? { ...item, nickname: String(nickname).replace(/\s+/g, ' ').trim().slice(0, 18) || SPECIES[item.speciesId].name, nicknameEditedAt: Math.max(Date.now(), (item.nicknameEditedAt || 0) + 1) } : item);
    }
    const story = finishIntro ? { ...db.story, introComplete: true } : db.story;
    return replaceDb({ ...db, ...starter, trainer: nextTrainer, trainerName: nextTrainer.name, rival: nextRival, story });
  }

  function buyGear(id) {
    const { balance, locks } = wardrobe(db);
    if (!Object.hasOwn(GEAR, id) || !GEAR[id].cost || !locks[id] || GEAR[id].cost > balance) return false;
    return replaceDb({ ...db, purchases: { ...db.purchases, [id]: Date.now() } });
  }

  function equipGear(slot, id) {
    if (typeof id !== 'string' || !Object.hasOwn(SLOTS, slot) || gearFor(slot, id, null) !== id || wardrobe(db).locks[id]) return false;
    if (slot !== 'partner') return updateIdentity({ appearance: { [slot]: id } });
    const lead = db.roster.find(inst => inst.uid === db.party[0]);
    if (!lead) return false;
    const roster = db.roster.map(inst => inst === lead ? { ...inst, accessory: id,
      accessoryEditedAt: Math.max(Date.now(), (inst.accessoryEditedAt || 0) + 1) } : inst);
    return replaceDb({ ...db, roster });
  }

  function claimChapter(chapterId) {
    const { chapter, ready } = getCampaign(db);
    if (!ready || chapter.id !== chapterId) return false;
    const claimed = { ...db.story.claimed, [chapterId]: { at: Date.now(), ...getEncounterStats(db, chapter) } };
    return replaceDb({ ...db, story: { ...db.story, claimed } });
  }

  function addLiftlingToRoster(speciesId, { nickname = null, variant = 'default', addToPartyIfSpace = true } = {}) {
    if (!SPECIES[speciesId]) return null;
    const lv = getLevel(db);
    const uid = `${speciesId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const inst = createLiftlingInstance({ uid, speciesId, level: lv, nickname, variant });
    db.roster ??= [];
    db.party ??= [];
    inst.accessory = 'none';
    inst.accessoryEditedAt = 0;
    db.roster.push(inst);
    discoverSpeciesInternal(speciesId);
    let addedToParty = false;
    if (addToPartyIfSpace && db.party.length < 4) {
      db.party.push(inst.uid);
      addedToParty = true;
    }
    awardStickerInternal('first-befriend');
    if (db.party.length >= 4) awardStickerInternal('party-full');
    persist();
    return { instance: inst, addedToParty };
  }

  function setLeadPartner(uid) {
    if (!(db.roster || []).some(r => r.uid === uid)) return false;
    db.party ??= [];
    const rest = db.party.filter(id => id !== uid);
    db.party = [uid, ...rest].slice(0, 4);
    const lead = db.roster.find(r => r.uid === uid);
    if (lead && SPECIES[lead.speciesId]?.isStarter) {
      db.pet = SPECIES[lead.speciesId].petIdx;
    }
    return persist();
  }

  function addToParty(uid) {
    if (!(db.roster || []).some(r => r.uid === uid)) return { ok: false, reason: 'missing' };
    db.party ??= [];
    if (db.party.includes(uid)) return { ok: false, reason: 'already-in-party' };
    if (db.party.length >= 4) return { ok: false, reason: 'party-full' };
    db.party.push(uid);
    if (db.party.length >= 4) awardStickerInternal('party-full');
    persist();
    return { ok: true };
  }

  function removeFromParty(uid) {
    db.party ??= [];
    if (!db.party.includes(uid)) return { ok: false, reason: 'not-in-party' };
    if (db.party.length <= 1) return { ok: false, reason: 'min-one' };
    db.party = db.party.filter(id => id !== uid);
    persist();
    return { ok: true };
  }

  function renameLiftling(uid, nickname) {
    const inst = (db.roster || []).find(r => r.uid === uid);
    if (!inst) return null;
    const cleaned = String(nickname ?? '').replace(/\s+/g, ' ').trim().slice(0, 18);
    const name = cleaned || SPECIES[inst.speciesId]?.name || inst.nickname;
    const roster = db.roster.map(item => item.uid === uid ? { ...item, nickname: name, nicknameEditedAt: Math.max(Date.now(), (item.nicknameEditedAt || 0) + 1) } : item);
    return replaceDb({ ...db, roster }) ? name : null;
  }

  function equipMove(uid, moveId, replaceSlotIdx = null) {
    const inst = (db.roster || []).find(r => r.uid === uid);
    if (!inst || !MOVES[moveId] || !inst.unlockedMoves.includes(moveId)) return { ok: false, reason: 'unavailable' };
    if (inst.activeMoves.includes(moveId)) return { ok: false, reason: 'already-equipped' };
    if (replaceSlotIdx != null && replaceSlotIdx >= 0 && replaceSlotIdx < inst.activeMoves.length) {
      inst.activeMoves[replaceSlotIdx] = moveId;
    } else if (inst.activeMoves.length < 4) {
      inst.activeMoves.push(moveId);
    } else {
      return { ok: false, reason: 'slots-full' };
    }
    awardStickerInternal('move-tinkerer');
    persist();
    return { ok: true, activeMoves: inst.activeMoves.slice() };
  }

  function removeMove(uid, moveId) {
    const inst = (db.roster || []).find(r => r.uid === uid);
    if (!inst) return { ok: false, reason: 'missing' };
    if (!inst.activeMoves.includes(moveId)) return { ok: false, reason: 'not-equipped' };
    if (inst.activeMoves.length <= 1) return { ok: false, reason: 'min-one' };
    inst.activeMoves = inst.activeMoves.filter(m => m !== moveId);
    awardStickerInternal('move-tinkerer');
    persist();
    return { ok: true, activeMoves: inst.activeMoves.slice() };
  }

  function swapMove(uid, activeIdx, benchMoveId) {
    const inst = (db.roster || []).find(r => r.uid === uid);
    if (!inst || !MOVES[benchMoveId] || !inst.unlockedMoves.includes(benchMoveId)) return { ok: false, reason: 'unavailable' };
    if (activeIdx < 0 || activeIdx >= inst.activeMoves.length) return { ok: false, reason: 'bad-slot' };
    if (inst.activeMoves.includes(benchMoveId)) return { ok: false, reason: 'already-equipped' };
    inst.activeMoves[activeIdx] = benchMoveId;
    awardStickerInternal('move-tinkerer');
    persist();
    return { ok: true, activeMoves: inst.activeMoves.slice() };
  }

  function reorderMove(uid, fromIdx, toIdx) {
    const inst = (db.roster || []).find(r => r.uid === uid);
    if (!inst) return { ok: false, reason: 'missing' };
    if (fromIdx < 0 || toIdx < 0 || fromIdx >= inst.activeMoves.length || toIdx >= inst.activeMoves.length) {
      return { ok: false, reason: 'bad-slot' };
    }
    const copy = inst.activeMoves.slice();
    const [item] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, item);
    inst.activeMoves = copy;
    awardStickerInternal('move-tinkerer');
    persist();
    return { ok: true, activeMoves: inst.activeMoves.slice() };
  }

  function teachManual(uid, manualId) {
    const inst = (db.roster || []).find(r => r.uid === uid);
    const manual = MANUALS.find(m => m.id === manualId);
    if (!inst || !manual) return { ok: false, reason: 'missing' };
    if (!(db.inventory?.manuals || []).includes(manualId)) return { ok: false, reason: 'not-owned' };
    if (!isManualCompatible(inst.speciesId, manualId)) return { ok: false, reason: 'incompatible' };
    if (inst.unlockedMoves.includes(manual.moveId)) return { ok: false, reason: 'already-known' };
    inst.unlockedMoves.push(manual.moveId);
    let equipped = false;
    if (inst.activeMoves.length < 4) {
      inst.activeMoves.push(manual.moveId);
      equipped = true;
    }
    awardStickerInternal('manual-pro');
    persist();
    return { ok: true, moveId: manual.moveId, equipped };
  }

  function consumeInventoryItem(itemId, amount = 1) {
    if (!db.inventory || typeof db.inventory[itemId] !== 'number') return false;
    if (db.inventory[itemId] < amount) return false;
    db.inventory[itemId] -= amount;
    return persist();
  }

  function grantInventoryItem(itemId, amount = 1) {
    db.inventory ??= { cloverDew: 0, warmTea: 0, groveTreat: 0, manuals: [] };
    if (typeof db.inventory[itemId] !== 'number') return false;
    db.inventory[itemId] += Math.max(1, Math.floor(amount));
    return persist();
  }

  function grantManual(manualId) {
    if (!MANUALS.some(m => m.id === manualId)) return false;
    db.inventory ??= { cloverDew: 0, warmTea: 0, groveTreat: 0, manuals: [] };
    if (db.inventory.manuals.includes(manualId)) return false;
    db.inventory.manuals.push(manualId);
    return persist();
  }

  function awardStickerInternal(stickerId) {
    if (!STICKERS.some(s => s.id === stickerId)) return false;
    db.stickers ??= [];
    if (db.stickers.includes(stickerId)) return false;
    db.stickers.push(stickerId);
    return true;
  }

  function awardSticker(stickerId) {
    const added = awardStickerInternal(stickerId);
    if (added) persist();
    return added;
  }

  function unlockTitleInternal(titleId) {
    if (!PLAZA_TITLES.some(t => t.id === titleId)) return false;
    db.unlockedTitles ??= ['newcomer'];
    if (db.unlockedTitles.includes(titleId)) return false;
    db.unlockedTitles.push(titleId);
    return true;
  }

  function unlockTitle(titleId) {
    const added = unlockTitleInternal(titleId);
    if (added) persist();
    return added;
  }

  function setPlazaTitle(titleId) {
    db.unlockedTitles ??= ['newcomer'];
    if (!PLAZA_TITLES.some(t => t.id === titleId)) return false;
    if (!db.unlockedTitles.includes(titleId)) return false;
    db.plazaTitle = titleId;
    return persist();
  }

  function ensureRaidStateInternal() {
    db.raidState ??= {
      pendingStrikes: [],
      submittedFingerprints: [],
      strikesByWeek: {},
      localBoss: null,
      practiceWins: 0
    };
    return db.raidState;
  }

  function recordRaidStrikeInternal({ sessionKind, sessionKey, uniqueToken, label, now = Date.now() }) {
    const rs = ensureRaidStateInternal();
    const weekKey = getIsoWeekKey(new Date(now));
    const titan = getWeeklyTitan(weekKey);
    const visitFingerprint = makeVisitFingerprint(sessionKind, sessionKey, uniqueToken);

    const alreadyPending = (rs.pendingStrikes || []).some(s => s.visitFingerprint === visitFingerprint);
    const alreadySubmitted = (rs.submittedFingerprints || []).includes(visitFingerprint);
    if (alreadyPending || alreadySubmitted) {
      return { applied: false, duplicate: true, weekKey, visitFingerprint, titan, damage: 0 };
    }

    const strike = {
      weekKey,
      visitFingerprint,
      sessionKind: String(sessionKind || 'region'),
      label: String(label || 'Workout Visit').slice(0, 48),
      damage: RAID_STRIKE_DAMAGE,
      createdAt: now,
      trainerName: db.trainerName || 'Trainer',
      pending: true
    };

    const bossRes = applyRaidStrikeToBoss(ensureLocalBossForWeek(rs.localBoss, weekKey), strike);
    rs.localBoss = bossRes.boss;
    rs.pendingStrikes = [...(rs.pendingStrikes || []), {
      weekKey: strike.weekKey,
      visitFingerprint: strike.visitFingerprint,
      sessionKind: strike.sessionKind,
      label: strike.label,
      damage: strike.damage,
      createdAt: strike.createdAt
    }].slice(-100);
    rs.strikesByWeek = { ...(rs.strikesByWeek || {}) };
    rs.strikesByWeek[weekKey] = (rs.strikesByWeek[weekKey] || 0) + 1;

    const totalStrikes = Object.values(rs.strikesByWeek).reduce((a, b) => a + b, 0);
    awardStickerInternal('raid-first-strike');
    unlockTitleInternal('titan-striker');
    if (totalStrikes >= 3) {
      awardStickerInternal('raid-co-op-regular');
      unlockTitleInternal('guild-defender');
    }

    return {
      applied: true,
      duplicate: false,
      weekKey,
      visitFingerprint,
      damage: RAID_STRIKE_DAMAGE,
      defeated: bossRes.defeated,
      titan,
      boss: bossRes.boss,
      totalStrikes
    };
  }

  function queueRaidStrike(payload) {
    const res = recordRaidStrikeInternal(payload);
    if (res.applied) persist();
    return res;
  }

  function markRaidStrikesSubmitted(fingerprints = []) {
    if (!Array.isArray(fingerprints) || !fingerprints.length) return false;
    const rs = ensureRaidStateInternal();
    const doneSet = new Set(fingerprints.filter(Boolean));
    rs.pendingStrikes = (rs.pendingStrikes || []).filter(s => !doneSet.has(s.visitFingerprint));
    rs.submittedFingerprints = [...new Set([...(rs.submittedFingerprints || []), ...doneSet])].slice(-200);
    if (rs.localBoss?.strikes) {
      rs.localBoss.strikes = rs.localBoss.strikes.map(st =>
        doneSet.has(st.visitFingerprint) ? { ...st, pending: false } : st
      );
    }
    return persist();
  }

  function syncLocalBossState(bossState) {
    if (!bossState || !bossState.weekKey) return false;
    const rs = ensureRaidStateInternal();
    rs.localBoss = {
      ...ensureLocalBossForWeek(rs.localBoss, bossState.weekKey),
      ...bossState,
      strikes: Array.isArray(bossState.strikes) ? bossState.strikes.slice(0, 30) : (rs.localBoss?.strikes || [])
    };
    return persist();
  }

  function recordRaidPracticeWin() {
    const rs = ensureRaidStateInternal();
    rs.practiceWins = (rs.practiceWins || 0) + 1;
    db.hearts = (db.hearts || 0) + 1;
    persist();
    return { hearts: 1, practiceWins: rs.practiceWins };
  }

  function getPendingRaidStrikes() {
    return (db.raidState?.pendingStrikes || []).slice();
  }

  function buyShopItem(kind, itemId) {
    db.inventory ??= { cloverDew: 0, warmTea: 0, groveTreat: 0, manuals: [] };
    db.campDecor ??= { owned: [], placed: [] };
    if (kind === 'item') {
      const def = SHOP_ITEMS.find(x => x.id === itemId);
      if (!def) return { ok: false, reason: 'missing' };
      if (db.hearts < def.cost) return { ok: false, reason: 'no-hearts' };
      db.hearts -= def.cost;
      db.inventory[def.id] = (db.inventory[def.id] || 0) + 1;
      persist();
      return { ok: true, name: def.name, cost: def.cost };
    }
    if (kind === 'manual') {
      const def = MANUALS.find(x => x.id === itemId);
      if (!def) return { ok: false, reason: 'missing' };
      if (db.inventory.manuals.includes(def.id)) return { ok: false, reason: 'owned' };
      if (db.hearts < def.cost) return { ok: false, reason: 'no-hearts' };
      db.hearts -= def.cost;
      db.inventory.manuals.push(def.id);
      persist();
      return { ok: true, name: def.name, cost: def.cost };
    }
    if (kind === 'decor') {
      const def = CAMP_DECOR.find(x => x.id === itemId);
      if (!def) return { ok: false, reason: 'missing' };
      if (db.campDecor.owned.includes(def.id)) return { ok: false, reason: 'owned' };
      if (db.hearts < def.cost) return { ok: false, reason: 'no-hearts' };
      db.hearts -= def.cost;
      db.campDecor.owned.push(def.id);
      db.campDecor.placed.push(def.id);
      awardStickerInternal('camp-stylist');
      persist();
      return { ok: true, name: def.name, cost: def.cost };
    }
    return { ok: false, reason: 'unknown-kind' };
  }

  function toggleDecorPlaced(decorId) {
    db.campDecor ??= { owned: [], placed: [] };
    if (!db.campDecor.owned.includes(decorId)) return { ok: false, reason: 'not-owned' };
    const idx = db.campDecor.placed.indexOf(decorId);
    let placed;
    if (idx >= 0) {
      db.campDecor.placed.splice(idx, 1);
      placed = false;
    } else {
      db.campDecor.placed.push(decorId);
      awardStickerInternal('camp-stylist');
      placed = true;
    }
    persist();
    return { ok: true, placed };
  }

  function recordBattleResult(mode, outcome) {
    const rewards = { hearts: 0, sticker: null, manual: null };
    if (outcome !== 'won') return rewards;
    if (mode === 'arena') {
      db.arenaWins = (db.arenaWins || 0) + 1;
      db.hearts = (db.hearts || 0) + 1;
      rewards.hearts = 1;
      if (db.arenaWins >= 3 && awardStickerInternal('arena-champ')) {
        rewards.sticker = 'arena-champ';
      }
      // Award an unowned manual every 2nd arena win as a fun rest-day reward!
      if (db.arenaWins % 2 === 0) {
        db.inventory ??= { cloverDew: 0, warmTea: 0, groveTreat: 0, manuals: [] };
        const nextManual = MANUALS.find(m => !db.inventory.manuals.includes(m.id));
        if (nextManual) {
          db.inventory.manuals.push(nextManual.id);
          rewards.manual = nextManual.id;
        }
      }
      persist();
    } else if (mode === 'dojo') {
      db.hearts = (db.hearts || 0) + 1;
      rewards.hearts = 1;
      if (awardStickerInternal('first-dojo')) rewards.sticker = 'first-dojo';
      persist();
    } else if (mode === 'rival') {
      db.hearts = (db.hearts || 0) + 1;
      rewards.hearts = 1;
      if (awardStickerInternal('rival-spar')) rewards.sticker = 'rival-spar';
      persist();
    }
    return rewards;
  }

  function recordColosseumProgress({ kind = 'gauntlet', round = 0, cleared = false, outcome = 'won', challengerId = null, challengerName = '' } = {}) {
    db.colosseum ??= { bestStreak: 0, colosseumWins: 0, gauntletClears: 0, versusWins: 0, trophyEarned: false };
    const rewards = { hearts: 0, sticker: null, trophy: false, tier: null };

    if (kind === 'versus' && challengerId && (outcome === 'won' || outcome === 'lost')) {
      recordVersusResult({ challengerId, trainerName: challengerName, outcome, skipPersist: true });
      if (outcome !== 'won') {
        persist();
        return rewards;
      }
    }
    if (outcome !== 'won') return rewards;

    if (kind === 'gauntlet') {
      const safeRound = Math.max(0, Math.min(5, Math.floor(Number(round) || 0)));
      if (safeRound > (db.colosseum.bestStreak || 0)) {
        db.colosseum.bestStreak = safeRound;
      }
      if (cleared) {
        db.colosseum.gauntletClears = (db.colosseum.gauntletClears || 0) + 1;
        db.colosseum.colosseumWins = (db.colosseum.colosseumWins || 0) + 1;
        db.colosseum.bestStreak = 5;
        db.colosseum.trophyEarned = true;
        db.hearts = (db.hearts || 0) + 3;
        rewards.hearts = 3;
        rewards.trophy = true;
        if (awardStickerInternal('colosseum-champ')) rewards.sticker = 'colosseum-champ';
        db.badges ??= {};
        db.badges.colosseum ??= {};
        const clears = db.colosseum.gauntletClears;
        const tiers = ['bronze', 'silver', 'gold', 'starlight'];
        const tier = tiers[Math.max(0, Math.min(tiers.length - 1, clears - 1))];
        rewards.tier = tier;
        db.badges.colosseum['gauntlet-trophy'] = {
          id: 'gauntlet-trophy',
          name: 'Colosseum Trophy',
          island: 'Versus Colosseum',
          master: 'Colosseum Boss',
          week: 1,
          tier,
          cycles: clears,
          earnedAt: Date.now()
        };
      } else if (safeRound === 3) {
        // Small milestone reward for pushing deep into the ladder (no XP)
        db.hearts = (db.hearts || 0) + 1;
        rewards.hearts = 1;
      }
      persist();
    } else if (kind === 'versus') {
      db.colosseum.versusWins = (db.colosseum.versusWins || 0) + 1;
      db.colosseum.colosseumWins = (db.colosseum.colosseumWins || 0) + 1;
      db.hearts = (db.hearts || 0) + 1;
      rewards.hearts = 1;
      if (awardStickerInternal('versus-challenger')) rewards.sticker = 'versus-challenger';
      persist();
    }
    return rewards;
  }

  function addWorkoutLog(entryInput = {}) {
    const lobby = db.fitathlon.activeLobby;
    if (entryInput.fitathlonLobbyId) {
      const now = Date.now();
      if (lobby?.id !== entryInput.fitathlonLobbyId || lobby.status !== 'active' || fitathlonEnded(lobby, now)
        || lobby.participants.find(player => player.id === lobby.selfId).lockedAt) {
        return { error: 'This Fitathlon match or session is closed for logging.' };
      }
      const invalid = validateFitathlonWorkout(entryInput.exercises, lobby.rules, fitathlonWorkingSets(db, lobby, now));
      if (invalid) return invalid;
    }
    const entry = createWorkoutLogEntry(entryInput);
    if (!entry.exercises.length) return null;
    if (db.workoutLogs.some(log => log.id === entry.id)) return null;
    let fitathlon = fitathlonWorkoutReward(db, entry);
    if (lobby?.status === 'active' && !lobby.remote && !fitathlonEnded(lobby, entry.timestamp)) {
      const logs = [...db.workoutLogs, entry];
      if (fitathlonSubmission({ ...db, workoutLogs: logs }, lobby, entry.timestamp).logIds.includes(entry.id)) {
        fitathlon = { ...fitathlon, activeLobby: fitathlonNotice(lobby, lobby.selfId, `${db.trainer.name} logged a workout.`, entry.timestamp),
          lobbyUpdatedAt: Math.max(entry.timestamp, fitathlon.lobbyUpdatedAt + 1) };
      }
    }
    if (!replaceDb({ ...db, fitathlon, workoutLogs: [...db.workoutLogs, entry] })) return null;
    return { entry, snapshot: db.trainingSnapshot };
  }

  function setControlMode(mode) {
    if (!Object.hasOwn(CONTROL_MODES, mode)) return false;
    if (mode === db.settings.controlMode) return true;
    return replaceDb({
      ...db,
      settings: { ...db.settings, controlMode: mode, controlModeEditedAt: Math.max(Date.now(), db.settings.controlModeEditedAt + 1) }
    });
  }

  function saveFitathlonLobby(activeLobby, now = Date.now()) {
    if (JSON.stringify(db.fitathlon.activeLobby) === JSON.stringify(activeLobby)) return true;
    return replaceDb({ ...db, fitathlon: { ...db.fitathlon, activeLobby,
      lobbyUpdatedAt: Math.max(now, db.fitathlon.lobbyUpdatedAt + 1) } });
  }

  function startFitathlon(rules, now = Date.now()) {
    return !db.fitathlon.activeLobby && saveFitathlonLobby(createFitathlonLobby(rules, db, now), now);
  }

  function leaveFitathlon(now = Date.now()) {
    return saveFitathlonLobby(null, now);
  }

  function editFitathlon(raw, now = Date.now()) {
    const lobby = db.fitathlon.activeLobby;
    if (!lobby?.isPlayerLeader || lobby.status !== 'waiting' || lobby.remote) return false;
    const rules = normalizeFitathlonRules(raw);
    if (rules.size < lobby.participants.length) return false;
    const participants = lobby.participants.map(player => ({ ...player, ready: false }));
    return saveFitathlonLobby(fitathlonNotice({ ...lobby, rules, participants }, lobby.leaderId, 'Lobby rules updated.', now), now);
  }

  function applyRemoteFitathlon(raw, userId) {
    const lobby = sanitizeFitathlonLobby({ ...raw, remote: true, selfId: userId });
    if (!lobby) return false;
    if (db.fitathlon.matchHistory.some(match => match.id === lobby.id)) return true;
    return saveFitathlonLobby(lobby);
  }

  function readyFitathlon(now = Date.now()) {
    const lobby = db.fitathlon.activeLobby;
    if (lobby?.status !== 'waiting' || lobby.remote) return false;
    const participants = lobby.participants.map(player => player.id === lobby.selfId
      ? { ...player, ...fitathlonParticipant(db, player.id), ready: !player.ready } : player);
    const ready = participants.find(player => player.id === lobby.selfId).ready;
    return saveFitathlonLobby(fitathlonNotice({ ...lobby, participants }, lobby.selfId,
      `${db.trainer.name} is ${ready ? 'ready' : 'no longer ready'}.`, now), now);
  }

  function beginFitathlonMatch({ confirm = false, allowDev = false, now = Date.now() } = {}) {
    const lobby = db.fitathlon.activeLobby;
    if (!lobby || lobby.remote) return { ok: false, reason: 'Open a local waiting room first.' };
    const participants = lobby.participants.map(player => player.id === lobby.selfId
      ? { ...player, ...fitathlonParticipant(db, player.id) } : player);
    const result = beginFitathlon({ ...lobby, participants }, now, { confirm, allowDev });
    return result.ok && !saveFitathlonLobby(result.lobby, now)
      ? { ok: false, reason: 'Could not save the match.' } : result;
  }

  function lockFitathlonSession(now = Date.now()) {
    const lobby = db.fitathlon.activeLobby;
    if (lobby?.status !== 'active' || lobby.remote || lobby.rules.window !== 'session' || fitathlonEnded(lobby, now)) return false;
    const { values } = fitathlonSubmission(db, lobby, now);
    const participants = lobby.participants.map(player => player.id === lobby.selfId && !player.lockedAt
      ? { ...player, lockedAt: now, values } : player);
    return saveFitathlonLobby(fitathlonNotice({ ...lobby, participants }, lobby.selfId, `${db.trainer.name} locked in their session.`, now), now);
  }

  function sendFitathlonChat(message, now = Date.now()) {
    const lobby = db.fitathlon.activeLobby;
    const filtered = filterChatMessage(message);
    if (!filtered.ok) return filtered;
    if (!lobby || lobby.remote || lobby.status === 'finished') return { ok: false, reason: 'Join a lobby to send messages.' };
    return saveFitathlonLobby(fitathlonNotice(lobby, lobby.selfId, filtered.text, now, false), now)
      ? filtered : { ok: false, reason: 'Could not save the message.' };
  }

  function devFitathlonPlayer(toggle = false, now = Date.now()) {
    const lobby = db.fitathlon.activeLobby;
    if (!lobby || lobby.remote) return false;
    const id = 'fit-dev-player';
    const dev = lobby.participants.find(player => player.id === id);
    if (!toggle && !dev && lobby.status === 'waiting' && lobby.participants.length < lobby.rules.size) {
      const player = { ...fitathlonParticipant(db, id), dev: true, name: 'Dev Test Player', bodyweightKg: 75 };
      return saveFitathlonLobby(fitathlonNotice({ ...lobby, participants: [...lobby.participants, player] }, id,
        'Dev Test Player joined the lobby!', now), now);
    }
    if (!toggle || !dev) return false;
    const waiting = lobby.status === 'waiting';
    if (!waiting && (lobby.status !== 'active' || lobby.rules.window !== 'session' || dev.lockedAt)) return false;
    const participants = lobby.participants.map(player => player.id !== id ? player
      : waiting ? { ...player, ready: !player.ready } : { ...player, lockedAt: now });
    return saveFitathlonLobby(fitathlonNotice({ ...lobby, participants }, id, waiting
      ? `Dev Test Player is ${dev.ready ? 'no longer ready' : 'ready'}.` : 'Dev Test Player locked in their session.', now), now);
  }

  function finishFitathlon(now = Date.now()) {
    const result = settleFitathlon(db, now);
    if (!result.ok) return result;
    return replaceDb({ ...db, fitathlon: result.fitathlon }) ? result : { ok: false, reason: 'Could not save the result.' };
  }

  function purchaseFitathlonPrize(id, now = Date.now()) {
    const result = buyFitathlonPrize(db, id, now);
    if (!result.ok) return result;
    const { fitathlon, inventory } = result;
    return replaceDb({ ...db, fitathlon, inventory }) ? result : { ok: false, reason: 'Could not save the purchase.' };
  }

  function devFitathlonCrown(clear = false, now = Date.now()) {
    const fitathlon = clear ? { ...db.fitathlon, crownClearedAt: now } : simulateFitathlonWin(db, now);
    return replaceDb({ ...db, fitathlon });
  }

  function saveWorkoutRoutine({ id, name, exercises } = {}) {
    const previous = db.workoutRoutines.find(routine => routine.id === id);
    if (id && (!previous || previous.deleted)) return null;
    const routine = sanitizeWorkoutRoutine({
      id: id || `routine-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
      name, exercises, updatedAt: Math.max(Date.now(), (previous?.updatedAt || 0) + 1)
    });
    if (!routine) return null;
    const workoutRoutines = [...db.workoutRoutines.filter(item => item.id !== routine.id), routine];
    return replaceDb({ ...db, workoutRoutines }) ? routine : null;
  }

  function deleteWorkoutRoutine(id) {
    const routine = db.workoutRoutines.find(item => item.id === id && !item.deleted);
    if (!routine) return false;
    const deleted = { id, updatedAt: Math.max(Date.now(), routine.updatedAt + 1), deleted: true };
    const workoutRoutines = db.workoutRoutines.map(item => item.id === id ? deleted : item);
    const activeWorkoutProgram = db.activeWorkoutProgram.id === id
      ? { id: 'ppl', updatedAt: Math.max(Date.now(), db.activeWorkoutProgram.updatedAt + 1) }
      : db.activeWorkoutProgram;
    return replaceDb({ ...db, workoutRoutines, activeWorkoutProgram });
  }

  function setActiveWorkoutProgram(id) {
    if (!WORKOUT_PROGRAM_PRESETS.some(program => program.id === id)
      && !db.workoutRoutines.some(program => program.id === id && !program.deleted)) return false;
    if (db.activeWorkoutProgram.id === id) return true;
    const updatedAt = Math.max(Date.now(), db.activeWorkoutProgram.updatedAt + 1);
    return replaceDb({ ...db, activeWorkoutProgram: { id, updatedAt } });
  }

  function writeSquadCondition(updates) {
    const liftlingCondition = { ...db.liftlingCondition };
    let changed = false;
    for (const { uid, ...condition } of updates) {
      const before = sanitizeLiftlingCondition(liftlingCondition[uid]);
      const after = sanitizeLiftlingCondition({
        ...condition,
        updatedAt: Math.max(Date.now(), before.updatedAt + 1)
      });
      if (after.hpLost === before.hpLost && after.fainted === before.fainted
        && after.status === before.status && after.statusTurns === before.statusTurns) continue;
      liftlingCondition[uid] = after;
      changed = true;
    }
    return !changed || replaceDb({ ...db, liftlingCondition });
  }

  function recordSquadCondition(units) {
    return writeSquadCondition(units.map(({ uid, maxHp, hp, fainted, status, statusTurns }) =>
      ({ uid, hpLost: maxHp - hp, fainted, status, statusTurns })));
  }

  function recoverActiveSquad() {
    return writeSquadCondition(getPartyLiftlings(db).map(({ uid }) => ({ uid })));
  }

  function clearRecentWorkoutLogs({ days = 7, now = Date.now() } = {}) {
    const cutoff = now - days * 24 * 60 * 60 * 1000;
    const prevCount = (db.workoutLogs || []).length;
    db.workoutLogs = (db.workoutLogs || []).filter(l => Number(l.timestamp) < cutoff);
    const removed = prevCount - db.workoutLogs.length;
    const snapshot = summarizeRollingWindow(db.workoutLogs, { now, days });
    db.trainingSnapshot = snapshot;
    persist();
    return { removed, snapshot };
  }

  function recordVersusResult({ challengerId, trainerName = '', outcome = 'won', skipPersist = false } = {}) {
    if (!challengerId || (outcome !== 'won' && outcome !== 'lost')) return null;
    db.versusRecords = sanitizeVersusRecords(db.versusRecords);
    const key = String(challengerId).slice(0, 80);
    const cur = db.versusRecords[key] || { wins: 0, losses: 0, lastOutcome: null, lastAt: 0, trainerName: '' };
    const next = {
      wins: cur.wins + (outcome === 'won' ? 1 : 0),
      losses: cur.losses + (outcome === 'lost' ? 1 : 0),
      lastOutcome: outcome,
      lastAt: Date.now(),
      trainerName: String(trainerName || cur.trainerName || '').slice(0, 24)
    };
    db.versusRecords[key] = next;
    if (!skipPersist) persist();
    return next;
  }

  function finishWorkout(id) {
    const d = db.drafts[id];
    if (!d || !totalSets(d)) return null;
    const oldLevel = getLevel(db);
    const prevRosterJson = JSON.stringify(db.roster || []);
    const prevPendingEvoJson = JSON.stringify(db.pendingEvolutions || []);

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
      const newLevel = getLevel(db);
      const levelUpInfo = applyLevelUpToRoster(oldLevel, newLevel);
      const prevRaidJson = JSON.stringify(db.raidState || {});
      const prevStickersJson = JSON.stringify(db.stickers || []);
      const prevTitlesJson = JSON.stringify(db.unlockedTitles || ['newcomer']);
      const raidStrike = recordRaidStrikeInternal({
        sessionKind: 'frontier',
        sessionKey: fid,
        uniqueToken: record.id,
        label: frontier.title,
        now: record.time
      });
      if (!persist()) {
        db.frontierLogs.pop();
        db.frontierStamps.pop();
        db.drafts[id] = d;
        db.roster = JSON.parse(prevRosterJson);
        db.pendingEvolutions = JSON.parse(prevPendingEvoJson);
        db.raidState = JSON.parse(prevRaidJson);
        db.stickers = JSON.parse(prevStickersJson);
        db.unlockedTitles = JSON.parse(prevTitlesJson);
        return null;
      }
      return { kind: 'frontier', record, frontier, oldLevel, newLevel, raidStrike, ...levelUpInfo };
    }

    if (db.logs[id]) return null;
    const record = JSON.parse(JSON.stringify(d));
    record.time = Date.now();
    delete record.rest;
    for (const k in record.sets) if (!record.sets[k].done) delete record.sets[k];

    const region = getActiveRegion(db);
    const parsed = parseSessionKey(id);
    const weekIdx = parsed?.weekIndex ?? 0;
    const sessionDef = region.weeks[weekIdx]?.sessions.find(x => x.id === parsed?.sessionId);
    const wasWeekCleared = isWeekCleared(db, weekIdx, region);

    db.logs[id] = record;
    delete db.drafts[id];
    const nowWeekCleared = isWeekCleared(db, weekIdx, region);

    let badgeAward = null;
    const prevBadgeJson = JSON.stringify(db.badges?.[region.id] || {});
    if (nowWeekCleared && !sessionDef?.optional) {
      const badge = region.badges?.[weekIdx];
      if (badge) {
        badgeAward = awardBadgeInternal(region.id, badge, weekIdx);
      }
    }

    const newLevel = getLevel(db);
    const levelUpInfo = applyLevelUpToRoster(oldLevel, newLevel);
    const prevRaidJson = JSON.stringify(db.raidState || {});
    const prevStickersJson = JSON.stringify(db.stickers || []);
    const prevTitlesJson = JSON.stringify(db.unlockedTitles || ['newcomer']);
    const isCustom = !(region.id === DEFAULT_REGION_ID) && (db.customRegions || []).some(c => c.id === region.id);
    const raidStrike = recordRaidStrikeInternal({
      sessionKind: isCustom ? 'custom' : (record.short ? 'short' : 'full'),
      sessionKey: `${region.id}:${id}`,
      uniqueToken: String(record.time),
      label: sessionDef?.name || `${region.regionName} ${id}`,
      now: record.time
    });

    if (!persist()) {
      delete db.logs[id];
      db.drafts[id] = d;
      db.roster = JSON.parse(prevRosterJson);
      db.pendingEvolutions = JSON.parse(prevPendingEvoJson);
      db.raidState = JSON.parse(prevRaidJson);
      db.stickers = JSON.parse(prevStickersJson);
      db.unlockedTitles = JSON.parse(prevTitlesJson);
      if (badgeAward) {
        db.badges[region.id] = JSON.parse(prevBadgeJson);
      }
      return null;
    }
    return {
      kind: 'region',
      record,
      regionId: region.id,
      weekIdx,
      sessionId: parsed?.sessionId || '',
      isOptional: !!sessionDef?.optional,
      weekCleared: nowWeekCleared && !wasWeekCleared,
      badgeAward,
      oldLevel,
      newLevel,
      raidStrike,
      ...levelUpInfo
    };
  }

  function awardBadgeInternal(regionId, badge, weekIdx) {
    if (!regionId || !badge?.id) return null;
    db.badges ??= {};
    db.badges[regionId] ??= {};
    const cycles = getRegionCycleCount(db, regionId);
    const nextTier = tierForCycleCount(cycles);
    const existing = db.badges[regionId][badge.id];
    const isNew = !existing;
    const existingTierIdx = existing ? BADGE_TIERS.indexOf(existing.tier) : -1;
    const nextTierIdx = BADGE_TIERS.indexOf(nextTier);
    const upgraded = !!existing && nextTierIdx > existingTierIdx;
    const finalTier = upgraded ? nextTier : (existing ? existing.tier : nextTier);
    const finalCycles = existing ? Math.max(existing.cycles || 1, cycles + 1) : cycles + 1;
    const rec = {
      id: badge.id,
      name: badge.name || badge.id,
      island: badge.island || '',
      master: badge.master || '',
      week: badge.week || weekIdx + 1,
      tier: finalTier,
      cycles: finalCycles,
      earnedAt: isNew || upgraded ? Date.now() : (existing.earnedAt || Date.now())
    };
    db.badges[regionId][badge.id] = rec;
    return { record: rec, isNew, upgraded, previousTier: existing?.tier || null };
  }

  function awardBadge(regionId, badge, weekIdx) {
    const res = awardBadgeInternal(regionId, badge, weekIdx);
    if (res) persist();
    return res;
  }

  function setTrainerName(name) {
    updateIdentity({ name });
    return db.trainer.name;
  }

  function setActiveMap(mapId, pos = null) {
    if (!VALID_MAPS.includes(mapId)) return false;
    db.activeMap = mapId;
    if (pos) updateOverworldPos(mapId, pos.x, pos.y, pos.dir);
    else trackStoryLocation(mapId, db.overworldPos[mapId]);
    return persist();
  }

  function trackStoryLocation(mapId, { x, y, dir }) {
    if (db.activeMap !== mapId || !STORY_MAPS.includes(mapId)) return false;
    const previous = db.lastStoryLocation;
    if (previous?.mapId === mapId && previous.x === x && previous.y === y && previous.facing === dir) return false;
    db.storyStarted = true;
    db.lastStoryLocation = { mapId, x, y, facing: dir };
    db.lastStoryLocationAt = Math.max(Date.now(), db.lastStoryLocationAt + 1);
    return true;
  }

  function updateOverworldPos(mapId, x, y, dir) {
    db.overworldPos ??= {};
    db.overworldPos[mapId] = {
      x: Math.max(0, Math.min(31, Math.round(x))),
      y: Math.max(0, Math.min(31, Math.round(y))),
      dir: VALID_DIRS.includes(dir) ? dir : 'down'
    };
    return trackStoryLocation(mapId, db.overworldPos[mapId]);
  }

  function setOverworldPos(mapId, x, y, dir = 'down', persistNow = false) {
    if (!VALID_MAPS.includes(mapId)) return false;
    const storyChanged = updateOverworldPos(mapId, x, y, dir);
    return (persistNow || storyChanged) ? persist() : true;
  }

  function markStoryBeatSeen(beatKey) {
    if (!beatKey) return false;
    db.seenStoryBeats ??= {};
    if (db.seenStoryBeats[beatKey]) return false;
    db.seenStoryBeats[beatKey] = Date.now();
    persist();
    return true;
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
    subscribeToSaves(listener) {
      saveListeners.add(listener);
      return () => saveListeners.delete(listener);
    },
    save: persist,
    replaceDb,
    applyExternalStorage,
    switchRegion,
    startNewCycle,
    finishWorkout,
    awardBadge,
    setTrainerName,
    setActiveMap,
    setOverworldPos,
    markStoryBeatSeen,
    saveCustomRegion,
    deleteCustomRegion,
    adoptStarter,
    resetPartner,
    fullReset,
    devAddLevels,
    devJumpToEvoLevel,
    devSwitchActivePartner,
    devDiscoverAll,
    devResetDiscovery,
    devUnlockAllWardrobe,
    updateIdentity,
    buyGear,
    equipGear,
    claimChapter,
    addLiftlingToRoster,
    setLeadPartner,
    addToParty,
    removeFromParty,
    renameLiftling,
    equipMove,
    removeMove,
    swapMove,
    reorderMove,
    teachManual,
    consumeInventoryItem,
    grantInventoryItem,
    grantManual,
    awardSticker,
    discoverSpecies,
    isSpeciesDiscovered,
    getPendingEvolutions,
    completePendingEvolution,
    cancelPendingEvolution,
    setPreventEvolution,
    triggerEvolutionNow,
    buyShopItem,
    toggleDecorPlaced,
    recordBattleResult,
    recordColosseumProgress,
    addWorkoutLog,
    startFitathlon,
    leaveFitathlon,
    editFitathlon,
    applyRemoteFitathlon,
    readyFitathlon,
    beginFitathlonMatch,
    lockFitathlonSession,
    sendFitathlonChat,
    devFitathlonPlayer,
    finishFitathlon,
    purchaseFitathlonPrize,
    devFitathlonCrown,
    setControlMode,
    saveWorkoutRoutine,
    deleteWorkoutRoutine,
    setActiveWorkoutProgram,
    recordSquadCondition,
    recoverActiveSquad,
    clearRecentWorkoutLogs,
    recordVersusResult,
    unlockTitle,
    setPlazaTitle,
    queueRaidStrike,
    markRaidStrikesSubmitted,
    syncLocalBossState,
    recordRaidPracticeWin,
    getPendingRaidStrikes
  };
}
