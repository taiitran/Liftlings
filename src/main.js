import { createFitathlonLobbySync } from './net/fitathlonLobby.js';
import { renderWeighInForm } from './ui/weighIn.js';
import { defaultDotsDivision, KG_PER_LB, readWeighIn } from './training/weighIn.js';
import { playPavilionInteraction } from './ui/plazaPavilion.js';
import { createFitathlonUi } from './ui/fitathlon.js';
import { drawGoldCrown } from './world/goldCrown.js';
import { fitathlonLogModes, FITATHLON_EVENTS, hasDailyCrown } from './training/fitathlon.js';
import { ARCHETYPE_BY_BUILD } from './data/wardrobe.js';
import { startPortraits, readLook, updatePreview, fittingClick, renderWardrobe } from './ui/wardrobe.js';
import { createModalHistory } from './ui/modalHistory.js';
import { renderModalHeader } from './ui/modalHeader.js';
import './styles/main.css';
import './styles/fitathlon.css';
import { getAllRegions, getRegionById } from './data/plans/index.js';
import { REGION_THEMES, validateCartridge } from './data/plans/cartridge.js';
import { findExerciseById, findExerciseByName, searchExercises, getSmartSwaps, pickerExercises } from './data/exerciseDb.js';
import { SAVE_KEY, validateSaveBackup, isValidISODate } from './state/schema.js';
import { computeRestRemaining, createPwaController, formatRestClock } from './state/pwa.js';
import {
  isFrontierKey,
  frontierKey,
  getActiveRegion,
  getCount,
  getLeadLiftling,
  getLevel,
  getPlacedDecorIds,
  getStage,
  getTotalBadges,
  getTrainerRank,
  getSession,
  isShortAllowed,
  getLifts,
  totalSets,
  isWeekCleared,
  getClears,
  isRegionComplete,
  getLastSet,
  dayOffset,
  periodLabel,
  getNextRecoveryDate,
  parseSessionKey,
  getRegionCycleCount,
  hasStoryBeat
} from './state/selectors.js';
import { createStore } from './state/store.js';
import { CHAPTERS, GUILD_TITLES, INTRO_LINES, RIVAL_NAMES, PROFESSOR, TRAINER_ACCENTS } from './data/campaign.js';
import { trainerSprite } from './data/sprites.js';
import { getCampaign } from './state/campaign.js';
import { renderCampaign, renderCustomization, renderEncounter, renderIntro, renderQuest } from './ui/campaign.js';
import { getStoryBeat, storyBeatKey } from './data/story.js';
import {
  MANUALS,
  MOVES,
  SPECIES,
  WILD_FAMILY_IDS,
  getLiftlingDisplayName,
  getSpecies,
  getSpeciesFamilyIds,
  getStarterSpeciesId
} from './data/creatures.js';
import {
  buildArenaTeam,
  buildDojoTeam,
  buildPartyBattleTeam,
  buildRivalTeam,
  buildWildEncounter,
  createBattle,
  resolveTurn
} from './battle/engine.js';
import {
  createGroveCampMap, createGrovePlazaMap, createInteriorMap, createIslandMap, createSpawnHubMap,
  HUB_SPAWN, INTERIOR_SPAWN, MULTIPLAYER_LOBBY, SPAWN_HUB, STORY_MAPS, WORKOUT_LAB
} from './world/maps.js';
import { playWorldWipe, resolvePortalDestination } from './world/transitions.js';
import { readGamepadInput } from './world/controls.js';
import { mountOverworldPad, renderControlModeSelector, renderGameShell, renderPauseMenu } from './ui/gameShell.js';
import { createOverworldEngine } from './world/engine.js';
import { createDialogueController } from './ui/dialogue.js';
import { renderTrainerCardModal } from './ui/trainerCard.js';
import { mountBattleScreen, renderBattleModal } from './ui/battle.js';
import { renderColosseumLobby, renderGauntletIntermission } from './ui/colosseum.js';
import {
  createWorkoutDraft, newFitathlonExercise, newWorkoutExercise, renderWorkoutLoggerModal, todaysWorkoutDraft, workoutProgramDraft, workoutStationView
} from './ui/workoutLogger.js';
import {
  buildQaPresetWorkout,
  calculateSessionTotals,
  formatVolume,
  SANITY_CAPS,
  todaysWorkout
} from './training/workoutLog.js';
import { computePlayerTrainingPower } from './training/versusPower.js';
import {
  GAUNTLET_TOTAL_ROUNDS,
  applyGauntletReward,
  buildGauntletRoundConfig,
  buildVersusBattleConfig,
  createFallbackVersusChallengers,
  createGauntletRun,
  fetchPlazaChallengers,
  syncRunSquadFromBattle
} from './data/colosseum.js';
import { renderLevelUpMovePrompts, renderPartyModal } from './ui/party.js';
import { renderPlayHubModal, renderShopModal } from './ui/shop.js';
import { renderAccountModal, renderSyncStatus, renderWelcome, togglePasswordVisibility } from './ui/account.js';
import { createAuthFlow, normalizeCode } from './ui/authFlow.js';
import { GUEST_MODE_KEY, hasSaveProgress, shouldShowWelcome } from './state/guild.js';
import { renderRaidModal } from './ui/raid.js';
import { renderEmotePickerModal, renderInspectTrainerModal } from './ui/plaza.js';
import {
  PLAZA_EMOTES,
  buildTitanPracticeTeam,
  ensureLocalBossForWeek,
  getPlazaTitleMeta,
  getWeeklyTitan
} from './data/raids.js';
import { getSupabaseClient, isOnlineNow } from './net/supabase.js';
import { createAuthService } from './net/auth.js';
import { createCloudSync } from './net/cloudSync.js';
import { fetchFitathlonProfiles, fetchWeeklyBoss, submitPendingRaidStrikes } from './net/sync.js';
import { createPlazaSession } from './net/plaza.js';
import { esc, button, icon, kin, beast, nameAt, playChime, partnerImage, renderTrainerAvatar, maskSpeciesInfo, speciesPreviewImage } from './ui/kit.js';
import { mountEvolutionCutscene } from './ui/evolution.js';
import {
  createBuilderDraft,
  buildCartridgeFromDraft,
  addBuilderSession,
  removeBuilderSession,
  addExerciseToBuilderSession,
  renderBuilderHTML,
  renderBuilderResults, renderExercisePicker, renderNewExercise
} from './ui/builder.js';
import {
  renderRegionsModal,
  renderFrontierModal,
  renderSwapModal,
  renderJournalModal,
  renderResetSection
} from './ui/modals.js';
import {
  buildDevEvolutionEntry,
  createDevModeController,
  getDevDialogueLines,
  renderDevDrawer,
  renderDevToggleSection
} from './ui/devMode.js';

const $ = s => document.querySelector(s);
const app = $('#app');
const pop = $('#pop');
const dialogueRoot = $('#dialogue-root');

const store = createStore(globalThis.localStorage);
const pwa = createPwaController({
  isProd: Boolean(import.meta.env?.PROD),
  isBusy: () => Boolean(worldTransition) || cur != null || battleState != null || workoutLoggerOverlay != null,
  onChange: () => syncPwaUi()
});
let intro = null;
let loadingGuildSave = false;
let tm = null;
let ac = null;
let game = null;
let cur = null;
let swapIdx = null;
let swapQuery = '';
let frontierMode = 'full';
let restoreState = null;
let builderDraft = null;
let overworld = null;
let worldTransition = null;
const desktopControls = window.matchMedia('(any-pointer: fine)');
let syncWorldControls = null;
let pendingBeat = null;
let activeEvolution = null;
let tcTab = null;
let tcEditing = null;
let tcBadgeId = null;
let tcPolishKey = null;
let battleState = null;
let battleScreen = null;
let battleSubMenu = 'root';
let battleRewards = null;
let partySelectedUid = null;
let partySwapMoveId = null;
let shopTab = 'decor';
let levelUpPrompts = [];
const auth = createAuthService();
let currentUser = null;
const guild = createAuthFlow(auth);
const recoveryKey = 'liftlings.recoveryUser';
let recoveryUser = null;
let guestMode = false;
try { guestMode = localStorage.getItem(GUEST_MODE_KEY) === 'true'; } catch {}
let started = false;
let welcomeActive = false;
let plazaSession = null;
let plazaMode = 'local';
let plazaOnlineCount = 1;
let inspectingPeerId = null;
let devIntroOverride = null;
let devSelectedSpecies = null;
let colosseumOverlay = null;
let colosseumView = 'lobby'; // 'lobby' | 'intermission'
let colosseumTab = 'versus'; // 'versus' | 'gauntlet' | 'weekly'
let colosseumSelectedId = null;
let colosseumLeagueMode = 'open'; // 'open' | 'consistency'
let colosseumRun = null;
let colosseumChallengers = [];
let colosseumVersusSource = 'fallback';
let colosseumLiveCount = 0;
let colosseumLoading = false;
let workoutLoggerOverlay = null;
let workoutDraft = null;
let workoutTab = 'programs';
let routineEditor = null;
let workoutReturnToColosseum = false;
let workoutReturnToFitathlon = false;
let workoutCourseFilter = null;
const fitathlonDrafts = new Map();

const devRoot = document.createElement('div');
devRoot.id = 'dev-root-host';
document.body.appendChild(devRoot);

const devMode = createDevModeController({
  storage: globalThis.sessionStorage,
  location: globalThis.window?.location,
  onChange: () => renderDevRoot()
});

function renderDevRoot() {
  const st = devMode.getState();
  if (!st.enabled) {
    devRoot.innerHTML = '';
    devRoot.hidden = true;
    return;
  }
  devRoot.hidden = false;
  devRoot.innerHTML = renderDevDrawer(db(), {
    enabled: st.enabled,
    open: st.open,
    selectedSpeciesId: devSelectedSpecies
  });
}

const db = () => store.getDb();
const hasTrainerCrown = () => hasDailyCrown(db().fitathlon);
const fitathlonLobbySync = createFitathlonLobbySync({
  store,
  getConnection: () => {
    if (!isOnlineNow()) return { reason: 'You’re offline. Reconnect and sign in to join a shared lobby.' };
    const client = getSupabaseClient();
    if (!client) return { reason: 'Online Fitathlon is unavailable in this build.' };
    if (!currentUser || cloudSync.getState().needsLink) return { reason: 'Sign in from Guild Account to play with other trainers.' };
    return { client, userId: currentUser.id };
  }
});
const fitathlonUi = createFitathlonUi({
  store,
  lobbySync: fitathlonLobbySync,
  isDev: () => devMode.getState().enabled,
  loadProfiles: () => fetchFitathlonProfiles(currentUser?.id, cloudSync.getState().needsLink ? null : getSupabaseClient()),
  openWorkout: rules => openWorkoutLogger({ tab: 'log', returnToFitathlon: true, courseFilter: rules }),
  onOpen: () => overworld?.cancelNavigation(),
  onClose: () => cloudSync.resumeDeferred()
});

let crownExpiryTimer;
function syncTrainerCrown() {
  clearTimeout(crownExpiryTimer);
  const remaining = db().fitathlon.dailyCrownUntil - Date.now();
  for (const canvas of document.querySelectorAll('[data-daily-crown]')) {
    if (remaining > 0 && canvas.hidden) drawGoldCrown(canvas.getContext('2d'), 0, 0);
    canvas.hidden = remaining <= 0;
  }
  if (remaining > 0) crownExpiryTimer = setTimeout(syncTrainerCrown, Math.min(remaining, 2147483647));
}

let lastSyncedWorkout = db().workoutLogs.at(-1)?.id;
store.subscribeToSaves(() => {
  syncTrainerCrown();
  const state = db();
  const lastWorkout = state.workoutLogs.at(-1)?.id;
  if (lastSyncedWorkout === lastWorkout) return;
  lastSyncedWorkout = lastWorkout;
  if (state.fitathlon.activeLobby?.remote && state.fitathlon.activeLobby.status === 'active') {
    fitathlonLobbySync.act('read', { afterPending: true });
  }
});
const region = () => getActiveRegion(db());
const count = () => getCount(db());
const level = () => getLevel(db());
const stage = () => getStage(db());
const cleared = w => isWeekCleared(db(), w, region());
const clears = () => getClears(db(), region());
const petName = () => getLiftlingDisplayName(getLeadLiftling(db())) || nameAt(db().pet ?? 0, stage());

const dialogue = createDialogueController({
  rootEl: dialogueRoot,
  getPet: () => ({ pet: db().pet ?? 0, stage: stage(), lead: getLeadLiftling(db())?.speciesId, accessory: getLeadLiftling(db())?.accessory, rival: db().rival })
});

function partnerPortrait() {
  const lead = getLeadLiftling(db());
  return lead
    ? partnerImage(lead, petName())
    : beast(db().pet, stage());
}

function notice(t) {
  let n = pop.open ? $('#status') : $('#toast');
  if (!n) n = $('#toast');
  if (!n) return;
  n.textContent = t;
  clearTimeout(tm);
  tm = setTimeout(() => { n.textContent = ''; }, 2900);
}

function chime(seq = [620]) {
  ac = playChime(ac, db().sound, seq);
}

function renderPwaBadgesHtml(state = pwa.getState()) {
  const parts = [];
  if (state.isOffline) {
    parts.push('<span class="pwa-pill offline" role="status">Offline · saves locally</span>');
  }
  if (state.updateVisible) {
    parts.push('<button type="button" class="pwa-pill update" data-act="pwaupdate">↻ Update ready</button>');
  }
  return parts.join('');
}

function syncPwaUi() {
  const state = pwa.getState();
  const bar = $('#pwa-bar');
  if (bar) bar.innerHTML = renderPwaBadgesHtml(state);
  const dlgBar = $('#dlg-pwa');
  if (dlgBar) dlgBar.innerHTML = renderPwaBadgesHtml(state);
  if (pop.open && $('#dt')?.textContent === 'Training journal' && !cur && !battleState) {
    showJournal();
  }
}

const modalStack = createModalHistory();
pop.addEventListener('close', () => {
  if (pop.open) return;
  modalStack.reset();
  cloudSync.resumeDeferred();
  if (!dialogue.isOpen() && !activeEvolution) flushPendingEvolutions();
});
pop.addEventListener('cancel', event => {
  if (modalStack.current === 'Guild Account' && guild.getState().busy) event.preventDefault();
});
function dialog(title, content, { backAction } = {}) {
  const normalizedTitle = title === 'Build Region' ? 'New Region' : title;
  if (!pop.open) {
    modalStack.reset();
    overworld?.cancelNavigation();
  }
  const snapshot = { nodes: [...pop.childNodes], scroll: pop.scrollTop, className: pop.className, story: db().story };
  modalStack.navigate(normalizedTitle, snapshot);
  pop.classList.remove('exercise-sheet', 'guild-sheet');
  const isBuilder = builderDraft && (normalizedTitle === 'New Region' || normalizedTitle === 'Edit Region');
  const saveAction = isBuilder ? 'bsave' : title === 'Create New Exercise' ? 'bpsavenew' : '';
  pop.innerHTML = renderModalHeader(normalizedTitle, { canGoBack: Boolean(backAction) || modalStack.depth > 1, backAction, saveAction })
    + '<div id="dlg-pwa" class="dlg-pwa" aria-live="polite">' + renderPwaBadgesHtml() + '</div>'
    + content + '<div id="status" role="status"></div>';
  syncTrainerCrown();
  pop.setAttribute('aria-labelledby', 'dt');
  if (!pop.open) pop.showModal();
  pop.scrollTop = 0;
}

function showIntro({ focusAdvance = false } = {}) {
  overworld?.destroy();
  overworld = null;
  syncWorldControls = null;
  plazaSession?.destroy();
  plazaSession = null;
  dialogue.close(true);
  const s = db();
  const starterOnly = devIntroOverride ? false : s.story.introComplete;
  intro ??= { step: 'welcome', line: 0, trainer: s.trainer, rival: s.rival, pet: null };
  if (devIntroOverride) intro.step = devIntroOverride;
  else if (starterOnly) intro.step = 'starter';
  app.innerHTML = renderIntro({ ...intro, existingStarter: devIntroOverride ? null : s.pet, starterOnly });
  window.scrollTo(0, 0);
  const focus = focusAdvance && intro.step === 'welcome' ? '[data-act="intronext"]' : '#creator-heading';
  $(focus)?.focus({ preventScroll: true });
  renderDevRoot();
}

function creatorWeighIn(form, fields = Object.fromEntries(new FormData(form))) {
  if (!fields.dotsDivision) return {};
  const result = fields.bodyweight === '' ? { bodyweightLbs: null, dotsDivision: fields.dotsDivision } : readWeighIn(fields);
  return { ...result, dotsDivisionChosen: form.elements.dotsDivision.dataset.chosen === 'true' };
}

function readCreatorFields(form) {
  const fields = Object.fromEntries(new FormData(form));
  const { trainerName, title, rivalName } = fields;
  const look = readLook(fields, 'trainer');
  const rivalLook = readLook(fields, 'rival');
  const accent = TRAINER_ACCENTS[look.accentColor] ? look.accentColor : db().trainer.accent;
  const weighIn = creatorWeighIn(form, fields);
  const trainer = title === undefined ? intro?.trainer : {
    ...(trainerName === undefined ? {} : { name: trainerName }),
    accent, title, appearance: look, ...(weighIn.error ? {} : weighIn)
  };
  return {
    trainer, weighInError: weighIn.error,
    rival: rivalName === undefined ? intro?.rival : { name: rivalName, archetype: ARCHETYPE_BY_BUILD[rivalLook.bodyType], appearance: rivalLook },
    pet: fields.pet == null ? intro?.pet : Number(fields.pet),
    nickname: fields.nickname ?? intro?.nickname
  };
}

function saveCreator(form) {
  const { trainer, rival, pet, nickname, weighInError } = readCreatorFields(form);
  const step = form.dataset.creatorForm;
  if (weighInError) {
    const error = form.querySelector('[data-creator-error]');
    error.textContent = weighInError;
    error.hidden = false;
    form.elements.bodyweight.focus();
    return;
  }
  if (step === 'customize') {
    if (store.updateIdentity(trainer, rival)) {
      perform('modalback');
      camp();
      notice('Appearance and Rival saved.');
      return;
    }
  } else {
    Object.assign(intro, { trainer, rival, pet, nickname });
    if (step === 'trainer' || (step === 'rival' && (devIntroOverride || db().pet === null))) {
      intro.step = step === 'trainer' ? 'rival' : 'starter';
      if (devIntroOverride) devIntroOverride = intro.step;
      showIntro();
      return;
    }
    if (devIntroOverride && db().story.introComplete && db().pet !== null) {
      const targetId = getStarterSpeciesId(pet, 0);
      store.devSwitchActivePartner(targetId);
      devIntroOverride = null;
      chime([392, 494, 587, 784]);
      render();
      return;
    }
    const saved = db().story.introComplete
      ? store.adoptStarter(pet, nickname)
      : store.updateIdentity(trainer, rival, { finishIntro: true, petIdx: pet, nickname });
    if (saved) {
      devIntroOverride = null;
      chime([392, 494, 587, 784]);
      render();
      return;
    }
  }
  const error = form.querySelector('[data-creator-error]');
  error.textContent = 'Couldn’t save your choices on this device. Please try again.';
  error.hidden = false;
}

function showCampaign() {
  dialog('Story Campaign', renderCampaign(db()));
}

function showEncounter(id, received = false) {
  const chapter = CHAPTERS.find(item => item.id === id);
  const campaign = getCampaign(db());
  if (!chapter || !(db().story.claimed[id] || campaign.ready && campaign.chapter.id === id)) return;
  dialog(chapter.title, renderEncounter(db(), chapter, received));
}

function getNextSessionInfo() {
  const s = db();
  const r = region();
  const w = Math.max(0, Math.min(r.weeks.length - 1, s.week));
  const weekData = r.weeks[w];
  const coreIds = r.weeklyGoal.filter(sid => weekData.sessions.some(x => x.id === sid));
  const required = coreIds.length ? coreIds : weekData.sessions.filter(x => !x.optional).map(x => x.id);
  const nextCore = required.find(sid => !s.logs[w + sid]) || '';
  const optionalPending = weekData.sessions.filter(x => x.optional && !s.logs[w + x.id]);
  const nextSession = nextCore ? weekData.sessions.find(v => v.id === nextCore) : null;
  return { w, weekData, required, nextCore, nextSession, optionalPending, badge: r.badges[w], isLastWeek: w === r.weeks.length - 1 };
}

function triggerQuickTrain() {
  const s = db();
  const info = getNextSessionInfo();
  if (info.nextSession) {
    startWorkoutWithRestCheck(info.w + info.nextCore, s.drafts[info.w + info.nextCore]?.short ? 'short' : 'full');
  } else if (info.isLastWeek) {
    perform('end');
  } else {
    perform('next');
  }
}

function playStoryBeat(kind, weekIdx = db().week, { force = false, cycle = null, badgeTier = 'bronze', action = null } = {}) {
  const s = db();
  const r = region();
  const effCycle = cycle ?? getRegionCycleCount(s, r.id);
  const key = storyBeatKey(r.id, kind, weekIdx, effCycle);
  if (!force && hasStoryBeat(s, key)) return false;
  const lines = getStoryBeat(r, kind, weekIdx, { cycle: effCycle, badgeTier }).map(line =>
    line.portrait === 'rival' ? { ...line, speaker: 'Rival ' + s.rival.name } : line);
  dialogue.play(lines, {
    action,
    onDone: () => {
      store.markStoryBeatSeen(key);
    }
  });
  return true;
}

function flushPendingBeat() {
  if (flushPendingEvolutions()) return;
  if (!pendingBeat) return;
  const beat = pendingBeat;
  pendingBeat = null;
  playStoryBeat(beat.kind, beat.weekIdx, { force: true, cycle: beat.cycle, badgeTier: beat.badgeTier });
}

function flushPendingEvolutions() {
  if (activeEvolution) return true;
  const pending = store.getPendingEvolutions?.() || [];
  if (!pending.length) return false;
  const entry = pending[0];
  chime([440, 523, 659, 880]);
  activeEvolution = mountEvolutionCutscene({
    entry,
    onReveal: done => {
      store.discoverSpecies(done.toSpeciesId);
      overworld?.setPartner?.({ speciesId: done.toSpeciesId, accessory: getLeadLiftling(db())?.accessory });
      chime([523, 659, 784, 1046]);
    },
    onCancel: cancelled => {
      store.cancelPendingEvolution(cancelled.uid);
      overworld?.setPartner?.({ speciesId: getLeadLiftling(db())?.speciesId, accessory: getLeadLiftling(db())?.accessory });
      chime([392, 330]);
    },
    onComplete: (done, meta = {}) => {
      activeEvolution = null;
      if (!meta.cancelled) store.completePendingEvolution(done.uid);
      camp();
      if (!flushPendingEvolutions()) {
        flushPendingBeat();
      }
    }
  });
  return true;
}

function buildPartnerStatusLine(speciesId, emote) {
  const s = db();
  const lead = getLeadLiftling(s);
  const sp = getSpecies(speciesId || lead?.speciesId);
  const nick = lead ? getLiftlingDisplayName(lead) : sp.name;
  const visits = count();
  const lv = level();
  const moodLines = {
    heart: `${nick} (${sp.name}) hopped happily! It loves keeping a steady pace with you.`,
    sparkle: `${nick} (${sp.name}) sparkles with pride! Lv. ${lv} · ${visits} ${visits === 1 ? 'visit' : 'visits'} together.`,
    note: `${nick} (${sp.name}) hums a cozy trail tune beside you!`
  };
  return moodLines[emote] || `${nick} (${sp.name}) looks eager for your next adventure!`;
}

function showFerryMenu() {
  const s = db();
  const r = region();
  const info = getNextSessionInfo();
  const islandName = info.badge?.island || `${r.regionName} Stage ${info.w + 1}`;
  const isIsland = s.activeMap === 'island';
  dialog(
    'Ferry Dock',
    `<p>Choose where to sail next. Your progress stays safely saved across every island and Region.</p>
    <div class="card active-card">
      <h3>${isIsland ? 'Grove Camp (Home Hub)' : esc(islandName)}</h3>
      <p>${isIsland ? 'Return to the Training Hall, Dojo Board, and Meadow Match Table.' : `Visit ${esc(info.badge?.master || 'the Dojo Master')} on Week ${info.w + 1} of ${esc(r.regionName)}.`}</p>
      ${button(isIsland ? 'sail:grove-camp' : 'sail:island', isIsland ? 'Sail to Grove Camp' : `Board Ferry to ${esc(islandName)}`, 'btn gold wide')}
    </div>
    <div class="actions wrap">
      ${button('regions', 'Switch Regions', 'btn')}
      ${button('frontier', 'Wild Frontier', 'btn')}
    </div>
    ${button('close', 'Stay here', 'btn wide')}`
  );
}

function showTrainerCard({ preserveTab = true } = {}) {
  const s = db();
  if (!preserveTab || !tcTab) tcTab = s.activeRegionId;
  dialog('Trainer Card', renderTrainerCardModal(s, {
    activeRegionTab: tcTab,
    selectedBadgeId: tcBadgeId,
    polishKey: tcPolishKey,
    editing: tcEditing
  }));
}

function controlMode() {
  const mode = db().settings.controlMode;
  return mode === 'off' && !desktopControls.matches ? 'tap' : mode;
}

function showSettings() {
  const state = devMode.getState();
  dialog('Settings',
    '<section class="card">' + renderControlModeSelector(controlMode(), desktopControls.matches)
    + button('sound', db().sound ? 'Mute sounds' : 'Enable sounds', 'btn')
    + '</section>'
    + renderWeighInForm(db().trainer)
    + '<div class="pause-menu">'
    + button('customize', 'Appearance &amp; Rival') + button('account', 'Guild Account')
    + button('journal', 'Training Journal') + button('help', 'How to Play')
    + button('resetmenu', 'Reset &amp; Save Data') + '</div>'
    + '<section class="card pwa-card">' + renderDevToggleSection(state) + '</section>');
}

function showParty(selectedUid = null) {
  partySelectedUid = selectedUid;
  partySwapMoveId = null;
  dialog(selectedUid ? 'Liftling Summary' : 'Party & Roster', renderPartyModal(db(), {
    selectedUid: partySelectedUid,
    swapBenchMoveId: partySwapMoveId
  }));
}

function showShop(tab = shopTab) {
  shopTab = tab;
  dialog('Camp Shop', renderShopModal(db(), shopTab));
}

function showPlayHub() {
  dialog('Rest-Day Play', renderPlayHubModal(db()));
}

function guildOptions() {
  return {
    db: db(),
    configured: auth.configured(),
    online: isOnlineNow(),
    user: currentUser,
    sync: cloudSync.getState(),
    resendSeconds: guild.resendSeconds()
  };
}

function accountIsOpen() {
  return pop.open && modalStack.current === 'Guild Account';
}

function showAccount({ reset = false } = {}) {
  if (reset && guild.getState().view !== 'reset-password') guild.open('account', { email: '' });
  const view = guild.getState().view;
  dialog('Guild Account', renderAccountModal(guild.getState(), guildOptions()), {
    backAction: view !== 'account' && view !== 'reset-password' ? 'guildback' : undefined
  });
  $('#dt').tabIndex = -1;
  pop.classList.add('guild-sheet');
}

function renderGuildView({ focus = true } = {}) {
  if (welcomeActive) app.innerHTML = renderWelcome(guild.getState(), guildOptions());
  else showAccount();
  if (focus) ($('#guild-form-title') || $('#guild-welcome-title') || $('#dt'))?.focus?.({ preventScroll: true });
}

function updateGuildForm() {
  const root = welcomeActive ? app : accountIsOpen() ? pop : null;
  if (!root) return;
  const state = guild.getState();
  for (const kind of ['error', 'message']) {
    const feedback = root.querySelector('[data-guild-' + kind + ']');
    if (feedback && feedback.textContent !== state[kind]) {
      feedback.textContent = state[kind];
      feedback.hidden = !state[kind];
    }
  }
  const availability = root.querySelector('[data-guild-unavailable]');
  const offline = !isOnlineNow() && !['signout', 'link'].includes(state.view);
  const unavailable = !auth.configured() ? 'Guild accounts are unavailable in this build.'
    : offline ? 'You’re offline. You can continue when you’re back online.' : '';
  if (availability) {
    if (availability.textContent !== unavailable) availability.textContent = unavailable;
    availability.hidden = !unavailable;
  }
  const submit = root.querySelector('[data-guild-submit]');
  if (submit) submit.disabled = state.busy || Boolean(unavailable);
  const resend = root.querySelector('[data-act="guildresend"]');
  if (resend) {
    const seconds = guild.resendSeconds();
    const label = seconds ? 'Resend Code (' + seconds + 's)' : 'Resend Code';
    if (resend.textContent !== label) resend.textContent = label;
    resend.disabled = Boolean(seconds || state.busy || unavailable);
  }
}

const cloudSync = createCloudSync({
  store,
  canApply: () => !worldTransition && !overworld?.isEntering() && !battleState && !workoutLoggerOverlay
    && !fitathlonUi.isOpen() && (!pop.open || (accountIsOpen() && !cur)),
  onApply: () => {
    if (loadingGuildSave && hasSaveProgress(db())) loadingGuildSave = false;
    if (!welcomeActive) render();
    if (accountIsOpen() && guild.getState().view === 'account') showAccount();
  },
  onStatus: sync => {
    const node = accountIsOpen() && $('#guild-sync-status');
    if (!node) return;
    const focusedAction = document.activeElement?.dataset.act;
    node.innerHTML = renderSyncStatus(sync);
    if (focusedAction === 'syncnow') node.querySelector('[data-act="syncnow"]')?.focus({ preventScroll: true });
  }
});

function rememberGuest() {
  guestMode = true;
  try { localStorage.setItem(GUEST_MODE_KEY, 'true'); } catch {}
}

function rememberRecovery(user) {
  recoveryUser = user;
  try {
    if (user) sessionStorage.setItem(recoveryKey, user.id);
    else sessionStorage.removeItem(recoveryKey);
  } catch {}
}

function activateGuildUser(user) {
  const changed = currentUser?.id !== user?.id;
  currentUser = user || null;
  if (!changed) return;
  const wasWelcome = welcomeActive;
  if (user) welcomeActive = false;
  loadingGuildSave = Boolean(user && !hasSaveProgress(db()));
  const connection = cloudSync.connect(user?.id || null);
  if (loadingGuildSave) {
    render();
    connection.then(() => {
      if (currentUser?.id !== user.id || !loadingGuildSave) return;
      loadingGuildSave = false;
      render();
    });
  } else if (wasWelcome && user) {
    render();
  } else if (!welcomeActive && db().pet != null && db().activeMap === 'grove-plaza' && !cur && !battleState) {
    camp();
  }
  if (user) connection.then(() => {
    if (currentUser?.id === user.id) flushOfflineRaidStrikes({ quiet: true });
  });
}

async function submitGuildForm(fields, { resend = false } = {}) {
  const previous = guild.getState();
  const wasVerified = previous.verified;
  if (previous.busy) return;
  if (previous.view === 'link') {
    guild.open('account', { message: 'This device is linked to your Guild Account.' });
    renderGuildView();
    await cloudSync.authorizeLink();
    if (db().activeMap === 'grove-plaza' && db().pet != null) camp();
    flushOfflineRaidStrikes({ quiet: true });
    return;
  }
  const request = resend ? guild.resend() : guild.submit(fields, currentUser);
  updateGuildForm();
  const result = await request;
  if (result.recoveryUser) rememberRecovery(result.recoveryUser);
  if (result.signedOut) {
    rememberGuest();
    activateGuildUser(null);
  } else if (result.user || (result.completed && recoveryUser)) {
    const user = result.user || recoveryUser;
    rememberRecovery(null);
    const wasWelcome = welcomeActive;
    activateGuildUser(user);
    if (wasWelcome) {
      notice(guild.getState().message);
      return;
    }
  }
  if (previous.view !== guild.getState().view || wasVerified !== guild.getState().verified) renderGuildView();
  else updateGuildForm();
}

function showRaidShrine() {
  const titan = getWeeklyTitan();
  dialog(`${titan.name}`, renderRaidModal(db(), {
    connected: Boolean(currentUser && auth.configured() && !cloudSync.getState().needsLink && isOnlineNow())
  }));
}

function showInspectPeer(peer) {
  if (!peer) return;
  inspectingPeerId = peer.id;
  const check = plazaSession ? plazaSession.canCheer(peer.id) : { ok: true, remainingMs: 0 };
  const sec = Math.ceil((check.remainingMs || 0) / 1000);
  dialog(`${peer.trainerName}`, renderInspectTrainerModal(peer, { cheerCooldownSec: sec }));
}

function plazaStatus() {
  if (plazaMode === 'live') return 'Live Plaza · ' + plazaOnlineCount + (plazaOnlineCount === 1 ? ' Trainer' : ' Trainers');
  if (plazaMode === 'connecting') return 'Connecting to Guild';
  return 'Local Plaza';
}

function syncPlazaHudOnly() {
  const badge = $('#plaza-status-pill');
  if (badge) {
    badge.textContent = plazaStatus();
    badge.classList.toggle('match', plazaMode === 'live');
  }
  const bossPill = $('#plaza-boss-hp');
  if (bossPill) {
    const titan = getWeeklyTitan();
    const boss = ensureLocalBossForWeek(db().raidState?.localBoss, titan.weekKey);
    const pct = Math.round(Math.max(0, Math.min(1, boss.currentHp / Math.max(1, boss.maxHp))) * 100);
    bossPill.style.width = `${pct}%`;
  }
}

async function flushOfflineRaidStrikes({ quiet = false } = {}) {
  const pending = store.getPendingRaidStrikes();
  if (!pending.length || !currentUser || cloudSync.getState().needsLink || !isOnlineNow()) return;
  const id = currentUser.id;
  const sb = getSupabaseClient();
  if (!sb) return;
  const res = await submitPendingRaidStrikes(pending, db().trainerName, sb);
  if (res.confirmed.length && currentUser?.id === id) {
    store.markRaidStrikesSubmitted(res.confirmed);
    if (res.latestBoss) {
      store.syncLocalBossState(res.latestBoss);
    }
    syncPlazaHudOnly();
    if (!quiet) notice(`Synced ${res.confirmed.length} Guild Raid ${res.confirmed.length === 1 ? 'Strike' : 'Strikes'}!`);
  }
}

async function refreshCloudWorldBoss() {
  const sb = getSupabaseClient();
  if (!sb || !currentUser || cloudSync.getState().needsLink || !isOnlineNow()) return;
  const id = currentUser.id;
  const res = await fetchWeeklyBoss(new Date(), sb);
  if (res.ok && res.boss && currentUser?.id === id) {
    store.syncLocalBossState(res.boss);
    syncPlazaHudOnly();
    if (pop.open && $('#dt')?.textContent === getWeeklyTitan().name) {
      showRaidShrine();
    }
  }
}

function buildSelfPlazaProfile() {
  const s = db();
  const lead = getLeadLiftling(s);
  const rank = getTrainerRank(s);
  return {
    id: currentUser?.id || `local-${(s.trainerName || 'trainer').toLowerCase().replace(/[^a-z0-9]/g, '') || 'self'}`,
    trainerName: s.trainerName || 'Trainer',
    trainerRank: rank.name,
    plazaTitle: s.plazaTitle === 'newcomer' ? GUILD_TITLES[s.trainer.title] : getPlazaTitleMeta(s.plazaTitle).label,
    leadSpeciesId: lead?.speciesId || 'mossby',
    leadStage: stage(),
    leadVariant: lead?.variant || 'default',
    badgeCount: getTotalBadges(s),
    totalVisits: count(),
    appearance: s.trainer.appearance,
    partnerAccessory: lead?.accessory,
    palette: trainerSprite(s.trainer.style, s.trainer.accent).id
  };
}

function closeBattleScreen({ triggerEvo = true } = {}) {
  if (battleScreen) {
    const screen = battleScreen;
    battleScreen = null;
    screen.destroy();
  }
  battleState = null;
  battleSubMenu = 'root';
  battleRewards = null;
  syncPwaUi();
  if (triggerEvo && !pop.open && !dialogue.isOpen() && !activeEvolution) {
    flushPendingEvolutions();
  }
}

function launchBattleScreen() {
  if (!battleState) return;
  if (pop.open) pop.close();
  if (colosseumOverlay) {
    colosseumOverlay.remove();
    colosseumOverlay = null;
  }
  if (battleScreen) {
    battleScreen.destroy();
    battleScreen = null;
  }
  const activeState = battleState;
  let versusOutcomeRecorded = false;
  battleScreen = mountBattleScreen({
    battleState: activeState,
    getDb: db,
    regionTheme: region()?.theme || 'verdant',
    onVictory: st => {
      if (st.mode === 'colosseum' && st.context?.colosseumKind === 'gauntlet') {
        const rd = Number(st.context.round || 1);
        const isFinal = rd >= GAUNTLET_TOTAL_ROUNDS;
        if (colosseumRun) {
          syncRunSquadFromBattle(colosseumRun, st);
          colosseumRun.cleared = isFinal;
          if (!isFinal) colosseumRun.round = rd + 1;
        }
        const rw = store.recordColosseumProgress({ kind: 'gauntlet', round: rd, cleared: isFinal, outcome: 'won' });
        battleRewards = rw;
        camp();
        return rw;
      }
      if (st.mode === 'colosseum' && st.context?.colosseumKind === 'versus') {
        versusOutcomeRecorded = true;
        const rw = store.recordColosseumProgress({
          kind: 'versus',
          outcome: 'won',
          challengerId: st.context?.challengerId || null,
          challengerName: st.context?.challengerName || ''
        });
        battleRewards = rw;
        camp();
        return rw;
      }
      const rw = store.recordBattleResult(st.mode, 'won');
      battleRewards = rw;
      camp();
      return rw;
    },
    onConsumeItem: itemId => {
      store.consumeInventoryItem(itemId, 1);
    },
    onBefriend: speciesId => {
      const added = store.addLiftlingToRoster(speciesId);
      if (added) notice(`${getSpecies(speciesId).name} joined your ${added.addedToParty ? 'Party' : 'Roster'}!`);
      camp();
    },
    onBattleResolved: st => {
      if (st.context?.carryCondition) store.recordSquadCondition(st.playerTeam);
    },
    onOutcomeAction: action => {
      const wasArena = activeState.mode === 'arena';
      const wasGauntlet = activeState.mode === 'colosseum' && activeState.context?.colosseumKind === 'gauntlet';
      const wasVersus = activeState.mode === 'colosseum' && activeState.context?.colosseumKind === 'versus';
      const lostGauntlet = wasGauntlet && activeState.status === 'lost';
      if (wasVersus && !versusOutcomeRecorded && activeState.status === 'lost') {
        versusOutcomeRecorded = true;
        store.recordColosseumProgress({
          kind: 'versus',
          outcome: 'lost',
          challengerId: activeState.context?.challengerId || null,
          challengerName: activeState.context?.challengerName || ''
        });
      }
      if (lostGauntlet && colosseumRun) colosseumRun.failed = true;
      closeBattleScreen({ triggerEvo: false });
      if (action === 'colnext' && wasGauntlet && colosseumRun && !colosseumRun.cleared && !colosseumRun.failed) {
        showGauntletIntermission();
      } else if (action === 'colosseum') {
        openColosseumLobby(wasVersus ? 'versus' : 'gauntlet');
      } else if (action === 'party') {
        showParty();
      } else if (action === 'arena' && wasArena) {
        startBattle('arena', db().week);
      } else {
        camp();
        if (!dialogue.isOpen() && !activeEvolution) flushPendingEvolutions();
        flushPendingBeat();
      }
    },
    chime,
    notice
  });
}

function closeColosseumOverlay() {
  if (colosseumOverlay) {
    colosseumOverlay.remove();
    colosseumOverlay = null;
  }
  if (!workoutLoggerOverlay) document.body.classList.remove('prb-lock-scroll');
}

function closeWorkoutLogger({ returnToCol = workoutReturnToColosseum } = {}) {
  if (workoutLoggerOverlay) {
    workoutLoggerOverlay.close();
    workoutLoggerOverlay.remove();
    workoutLoggerOverlay = null;
  }
  workoutDraft = routineEditor = null;
  fitathlonDrafts.clear();
  workoutReturnToColosseum = false;
  const returnToFitathlon = workoutReturnToFitathlon;
  workoutReturnToFitathlon = false;
  if (returnToFitathlon) {
    document.body.classList.remove('prb-lock-scroll');
    fitathlonUi.open();
    return;
  }
  cloudSync.resumeDeferred();
  if (returnToCol && db().pet !== null) {
    openColosseumLobby('versus');
    return;
  }
  if (!colosseumOverlay) document.body.classList.remove('prb-lock-scroll');
}

function syncWorkoutLoggerTotals() {
  if (!workoutLoggerOverlay || !workoutDraft) return;
  const totals = calculateSessionTotals(workoutDraft.exercises || []);
  const tonEl = workoutLoggerOverlay.querySelector('#wl-live-tonnage');
  const setsEl = workoutLoggerOverlay.querySelector('#wl-live-sets');
  if (tonEl) tonEl.textContent = formatVolume(totals.tonnage);
  if (setsEl) setsEl.textContent = String(totals.totalSets);
  const cardioEl = workoutLoggerOverlay.querySelector('#wl-live-cardio');
  if (cardioEl) {
    cardioEl.hidden = !totals.cardioMinutes;
    cardioEl.textContent = `${totals.cardioMinutes} min cardio`;
  }
  totals.exercises.forEach((ex, idx) => {
    const rowEl = workoutLoggerOverlay.querySelector(`[data-wl-row-tonnage="${idx}"]`);
    if (rowEl) {
      rowEl.textContent = ex.mode === 'cardio'
        ? `${ex.minutes || 20} min`
        : ex.mode === 'bodyweight'
          ? 'Bodyweight'
          : formatVolume(ex.tonnage);
    }
  });
}

function workoutNotice(message, error = false) {
  const status = workoutLoggerOverlay?.querySelector('#wl-status');
  if (status) {
    status.textContent = message;
    status.classList.toggle('wl-fit-error', error);
  }
}

function onWorkoutLabClick(event) {
  const btn = event.target.closest('[data-wl]');
  if (!btn || btn.disabled) return;
  const [cmd, arg, session] = btn.dataset.wl.split(':');
  const index = Number(arg);
  const currentScroll = workoutLoggerOverlay.querySelector('.wl-body').scrollTop;
  let focus = `[data-wl="${btn.dataset.wl}"]`;
  let scrollTop = currentScroll;
  let feedback = '';

  switch (cmd) {
    case 'close':
      closeWorkoutLogger();
      return;
    case 'tab':
      workoutTab = arg;
      scrollTop = 0;
      break;
    case 'split':
      workoutDraft = createWorkoutDraft(arg);
      break;
    case 'start-today':
      workoutDraft = todaysWorkoutDraft(db());
      workoutTab = 'log';
      focus = '[data-wl="tab:log"]';
      scrollTop = 0;
      break;
    case 'activate':
      if (!store.setActiveWorkoutProgram(arg)) {
        workoutNotice('Could not set the active program on this device.');
        return;
      }
      focus = '[data-wl="tab:programs"]';
      feedback = 'Active program updated.';
      break;
    case 'program': {
      const draft = workoutProgramDraft(db().workoutRoutines, arg, Number(session));
      if (!draft) return;
      workoutDraft = draft;
      workoutTab = 'log';
      focus = '[data-wl="tab:log"]';
      scrollTop = 0;
      break;
    }
    case 'course':
      if (!workoutCourseFilter?.events.includes(arg)) return;
      fitathlonDrafts.set(workoutCourseFilter.course, workoutDraft);
      workoutCourseFilter = { ...workoutCourseFilter, course: arg };
      workoutDraft = fitathlonDrafts.get(arg) || {
        ...createWorkoutDraft(arg === 'stamina' ? 'cardio' : 'freestyle'),
        exercises: [newFitathlonExercise(workoutCourseFilter, arg)]
      };
      scrollTop = 0;
      break;
    case 'add':
      if (workoutDraft.exercises.length >= SANITY_CAPS.maxExercisesPerSession) return;
      workoutDraft.exercises.push(workoutCourseFilter
        ? newFitathlonExercise(workoutCourseFilter, workoutCourseFilter.course)
        : { ...newWorkoutExercise(), mode: arg, minutes: 25, intensity: 'moderate' });
      focus = `[data-wl-field="${workoutCourseFilter ? 'preset' : 'name'}"][data-wl-idx="${workoutDraft.exercises.length - 1}"]`;
      break;
    case 'remove':
      if (workoutDraft.exercises.length <= 1) return;
      workoutDraft.exercises.splice(index, 1);
      focus = `[data-wl-field="name"][data-wl-idx="${Math.min(index, workoutDraft.exercises.length - 1)}"]`;
      break;
    case 'routine-new':
    case 'routine-edit': {
      const routine = db().workoutRoutines.find(item => item.id === arg && !item.deleted);
      routineEditor = routine
        ? { ...routine, exercises: routine.exercises.map(ex => ({ ...ex })) }
        : { name: '', exercises: [newWorkoutExercise()] };
      focus = '[data-routine-name]';
      scrollTop = 0;
      break;
    }
    case 'routine-cancel':
      routineEditor = null;
      focus = '[data-wl="routine-new"]';
      break;
    case 'routine-add':
      if (routineEditor.exercises.length >= SANITY_CAPS.maxExercisesPerSession) return;
      routineEditor.exercises.push(newWorkoutExercise());
      focus = `[data-routine-row="${routineEditor.exercises.length - 1}"][data-routine-field="name"]`;
      break;
    case 'routine-remove':
      if (routineEditor.exercises.length <= 1) return;
      routineEditor.exercises.splice(index, 1);
      focus = '[data-wl="routine-add"]';
      break;
    case 'routine-delete':
    case 'routine-keep':
      routineEditor.confirmDelete = cmd === 'routine-delete';
      focus = routineEditor.confirmDelete ? '[data-wl="routine-keep"]' : '[data-wl="routine-delete"]';
      break;
    case 'routine-confirm-delete':
      if (!store.deleteWorkoutRoutine(routineEditor.id)) {
        workoutNotice('Could not delete the routine on this device.');
        return;
      }
      routineEditor = null;
      focus = '[data-wl="routine-new"]';
      feedback = 'Routine deleted.';
      break;
    case 'save': {
      if (workoutCourseFilter && workoutDraft.exercises.some(ex => !fitathlonLogModes(workoutCourseFilter).includes(ex.mode))) {
        workoutNotice('This exercise mode is unavailable for the selected Fitathlon courses.', true);
        return;
      }
      const blankIndex = workoutDraft.exercises.findIndex(ex => !ex.name.trim());
      if (blankIndex !== -1) {
        workoutNotice('Enter a name for each exercise before saving.', Boolean(workoutCourseFilter));
        workoutLoggerOverlay.querySelector(`[data-wl-field="name"][data-wl-idx="${blankIndex}"]`)?.focus();
        return;
      }
      const saved = store.addWorkoutLog(workoutCourseFilter
        ? { ...workoutDraft, fitathlonLobbyId: workoutCourseFilter.lobbyId } : workoutDraft);
      if (saved?.error) {
        const alert = workoutLoggerOverlay.querySelector(`[data-wl-error="${saved.index}"]`);
        if (alert) {
          alert.hidden = false;
          alert.textContent = saved.error;
          alert.scrollIntoView({ block: 'nearest' });
        } else workoutNotice(saved.error, true);
        return;
      }
      if (!saved) {
        workoutNotice('Could not save the workout on this device.');
        return;
      }
      colosseumChallengers = createFallbackVersusChallengers(db(), level());
      chime([523, 659, 784]);
      if (workoutCourseFilter) {
        const { course, events } = workoutCourseFilter;
        if (events.length === 1) {
          closeWorkoutLogger();
          return;
        }
        workoutDraft = { ...workoutDraft, exercises: [newFitathlonExercise(workoutCourseFilter, course)] };
        feedback = `${FITATHLON_EVENTS[course]} workout saved.`;
        scrollTop = 0;
        focus = `[data-wl="course:${course}"]`;
        break;
      }
      workoutDraft = createWorkoutDraft('freestyle');
      workoutTab = 'history';
      focus = '[data-wl="tab:history"]';
      scrollTop = 0;
      feedback = saved.entry.capped ? 'Workout saved. Values above the limits were capped.' : 'Workout saved.';
      renderDevRoot();
      break;
    }
    default:
      return;
  }

  renderWorkoutLogger({ focus, scrollTop });
  if (feedback) workoutNotice(feedback);
}

function renderWorkoutLogger({ focus, scrollTop = 0 } = {}) {
  if (!workoutLoggerOverlay) {
    workoutLoggerOverlay = document.createElement('dialog');
    workoutLoggerOverlay.id = 'workout-logger-overlay';
    workoutLoggerOverlay.className = 'col-overlay';
    workoutLoggerOverlay.setAttribute('aria-labelledby', 'wl-title');
    workoutLoggerOverlay.addEventListener('cancel', event => {
      event.preventDefault();
      closeWorkoutLogger();
    });
    workoutLoggerOverlay.addEventListener('click', onWorkoutLabClick);
    workoutLoggerOverlay.addEventListener('submit', event => {
      if (!event.target.matches('[data-wl-routine]')) return;
      event.preventDefault();
      if (!routineEditor.name.trim() || routineEditor.exercises.some(ex => !ex.name.trim())) {
        workoutNotice('Enter a name for the routine and each exercise.');
        return;
      }
      if (!store.saveWorkoutRoutine(routineEditor)) {
        workoutNotice('Could not save the routine on this device.');
        return;
      }
      routineEditor = null;
      renderWorkoutLogger({ focus: '[data-wl="routine-new"]' });
      workoutNotice('Routine saved.');
    });
    workoutLoggerOverlay.addEventListener('input', event => {
      const el = event.target;
      const { routineRow, routineField, wlField, wlIdx } = el.dataset;
      if (el.matches('[data-routine-name]')) routineEditor.name = el.value;
      if (routineField) routineEditor.exercises[Number(routineRow)][routineField] = el.value;
      if (wlField && !['mode', 'preset'].includes(wlField)) {
        workoutDraft.exercises[Number(wlIdx)][wlField] = el.type === 'number' && el.value !== '' ? Number(el.value) : el.value;
        const alert = workoutLoggerOverlay.querySelector(`[data-wl-error="${wlIdx}"]`);
        if (alert) { alert.hidden = true; alert.textContent = ''; }
        syncWorkoutLoggerTotals();
      }
    });
    workoutLoggerOverlay.addEventListener('change', event => {
      const el = event.target;
      if (el.dataset.wlField === 'preset' && workoutCourseFilter) {
        workoutDraft.exercises[Number(el.dataset.wlIdx)] = newFitathlonExercise(workoutCourseFilter, workoutCourseFilter.course, el.value);
        renderWorkoutLogger({
          focus: `[data-wl-field="preset"][data-wl-idx="${el.dataset.wlIdx}"]`,
          scrollTop: workoutLoggerOverlay.querySelector('.wl-body').scrollTop
        });
        return;
      }
      if (el.dataset.wlField !== 'mode') return;
      const row = workoutDraft.exercises[Number(el.dataset.wlIdx)];
      row.mode = el.value;
      if (row.mode === 'bodyweight') row.weight = 0;
      renderWorkoutLogger({
        focus: `[data-wl-field="mode"][data-wl-idx="${el.dataset.wlIdx}"]`,
        scrollTop: workoutLoggerOverlay.querySelector('.wl-body').scrollTop
      });
    });
    document.body.appendChild(workoutLoggerOverlay);
  }

  workoutLoggerOverlay.innerHTML = renderWorkoutLoggerModal(db(), workoutDraft, {
    tab: workoutTab, editor: routineEditor, leagueMode: colosseumLeagueMode, courseFilter: workoutCourseFilter
  });
  if (!workoutLoggerOverlay.open) workoutLoggerOverlay.showModal();
  workoutLoggerOverlay.querySelector('.wl-body').scrollTop = scrollTop;
  if (focus) workoutLoggerOverlay.querySelector(focus)?.focus();
}

function openWorkoutLogger({ returnToColosseum = false, returnToFitathlon = false, courseFilter = null, tab = returnToColosseum ? 'log' : 'programs', draft = null } = {}) {
  overworld?.cancelNavigation();
  workoutReturnToColosseum = returnToColosseum;
  workoutReturnToFitathlon = returnToFitathlon;
  workoutCourseFilter = courseFilter ? { ...courseFilter, course: courseFilter.events[0] } : null;
  if (colosseumOverlay) closeColosseumOverlay();
  if (pop.open) pop.close();
  workoutTab = tab;
  workoutDraft = draft || createWorkoutDraft(workoutCourseFilter?.course === 'stamina' ? 'cardio' : returnToColosseum ? 'push' : 'freestyle');
  if (workoutCourseFilter) workoutDraft.exercises = [newFitathlonExercise(workoutCourseFilter, workoutCourseFilter.course)];
  routineEditor = null;
  renderWorkoutLogger({ focus: `[data-wl="tab:${workoutTab}"]` });
}

function renderColosseumOverlay(view = colosseumView) {
  colosseumView = view;
  if (pop.open) pop.close();
  if (!colosseumOverlay) {
    overworld?.cancelNavigation();
    colosseumOverlay = document.createElement('div');
    colosseumOverlay.id = 'colosseum-overlay';
    colosseumOverlay.className = 'col-overlay';
    colosseumOverlay.addEventListener('click', e => {
      const act = e.target.closest('[data-col]');
      if (!act || act.disabled) return;
      e.preventDefault();
      e.stopPropagation();
      const [cmd, arg] = String(act.dataset.col || '').split(':');
      if (cmd === 'close') {
        closeColosseumOverlay();
      } else if (cmd === 'tab') {
        colosseumTab = arg === 'gauntlet' ? 'gauntlet' : arg === 'weekly' ? 'weekly' : 'versus';
        renderColosseumOverlay('lobby');
        if (colosseumTab === 'versus' && !colosseumChallengers.length) refreshPlazaChallengers();
      } else if (cmd === 'league') {
        colosseumLeagueMode = arg === 'consistency' ? 'consistency' : 'open';
        renderColosseumOverlay('lobby');
      } else if (cmd === 'select') {
        colosseumSelectedId = arg;
        renderColosseumOverlay('lobby');
      } else if (cmd === 'open-logger') {
        openWorkoutLogger({ returnToColosseum: true });
      } else if (cmd === 'refresh-versus') {
        refreshPlazaChallengers();
      } else if (cmd === 'start-gauntlet') {
        startGauntletRun({ startRound: 1 });
      } else if (cmd === 'resume-gauntlet') {
        launchCurrentGauntletRound();
      } else if (cmd === 'challenge') {
        startVersusChallenge(arg);
      } else if (cmd === 'reward') {
        const res = applyGauntletReward(colosseumRun, arg);
        if (res.ok) {
          for (const it of res.grantItems || []) {
            store.grantInventoryItem(it.id, it.qty);
          }
          chime([523, 659, 784]);
          notice(`Picked ${res.reward.name}!`);
          launchCurrentGauntletRound();
        }
      } else if (cmd === 'exit-run') {
        colosseumTab = 'gauntlet';
        renderColosseumOverlay('lobby');
      }
    });
    document.body.appendChild(colosseumOverlay);
  }
  document.body.classList.add('prb-lock-scroll');
  if (colosseumView === 'intermission' && colosseumRun) {
    colosseumOverlay.innerHTML = renderGauntletIntermission(colosseumRun);
  } else {
    const list = colosseumChallengers.length ? colosseumChallengers : createFallbackVersusChallengers(db(), level());
    if (!colosseumSelectedId || !list.some(c => c.id === colosseumSelectedId)) {
      colosseumSelectedId = list[0]?.id || null;
    }
    colosseumOverlay.innerHTML = renderColosseumLobby(db(), {
      activeTab: colosseumTab,
      challengers: list,
      selectedChallengerId: colosseumSelectedId,
      leagueMode: colosseumLeagueMode,
      versusSource: colosseumVersusSource,
      liveCount: colosseumLiveCount,
      loadingVersus: colosseumLoading,
      activeRun: colosseumRun,
      playerLevel: level()
    });
  }
}

async function refreshPlazaChallengers() {
  colosseumLoading = true;
  if (colosseumOverlay && colosseumView === 'lobby' && colosseumTab === 'versus') {
    renderColosseumOverlay('lobby');
  }
  const client = currentUser && !cloudSync.getState().needsLink ? getSupabaseClient() : null;
  const res = await fetchPlazaChallengers({
    client,
    currentUserId: currentUser?.id || null,
    db: db(),
    playerLevel: level(),
    online: isOnlineNow()
  });
  colosseumChallengers = res.challengers;
  colosseumVersusSource = res.source;
  colosseumLiveCount = res.liveCount;
  colosseumLoading = false;
  if (colosseumOverlay && colosseumView === 'lobby' && colosseumTab === 'versus') {
    renderColosseumOverlay('lobby');
  }
}

function openColosseumLobby(tab = 'versus') {
  if (db().pet === null) {
    notice('Adopt a starter Liftling first!');
    return;
  }
  colosseumTab = tab === 'gauntlet' ? 'gauntlet' : tab === 'weekly' ? 'weekly' : 'versus';
  if (!colosseumChallengers.length || colosseumVersusSource === 'fallback') {
    colosseumChallengers = createFallbackVersusChallengers(db(), level());
  }
  renderColosseumOverlay('lobby');
  if (colosseumTab === 'versus') refreshPlazaChallengers();
}

function showGauntletIntermission() {
  if (!colosseumRun) return openColosseumLobby('gauntlet');
  chime([523, 659, 784]);
  renderColosseumOverlay('intermission');
}

function startGauntletRun({ startRound = 1 } = {}) {
  const s = db();
  const lv = level();
  const playerTeam = buildPartyBattleTeam(s, lv);
  if (!playerTeam.length) {
    notice('Adopt a starter Liftling first!');
    return;
  }
  colosseumRun = createGauntletRun({ playerTeam, playerLevel: lv, db: s, startRound });
  launchCurrentGauntletRound();
}

function launchCurrentGauntletRound() {
  if (!colosseumRun) return startGauntletRun({ startRound: 1 });
  const cfg = buildGauntletRoundConfig(colosseumRun, db());
  battleState = createBattle(cfg);
  battleSubMenu = 'root';
  battleRewards = null;
  chime([520, 660]);
  launchBattleScreen();
}

function startVersusChallenge(challengerId) {
  const s = db();
  const lv = level();
  const list = colosseumChallengers.length ? colosseumChallengers : createFallbackVersusChallengers(s, lv);
  const challenger = list.find(c => c.id === challengerId) || list[0];
  const playerTeam = buildPartyBattleTeam(s, lv);
  if (!playerTeam.length) {
    notice('Adopt a starter Liftling first!');
    return;
  }
  const cfg = buildVersusBattleConfig(challenger, lv, {
    playerTeam,
    db: s,
    leagueMode: colosseumLeagueMode
  });
  battleState = createBattle(cfg);
  battleSubMenu = 'root';
  battleRewards = null;
  chime([520, 660]);
  launchBattleScreen();
}

function renderBattleDialog() {
  if (!battleState) return;
  launchBattleScreen();
}

function startBattle(mode, weekIdx = db().week, { practice = false } = {}) {
  const s = db();
  const r = region();
  const lv = level();
  const carryCondition = STORY_MAPS.includes(s.activeMap) && mode !== 'arena' && !practice;
  const playerTeam = buildPartyBattleTeam(s, lv, { carryCondition });
  if (!playerTeam.length) {
    notice('Adopt a starter Liftling first!');
    return;
  }
  if (playerTeam.every(unit => unit.fainted)) {
    notice('Your squad needs recovery. Visit the hydration bench in the Workout Lab.');
    return;
  }
  let config;
  if (mode === 'wild') config = buildWildEncounter(r, weekIdx, lv);
  else if (mode === 'dojo') config = buildDojoTeam(r, weekIdx, lv, { practice });
  else if (mode === 'rival') config = buildRivalTeam(r, weekIdx, lv, s.rival.name);
  else config = buildArenaTeam(lv);

  battleState = createBattle({
    ...config,
    mode,
    playerTeam,
    context: { ...config.context, carryCondition }
  });
  battleSubMenu = 'root';
  battleRewards = null;
  chime([520, 660]);
  launchBattleScreen();
}

function handleWorldInteract(interactable) {
  if (!interactable) return;
  chime([520]);
  if (interactable.action === 'lab-coach') {
    const { programName } = todaysWorkout(db());
    dialogue.play([{
      portrait: 'coach', speaker: 'Coach',
      text: `Welcome to the Workout Lab! Your active workout is ${programName}. Want to view your programs?`
    }], {
      choices: [
        { label: 'Yes, view Programs', onSelect: () => openWorkoutLogger({ tab: 'programs' }) },
        { label: 'Not right now' }
      ]
    });
    return;
  }
  const station = workoutStationView(interactable.action, db());
  if (station) {
    openWorkoutLogger(station);
    return;
  }
  const s = db();
  if (playPavilionInteraction(interactable, { dialogue, openColosseum: openColosseumLobby, openFitathlon: fitathlonUi.open })) return;
  const info = getNextSessionInfo();
  switch (interactable.action) {
    case 'train':
      triggerQuickTrain();
      break;
    case 'board':
      planView(info.w);
      break;
    case 'match':
      showPlayHub();
      break;
    case 'ferry':
      showFerryMenu();
      break;
    case 'return-camp':
      store.setActiveMap('grove-camp', { x: 7, y: s.activeMap === 'grove-plaza' ? 1 : 7, dir: s.activeMap === 'grove-plaza' ? 'down' : 'up' });
      notice('Returned to Grove Camp!');
      camp();
      break;
    case 'plaza':
      store.setActiveMap('grove-plaza', { x: 7, y: 8, dir: 'up' });
      notice('Entered Grove Plaza!');
      camp();
      break;
    case 'raid':
      showRaidShrine();
      break;
    case 'colosseum':
      openColosseumLobby('versus');
      break;
    case 'lab-recovery':
      if (store.recoverActiveSquad()) {
        overworld?.celebrateRecovery();
        chime([523, 659, 784, 1046]);
        notice('Squad fully restored! Warm up with light sets, and take an easy walk on rest days.');
      } else notice('Could not save your squad’s recovery on this device.');
      break;
    case 'account':
      showAccount({ reset: true });
      break;
    case 'emotes':
      dialog('Plaza Emotes', renderEmotePickerModal());
      break;
    case 'professor':
      dialogue.play([{ portrait: 'professor', speaker: PROFESSOR, role: 'Guild field journals',
        text: 'Let’s check your field journal. A short visit counts just as much as a full one, and your partner is happy to rest with you.' }],
      { action: { label: 'Story Campaign', onClick: showCampaign } });
      break;
    case 'rival':
      playStoryBeat('rival', info.w, {
        force: true,
        action: { label: 'Spar ' + s.rival.name, onClick: () => startBattle('rival', info.w) }
      });
      break;
    case 'master': {
      const hasB = !!s.logs[info.w + 'B'];
      playStoryBeat('master-greet', info.w, {
        force: true,
        action: {
          label: hasB ? 'Dojo Match' : 'Practice Spar',
          onClick: () => startBattle('dojo', info.w, { practice: !hasB })
        }
      });
      break;
    }
    case 'wild-route':
      startBattle('wild', info.w);
      break;
    case 'card':
      showTrainerCard({ preserveTab: false });
      break;
    default:
      break;
  }
}

function worldMap(s, mapId, weeklyTitan = null) {
  const r = region();
  if (mapId === SPAWN_HUB) return createSpawnHubMap();
  if (mapId === WORKOUT_LAB || mapId === MULTIPLAYER_LOBBY) return createInteriorMap(mapId);
  if (mapId === 'grove-plaza') return createGrovePlazaMap(weeklyTitan);
  if (mapId === 'island') return createIslandMap(r, getNextSessionInfo().w, s.rival.name);
  return createGroveCampMap(getPlacedDecorIds(s), s.rival.name, r.theme);
}

function handleWorldTransition(portal, animation) {
  const s = db();
  const route = resolvePortalDestination(portal.id, s, mapId => worldMap(s, mapId, getWeeklyTitan()));
  const storyIntro = portal.id === 'story-gate' && !s.storyStarted;
  chime(animation.effect === 'warp' ? [440, 660, 880] : [440, 590]);
  worldTransition = playWorldWipe(animation, {
    swap() {
      store.setActiveMap(route.map, route.pos);
      camp();
      return overworld?.screenPosition();
    },
    done() {
      worldTransition = null;
      if (storyIntro) playStoryBeat('welcome');
      cloudSync.resumeDeferred();
    }
  });
}

function camp() {
  overworld?.destroy();
  overworld = null;
  plazaSession?.destroy();
  plazaSession = null;

  const s = db();
  const r = region();
  const { w, badge } = getNextSessionInfo();
  if (w !== s.week) s.week = w;
  const lead = getLeadLiftling(s);
  const isIsland = s.activeMap === 'island';
  const isPlaza = s.activeMap === 'grove-plaza';
  const weeklyTitan = isPlaza ? getWeeklyTitan() : null;
  const mapObj = worldMap(s, s.activeMap, weeklyTitan);
  const mapLabel = isIsland ? `W${w + 1} · ${badge?.island || r.regionName}` : mapObj.name;
  const zoneDisplay = s.activeMap === WORKOUT_LAB ? 'Workout Lab' : mapLabel;
  let plazaHud = '';
  let plazaEmotes = '';
  if (isPlaza) {
    const localBoss = ensureLocalBossForWeek(s.raidState?.localBoss, weeklyTitan.weekKey);
    const bossPct = Math.round(Math.max(0, Math.min(1, localBoss.currentHp / Math.max(1, localBoss.maxHp))) * 100);
    plazaHud = '<div class="plaza-hud-bar">'
      + '<span id="plaza-status-pill" class="pill">' + esc(plazaStatus()) + '</span>'
      + '<button type="button" class="col-hud-btn" data-act="colosseum">⚔ Colosseum</button>'
      + '<button type="button" class="raid-mini-btn" data-act="raid">'
      + '<span>' + esc(weeklyTitan.name) + '</span>'
      + '<span class="raid-mini-track"><i id="plaza-boss-hp" style="width:' + bossPct + '%"></i></span>'
      + '</button></div>';
    plazaEmotes = '<div class="plaza-emote-bar" aria-label="Quick emotes">'
      + PLAZA_EMOTES.map(em => '<button type="button" class="emote-pill" data-act="emote:' + esc(em.id) + '" aria-label="' + esc(em.label) + '">' + em.symbol + '</button>').join('')
      + '</div>';
  }
  app.innerHTML = renderGameShell(s.trainer, mapLabel, {
    zoneDisplay, plazaHud, plazaEmotes, pwaBadges: renderPwaBadgesHtml(),
    fullscreen: Boolean(document.fullscreenElement)
  }) + (store.hasWriteError() ? '<p class="warn">Local save unavailable. Keep this page open.</p>' : '');

  syncTrainerCrown();
  const canvas = $('#world-canvas');
  const interactionPrompt = $('#world-interaction');
  const interactionLabel = interactionPrompt.querySelector('[data-prompt-label]');
  interactionPrompt.addEventListener('click', () => overworld?.interact());
  if (canvas) {
    if (isPlaza) {
      const startPos = s.overworldPos?.['grove-plaza'] || mapObj.spawn;
      plazaSession = createPlazaSession({
        client: currentUser && !cloudSync.getState().needsLink ? getSupabaseClient() : null,
        selfProfile: buildSelfPlazaProfile(),
        initialPos: startPos,
        onChange: info => {
          plazaMode = info.mode;
          plazaOnlineCount = info.onlineCount;
          syncPlazaHudOnly();
        },
        onCheer: info => {
          chime([660, 880, 1040]);
          notice(`♥ ${info.fromName} sent you a Cheer!`);
        },
        onEmote: (peer, em) => {
          const emMeta = PLAZA_EMOTES.find(x => x.id === em);
          if (emMeta) notice(`${peer.trainerName} ${emMeta.toast}`);
        }
      });
      plazaMode = plazaSession.getMode();
      plazaOnlineCount = plazaSession.getPeers().length + 1;
      syncPlazaHudOnly();
      refreshCloudWorldBoss();
    }

    overworld = createOverworldEngine({
      canvas,
      map: mapObj,
      initialPos: s.overworldPos?.[mapObj.id] || mapObj.spawn,
      petIdx: s.pet ?? 0,
      petStage: stage(),
      leadSpeciesId: lead?.speciesId || null,
      trainerAppearance: s.trainer.appearance,
      rivalAppearance: s.rival.appearance,
      partnerAccessory: lead?.accessory,
      trainerStyle: s.trainer.style,
      trainerAccent: s.trainer.accent,
      rivalArchetype: s.rival.archetype,
      clearedCount: clears(),
      isBlocked: worldInputBlocked,
      getControlMode: controlMode,
      pollGamepad: pollOverworldGamepad,
      getPeers: () => (isPlaza && plazaSession ? plazaSession.getPeers() : []),
      hasTrainerCrown,
      getSelfEmote: () => (isPlaza && plazaSession ? plazaSession.getSelfEmote() : null),
      onPeerClick: peer => showInspectPeer(peer),
      onMove: (x, y, dir, moved) => {
        store.setOverworldPos(mapObj.id, x, y, dir, moved);
        if (moved && isPlaza && plazaSession) plazaSession.broadcastMove(x, y, dir);
      },
      onInteract: handleWorldInteract,
      onInteractionPrompt: text => {
        interactionLabel.textContent = text ?? '';
        interactionPrompt.classList.toggle('proximity', Boolean(text && !text.includes(' · ')));
        interactionPrompt.hidden = !text;
      },
      onTransition: handleWorldTransition,
      onPartnerInteract: ({ speciesId, emote }) => {
        chime(emote === 'heart' ? [660, 880] : emote === 'note' ? [523, 659, 784] : [587, 880]);
        notice(buildPartnerStatusLine(speciesId, emote));
      }
    });
    let dialogueDirection = null;
    const updatePad = mountOverworldPad($('#world-controls'), dir => {
      if (dialogue.hasChoices()) {
        if (dir && dir !== dialogueDirection) dialogue.navigate(dir);
        dialogueDirection = dir;
      } else {
        dialogueDirection = null;
        overworld?.setTouchDirection(dir);
      }
    }, handleWorldControl);
    syncWorldControls = () => updatePad(controlMode());
    syncWorldControls();
  }
  renderDevRoot();
}

function render() {
  if (loadingGuildSave) app.innerHTML = '<main class="guild-welcome"><div class="panel guild-welcome-panel" role="status">Checking your Guild save…</div></main>';
  else if (welcomeActive) app.innerHTML = renderWelcome(guild.getState(), guildOptions());
  else if (devIntroOverride || !db().story.introComplete || db().pet === null) showIntro();
  else {
    intro = null;
    camp();
    if (!pop.open && !dialogue.isOpen()) flushPendingEvolutions();
  }
  renderDevRoot();
}

function guide() {
  const s = db();
  const discovered = new Set(s.discoveredSpecies || []);
  for (const r of (s.roster || [])) discovered.add(r.speciesId);
  const totalDiscovered = Object.keys(SPECIES).filter(id => discovered.has(id)).length;
  const totalSpecies = Object.keys(SPECIES).length;

  const renderFamilyTrio = (title, ids) =>
    '<h3>' + esc(title) + '</h3><div class="trio">'
    + ids.map(spId => {
      const info = maskSpeciesInfo(spId, discovered);
      return '<div class="tile ' + (info.discovered ? '' : 'locked') + '">'
        + speciesPreviewImage(spId, discovered)
        + '<span>' + esc(info.name) + '</span>'
        + '<small class="small-note">' + esc(info.typeLabel) + '</small>'
        + '</div>';
    }).join('')
    + '</div>';

  dialog(
    'Field guide',
    '<p>Discovered <strong>' + totalDiscovered + '/' + totalSpecies + '</strong> Liftlings. '
    + 'Unseen forms stay masked as <strong>???</strong> until you evolve or befriend them!</p>'
    + kin.map(([, type], i) => renderFamilyTrio(type + ' Starter family', [0, 1, 2].map(j => getStarterSpeciesId(i, j)))).join('')
    + '<h3>Wild Liftling Families</h3>'
    + WILD_FAMILY_IDS.map(baseId => {
      const fam = getSpeciesFamilyIds(baseId);
      const baseInfo = maskSpeciesInfo(baseId, discovered);
      const famLabel = baseInfo.discovered ? `${baseInfo.name} Line` : '??? Line';
      return renderFamilyTrio(famLabel, fam);
    }).join('')
    + '<div class="actions wrap">' + button('party', 'Party & Moves', 'btn gold') + button('journey', 'Explore habitats', 'btn') + '</div>'
  );
}

function journey() {
  const r = region();
  const s = db();
  dialog(
    r.regionName + ' trail',
    r.weeks.map((wk, i) => {
      const b = r.badges[i];
      const earned = cleared(i);
      const countUp = r.weeks.slice(0, i + 1).filter((_, j) => cleared(j)).length;
      const habitatIdx = Math.min(2, Math.floor((countUp - 1) / 2));
      return '<div class="line card"><div><h3>' + esc(b?.island || `Week ${i + 1}`) + '</h3>'
        + '<p>Week ' + (i + 1) + ' · ' + esc(b?.name || 'Badge') + ' · ' + periodLabel(s.start, i) + '</p></div>'
        + (earned ? beast((s.pet + 1 + i % 2) % 3, Math.max(0, habitatIdx)) : '<strong>Find ' + esc(r.weeklyGoal.join('+')) + '</strong>')
        + '</div>';
    }).join('')
    + button('regions', 'Switch Regions', 'btn wide')
    + button('guide', 'Collection', 'btn wide')
  );
}

function planView(w = db().week) {
  const s = db();
  const r = region();
  const safeW = Math.max(0, Math.min(r.weeks.length - 1, w));
  const t = r.weeks[safeW];
  dialog(
    'Workout plan',
    '<div class="line wrap"><span class="pill accent">' + esc(r.regionName) + '</span></div>'
    + '<p>' + dayOffset(s.start, 0).getFullYear() + ' · Starts ' + dayOffset(s.start, 0).toLocaleDateString() + '</p>'
    + '<div class="weeks">' + r.weeks.map((_, i) => button('week:' + i, periodLabel(s.start, i), 'chip ' + (safeW === i ? 'selected' : ''))).join('') + '</div>'
    + '<h3>Week ' + (safeW + 1) + ' of ' + r.weeks.length + '</h3><p>' + esc(t.effort) + '</p>'
    + t.sessions.map(sess => {
      const id = safeW + sess.id;
      const done = s.logs[id];
      const open = safeW === s.week && !done;
      return '<section class="card"><h3>' + esc(sess.id) + '. ' + esc(sess.name) + (sess.optional ? ' (optional)' : '') + '</h3>'
        + sess.exercises.map(e => '<div class="line lift"><span>' + esc(e.name) + '</span><b>' + e.sets + ' × ' + e.repRange.join('–') + '</b></div>').join('')
        + (done ? button('record:' + id, 'View visit', 'link')
          : open ? '<div class="actions">' + button('log:' + id, s.drafts[id] ? 'Resume' : 'Full workout', 'btn gold')
            + (isShortAllowed(s, id, r) ? button('log:' + id + ':short', 'Short') : '') + '</div>'
          : '')
        + '</section>';
    }).join('')
    + '<p>Days are flexible. Leave a full rest day between sessions. No catch-up sets.</p>'
    + button('dates', 'Change start date', 'btn wide')
  );
}

function explain() {
  const s = db();
  const discovered = new Set(s.discoveredSpecies || []);
  for (const r of (s.roster || [])) discovered.add(r.speciesId);
  const starterIdx = s.pet ?? 1;
  dialog(
    'How to play',
    '<div class="trio">' + [0, 1, 2].map(j => {
      const spId = getStarterSpeciesId(starterIdx, j);
      const info = maskSpeciesInfo(spId, discovered);
      return '<div class="tile ' + (info.discovered ? '' : 'locked') + '">'
        + speciesPreviewImage(spId, discovered)
        + '<span>' + (info.discovered ? esc(info.name) : '???') + ' · Lv. ' + [1, 5, 11][j] + '</span></div>';
    }).join('') + '</div>'
    + '<h3>Train together</h3><p>Choose a partner. Finish a workout for 100 XP and a level. Pick Short for one set of the first three core lifts. Both versions count equally.</p>'
    + '<h3>Regions & Wild Frontier</h3><p>Each workout program is a playable Region. Switch Regions anytime or run a quick Wild Frontier expedition without losing progress or XP. You can even build your own Region!</p>'
    + '<h3>Rest and play</h3><p>Take a full rest day between gym visits. Play Meadow match for hearts anytime. Time away never takes away levels.</p>'
    + '<p>Your visits and partner are saved in this browser. Download a backup JSON from the Journal before clearing site data.</p>'
    + button('close', 'Got it', 'btn wide gold')
  );
}

function workout(id, short) {
  const s = db();
  const r = region();
  const sess = getSession(s, id, r);
  if (!sess) return;
  if (!isFrontierKey(id)) {
    const parsed = parseSessionKey(id);
    if (!parsed || s.logs[id] || parsed.weekIndex !== s.week) return;
  }
  if (!s.drafts[id]) {
    s.drafts[id] = { sets: {}, short: !!short, notes: '', enjoy: '', names: {}, rest: 0 };
  }
  if (short) s.drafts[id].short = true;
  cur = id;
  store.save();
  logger();
}

function logger() {
  const s = db();
  const r = region();
  const d = s.drafts[cur];
  const sess = getSession(s, cur, r);
  if (!d || !sess) return;
  const isFrontier = isFrontierKey(cur);
  const parsed = parseSessionKey(cur);
  const w = !isFrontier && parsed ? r.weeks[parsed.weekIndex] : null;
  const unit = r.weightUnit || 'lb';
  const lifts = getLifts(s, cur, d.short, r);
  const effort = isFrontier
    ? 'Frontier expedition! Leave 2–4 clean reps in reserve. Grants +100 XP and a Frontier Stamp.'
    : w.effort;
  const warmup = isFrontier
    ? 'Warm up 5–10 minutes with light practice sets. Log 0 for bodyweight movements.'
    : w.warmup;

  let html = '<div class="line"><span class="bit">'
    + (isFrontier ? 'Wild Frontier · ' + esc(sess.stamp) : 'Week ' + w.week + ' / ' + esc(parsed.sessionId))
    + '</span>' + button('home', 'Save & leave', 'link') + '</div>'
    + '<h2>' + esc(sess.name) + '</h2><p>' + esc(effort) + '</p>'
    + '<details><summary>Warm-up & logging</summary><p>' + esc(warmup)
    + ' Log ' + esc(unit) + ' per dumbbell or machine. Use 0 for bodyweight. Skip painful lifts.</p></details>';

  if (isShortAllowed(s, cur, r)) {
    html += '<div class="actions modes">' + ['Full', 'Short'].map((x, k) => button('mode:' + k, x, 'btn ' + (!!k === d.short ? 'gold' : ''))).join('') + '</div>';
  }

  html += lifts.map((e, i) => {
    const name = d.names[i] || e.name;
    const prev = getLastSet(s, cur, name);
    let h = '<section class="card" id="ex' + i + '"><div class="line"><h3>' + esc(name) + '</h3>' + button('swap:' + i, 'Swap', 'link') + '</div>'
      + '<p>' + e.sets + ' × ' + e.repRange.join('–') + ' reps' + (prev ? ' · Last week: ' + esc(prev.lb) + ' ' + esc(unit) + ' × ' + esc(prev.rep) : '') + '</p>';
    for (let j = 0; j < e.sets; j++) {
      const k = i + '.' + j;
      const x = d.sets[k] || {};
      h += '<div class="setrow"><span>Set ' + (1 + j) + '</span>'
        + '<label>' + esc(unit) + '<input data-code="' + k + '" data-f="lb" aria-label="' + esc(name) + ' set ' + (j + 1) + ' ' + esc(unit) + '" inputmode="decimal" type="number" min="0" step="any" value="' + esc(x.lb) + '" ' + (x.done ? 'disabled' : '') + '></label>'
        + '<label>Reps<input data-code="' + k + '" data-f="rep" aria-label="' + esc(name) + ' set ' + (j + 1) + ' reps" inputmode="numeric" type="number" min="1" value="' + esc(x.rep) + '" ' + (x.done ? 'disabled' : '') + '></label>'
        + button('set:' + k, x.done ? 'Edit' : 'Log set', 'btn ' + (x.done ? 'mint' : 'gold'))
        + '</div>';
    }
    return h + '</section>';
  }).join('');

  dialog(
    isFrontier ? 'Frontier Training' : 'Training',
    html + '<p>' + totalSets(d) + ' working sets saved. Switching modes keeps your logged sets.</p>'
    + '<label>Next time<input id="notes" maxlength="200" placeholder="A lift to keep or change" value="' + esc(d.notes) + '"></label>'
    + '<div class="line">Enjoyed it? <select id="feel"><option value="">Optional</option>'
    + ['Yes', 'So-so', 'No'].map(n => '<option ' + (n === d.enjoy ? 'selected' : '') + '>' + n + '</option>').join('')
    + '</select></div>'
    + '<div class="foot"><div id="clock"></div>' + button('finish', 'Finish workout', 'btn gold wide') + '</div>'
  );
  syncPwaUi();
  clock();
}

function logSet(k) {
  const s = db();
  const r = region();
  const d = s.drafts[cur];
  if (!d) return;
  const x = d.sets[k];
  const i = +k.split('.')[0];
  const sess = getSession(s, cur, r);
  const name = d.names[i] || sess.exercises[i].name;
  const scroll = pop.scrollTop;
  if (x?.done) {
    x.done = false;
    d.rest = 0;
  } else {
    const lbVal = x?.lb == null ? '' : String(x.lb).trim();
    const repVal = x?.rep == null ? '' : String(x.rep).trim();
    if (!x || !lbVal || !Number.isFinite(+lbVal) || +lbVal < 0 || !repVal || !Number.isInteger(+repVal) || +repVal < 1) {
      return notice(`Enter ${r.weightUnit || 'lb'} (0 for bodyweight) and whole reps.`);
    }
    x.lb = lbVal;
    x.rep = repVal;
    x.name = name;
    x.done = true;
    d.rest = Date.now() + (i < 3 ? 120000 : 60000);
    chime([590, 790]);
  }
  store.save();
  logger();
  pop.scrollTop = scroll;
}

function clock() {
  const c = $('#clock');
  if (!c || !cur) return;
  const n = computeRestRemaining(db().drafts[cur]?.rest, Date.now());
  if (n < 1) {
    c.innerHTML = '';
    return;
  }
  if (!$('#seconds')) c.innerHTML = '<div class="line"><span id="seconds"></span>' + button('rest', 'Skip timer', 'link') + '</div>';
  $('#seconds').textContent = formatRestClock(n);
}
setInterval(clock, 500);

function completeWorkout(id) {
  const r = region();
  const oldStage = stage();
  const result = store.finishWorkout(id);
  if (!result) return;
  cur = null;
  levelUpPrompts = result.movePrompts || [];
  camp();
  chime([440, 555, 660, 880]);

  const celebration = '<div class="finish-team"><div>' + renderTrainerAvatar(db().trainer)
    + '<canvas width="48" height="40" data-emote="sweat" aria-hidden="true"></canvas></div>'
    + '<div>' + partnerPortrait() + '<canvas width="48" height="40" data-emote="sparkle" aria-hidden="true"></canvas></div></div>';
  const autoMoveHtml = (result.autoEquipped || []).length
    ? `<div class="card ok-card"><h3>New Moves Equipped!</h3>${result.autoEquipped.map(a =>
        `<p><strong>${esc(a.name)}</strong> learned <strong>${esc(MOVES[a.moveId]?.name || a.moveId)}</strong>!</p>`
      ).join('')}</div>`
    : '';
  const movePromptHtml = renderLevelUpMovePrompts(db(), levelUpPrompts);
  const campaign = getCampaign(db());
  const questHtml = campaign.ready
    ? button('campaign', 'Story milestone ready · ' + esc(campaign.chapter.title), 'btn wide')
    : '';
  const strike = result.raidStrike;
  const raidStrikeHtml = strike?.applied
    ? `<div class="card raid-banner"><h3>⚔ Raid Strike Landed! -${strike.damage} HP</h3>
        <p>${esc(strike.titan?.name || 'Weekly Titan')} took your equal <strong>${strike.damage}</strong> Guild Strike${strike.defeated ? ' — Titan defeated & reset for the Guild!' : ''}${currentUser && isOnlineNow() ? ' Syncing with Guild Cloud…' : ' (queued safely for next online sync).'}</p>
        ${button('raid', 'View Raid Shrine', 'btn sm')}</div>`
    : '';
  // Submit queued Raid Strike asynchronously if signed in and online
  flushOfflineRaidStrikes({ quiet: true });

  if (result.kind === 'frontier') {
    const nSets = totalSets(result.record);
    dialog(
      stage() > oldStage ? 'Evolution!' : 'Stamp Earned!',
      '<div class="celebrate">' + celebration
      + '<h2>' + esc(petName()) + ' • Lv. ' + level() + '</h2>'
      + '<p>+100 XP · ' + nSets + ' ' + (nSets === 1 ? 'set' : 'sets') + ' logged</p></div>'
      + '<div class="card ok-card"><h3>' + esc(result.frontier.stamp) + ' stamped!</h3>'
      + '<p>' + esc(result.frontier.title) + ' expedition complete. Your active Region week stayed untouched.</p></div>'
      + raidStrikeHtml + autoMoveHtml + movePromptHtml + questHtml
      + button('home', 'Back to camp', 'btn wide gold')
    );
    return;
  }

  const parsed = parseSessionKey(id);
  const wIdx = parsed?.weekIndex ?? 0;
  const badge = r.badges[wIdx];
  const gained = !!result.badgeAward;
  const badgeRec = result.badgeAward?.record;
  const n = Math.max(0, clears() - 1);
  const nSets = totalSets(result.record);
  const cycleCount = getRegionCycleCount(db(), r.id);

  // Queue story beat to play right after closing the celebration modal
  if (result.isOptional) {
    pendingBeat = { kind: 'optionalC', weekIdx: wIdx, cycle: cycleCount, badgeTier: badgeRec?.tier || 'bronze' };
  } else if (gained || result.weekCleared) {
    pendingBeat = { kind: 'dojoB', weekIdx: wIdx, cycle: cycleCount, badgeTier: badgeRec?.tier || 'bronze' };
  } else if (parsed?.sessionId === 'A') {
    pendingBeat = { kind: 'trailA', weekIdx: wIdx, cycle: cycleCount, badgeTier: badgeRec?.tier || 'bronze' };
  }

  dialog(
    stage() > oldStage ? 'Evolution!' : (gained ? 'Badge Earned!' : 'Level up!'),
    '<div class="celebrate">' + celebration
    + '<h2>' + esc(petName()) + ' • Lv. ' + level() + '</h2>'
    + '<p>+100 XP · ' + nSets + ' ' + (nSets === 1 ? 'set' : 'sets') + ' logged</p></div>'
    + (gained
      ? '<div class="line card ok-card">' + beast((db().pet + 1 + n % 2) % 3, Math.min(2, Math.floor(n / 2)))
        + '<div><h3>' + esc(badge?.name || badge?.island || 'Badge earned!') + '</h3>'
        + '<p>' + (result.badgeAward.upgraded ? 'Upgraded to ' + esc(badgeRec.tier.toUpperCase()) + ' tier!' : esc(badgeRec.tier.toUpperCase()) + ' Badge added to your Trainer Card!') + '</p></div></div>'
      : '')
    + raidStrikeHtml + autoMoveHtml + movePromptHtml + questHtml
    + '<p>Enjoy the rest day. Your partner will be here when you get back.</p>'
    + (pendingBeat ? button('storybeat', 'Watch story scene', 'btn gold wide') : '')
    + button('home', 'Back to camp', pendingBeat ? 'btn wide' : 'btn wide gold')
  );
}

function showJournal() {
  dialog('Training journal', renderJournalModal(db(), region(), restoreState, pwa.getState(), devMode.getState()));
}

function showResetMenu() {
  dialog(
    'Reset & Save Data',
    renderResetSection()
    + `<section class="card pwa-card"><h3>App Info</h3>${renderDevToggleSection(devMode.getState())}</section>`
    + button('close', 'Back', 'btn wide')
  );
}

function showResetPartnerConfirm() {
  const lead = getLeadLiftling(db());
  const curName = lead ? getLiftlingDisplayName(lead) : petName();
  dialog(
    'Choose New Partner?',
    `<section class="card reset-card">
      <p>This resets your active starter slot (currently <strong>${esc(curName)}</strong>) and opens <strong>Starter Selection</strong> right away.</p>
      <p class="small-note">Your customized Trainer, Rival, and Wardrobe unlocks stay intact.</p>
      <label class="checkline">
        <input type="checkbox" id="reset-partner-xp">
        <span>Also reset partner level &amp; workout XP back to Lv. 1</span>
      </label>
      <div class="reset-actions">
        ${button('resetpartner:go', 'Yes, Choose New Partner', 'btn gold wide')}
        ${button('close', 'Cancel', 'btn wide')}
      </div>
    </section>`
  );
}

function showFullResetConfirm() {
  dialog(
    'Full Reset — Start Over?',
    `<section class="card err-card reset-card">
      <p><strong>This clears your Trainer, Rival, Partner, Field Guide, and progress.</strong></p>
      <p class="small-note">Your browser save (<code>liftlings.v1</code>) will be wiped and you will return straight to Guild Enrollment (Step 1: Create your Trainer).</p>
      <div class="reset-actions">
        ${button('resetfull:go', 'Yes, Full Reset', 'btn danger wide')}
        ${button('close', 'Cancel', 'btn wide')}
      </div>
    </section>`
  );
}

function clearTransientUiState() {
  activeEvolution?.destroy?.();
  activeEvolution = null;
  dialogue.close(true);
  cur = null;
  game = null;
  closeBattleScreen({ triggerEvo: false });
  battleState = null;
  battleRewards = null;
  battleSubMenu = 'root';
  restoreState = null;
  builderDraft = null;
  pendingBeat = null;
  levelUpPrompts = [];
  partySelectedUid = null;
  partySwapMoveId = null;
  tcTab = null;
  tcEditing = null;
  tcBadgeId = null;
  tcPolishKey = null;
  swapIdx = null;
  swapQuery = '';
  inspectingPeerId = null;
  devIntroOverride = null;
}

function performResetPartner(resetLevel = false) {
  clearTransientUiState();
  store.resetPartner({ resetLevel });
  modalStack.reset();
  if (pop.open) pop.close();
  intro = { step: 'starter', line: 0, trainer: db().trainer, rival: db().rival, pet: null, nickname: '' };
  render();
  notice('Choose your new partner!');
}

function performFullReset() {
  clearTransientUiState();
  overworld?.destroy?.();
  overworld = null;
  plazaSession?.destroy?.();
  plazaSession = null;
  modalStack.reset();
  if (pop.open) pop.close();
  try {
    localStorage.removeItem(SAVE_KEY);
    localStorage.removeItem('liftlings.cloudSync');
  } catch {}
  try {
    sessionStorage.removeItem(recoveryKey);
  } catch {}
  recoveryUser = null;
  devSelectedSpecies = null;
  store.fullReset();
  welcomeActive = false;
  intro = { step: 'trainer', line: 0, trainer: db().trainer, rival: db().rival, pet: null, nickname: '' };
  render();
  notice('All save data cleared. Start fresh!');
}

function devForceEvolution() {
  if (pop.open) pop.close();
  activeEvolution?.destroy?.();
  activeEvolution = null;
  const entry = buildDevEvolutionEntry(db());
  chime([440, 523, 659, 880]);
  activeEvolution = mountEvolutionCutscene({
    entry,
    onReveal: done => {
      if (entry.applyToSave) {
        store.discoverSpecies(done.toSpeciesId);
      }
      overworld?.setPartner?.({ speciesId: done.toSpeciesId, accessory: getLeadLiftling(db())?.accessory });
      chime([523, 659, 784, 1046]);
    },
    onCancel: cancelled => {
      overworld?.setPartner?.({ speciesId: cancelled.fromSpeciesId, accessory: getLeadLiftling(db())?.accessory });
      chime([392, 330]);
      notice(`Cancelled evolution — kept ${cancelled.nickname}!`);
    },
    onComplete: (done, meta = {}) => {
      activeEvolution = null;
      if (!meta.cancelled && entry.applyToSave) {
        store.completePendingEvolution(done.uid);
        store.devSwitchActivePartner(done.toSpeciesId);
      }
      devSelectedSpecies = getLeadLiftling(db())?.speciesId || devSelectedSpecies;
      if (db().story.introComplete && db().pet !== null) camp();
      renderDevRoot();
    }
  });
}

function handleDevAction(action) {
  const [cmd, arg] = String(action || '').split(':');
  switch (cmd) {
    case 'toggle':
      devMode.toggleOpen();
      break;
    case 'hide':
      devMode.setEnabled(false);
      notice('Dev Mode disabled.');
      break;
    case 'addlv': {
      const n = Math.max(1, Number(arg) || 1);
      const res = store.devAddLevels(n);
      chime([523, 659]);
      notice(`+${res.added} Lv → Lv.${res.level}${res.evolutions.length ? ` (${res.evolutions.length} evo ready!)` : ''}`);
      if (db().story.introComplete && db().pet !== null) camp();
      renderDevRoot();
      if (!pop.open && !dialogue.isOpen()) flushPendingEvolutions();
      break;
    }
    case 'jumpevo': {
      const res = store.devJumpToEvoLevel();
      if (!res.ok) {
        notice(res.reason === 'max-stage' ? 'Active partner is already at max stage.' : res.reason === 'no-partner' ? 'Pick a partner first.' : `Already at Lv.${res.level} or higher.`);
      } else {
        chime([523, 659, 784]);
        notice(`Jumped +${res.added} Lv → Lv.${res.level}!`);
        if (db().story.introComplete && db().pet !== null) camp();
        renderDevRoot();
        if (!pop.open && !dialogue.isOpen()) flushPendingEvolutions();
      }
      break;
    }
    case 'forceevo':
      devMode.setOpen(false);
      devForceEvolution();
      break;
    case 'switchpartner': {
      const sel = $('#dev-species-select')?.value || devSelectedSpecies || 'mossby';
      devSelectedSpecies = sel;
      const updated = store.devSwitchActivePartner(sel);
      if (updated) {
        chime([660, 880]);
        notice(`Switched partner to ${getSpecies(sel).name}!`);
        if (db().story.introComplete && db().pet !== null) {
          camp();
          overworld?.setPartner?.({ speciesId: sel, accessory: updated.accessory });
        }
        if (pop.open && modalStack.current === 'Field guide') guide();
        renderDevRoot();
      }
      break;
    }
    case 'emote':
      if (overworld?.triggerPartnerEmote?.()) {
        chime([660, 880]);
      } else {
        notice('Open Grove Camp to trigger Following Partner emote!');
      }
      break;
    case 'discoverall': {
      const total = store.devDiscoverAll();
      chime([523, 659, 784]);
      notice(`Discovered all ${total} Liftlings!`);
      if (pop.open && modalStack.current === 'Field guide') guide();
      renderDevRoot();
      break;
    }
    case 'resetdiscovery': {
      const kept = store.devResetDiscovery();
      chime([392, 330]);
      notice(`Discovery reset (${kept.length} visible, rest are "???").`);
      if (pop.open && modalStack.current === 'Field guide') guide();
      renderDevRoot();
      break;
    }
    case 'unlockwardrobe':
      store.devUnlockAllWardrobe();
      chime([523, 659, 784, 1046]);
      notice('All Wardrobe items unlocked!');
      if (pop.open && modalStack.current === 'Wardrobe & Gear') {
        dialog('Wardrobe & Gear', renderWardrobe(db(), 'hat'));
      }
      renderDevRoot();
      break;
    case 'jump': {
      modalStack.reset();
      if (pop.open) pop.close();
      dialogue.close(true);
      if (arg === 'trainer' || arg === 'rival' || arg === 'starter') {
        welcomeActive = false;
        devIntroOverride = arg;
        intro = { step: arg, line: 0, trainer: db().trainer, rival: db().rival, pet: db().pet, nickname: '' };
        showIntro();
      } else if (arg === SPAWN_HUB || arg === 'grove-camp' || arg === 'grove-plaza') {
        devIntroOverride = null;
        if (db().pet === null) store.adoptStarter(0);
        store.setActiveMap(arg, arg === SPAWN_HUB ? HUB_SPAWN : arg === 'grove-plaza' ? { x: 7, y: 8, dir: 'up' } : { x: 7, y: 7, dir: 'up' });
        welcomeActive = false;
        render();
        notice(`Jumped to ${arg === 'grove-plaza' ? 'Grove Plaza' : arg === SPAWN_HUB ? 'Spawn Hub' : 'Grove Camp'}!`);
      }
      break;
    }
    case 'dlg': {
      const lines = getDevDialogueLines(arg, db());
      if (lines.length) {
        if (pop.open) pop.close();
        devMode.setOpen(false);
        dialogue.play(lines);
      }
      break;
    }
    case 'btl': {
      devMode.setOpen(false);
      if (arg === 'trial') {
        if (db().pet === null) store.adoptStarter(0);
        startBattle('arena', db().week);
      } else if (arg === 'pad') {
        if (battleScreen) {
          const on = battleScreen.toggleMobilePad();
          notice(`Virtual battle pad ${on ? 'ON' : 'OFF'}.`);
        } else {
          notice('Launch a battle first to toggle the mobile pad.');
        }
      } else if (arg === 'win') {
        if (battleScreen?.instantWin?.()) {
          notice('Triggered QA Instant Win!');
        } else {
          notice('No active battle to finish.');
        }
      }
      break;
    }
    case 'col': {
      devMode.setOpen(false);
      if (db().pet === null) store.adoptStarter(0);
      if (arg === 'lobby') {
        openColosseumLobby('versus');
      } else if (arg === 'gauntlet') {
        startGauntletRun({ startRound: 1 });
      } else if (arg === 'boss') {
        startGauntletRun({ startRound: GAUNTLET_TOTAL_ROUNDS });
      }
      break;
    }
    case 'fitathlon': {
      if (arg === 'warp') {
        if (pop.open) pop.close();
        dialogue.close(true);
        if (db().pet === null) store.adoptStarter(0);
        store.setActiveMap(MULTIPLAYER_LOBBY, INTERIOR_SPAWN);
        devIntroOverride = null;
        welcomeActive = false;
        devMode.setOpen(false);
        render();
      } else if (arg === 'add-player' || arg === 'ready-player') {
        const changed = devMode.getState().enabled && store.devFitathlonPlayer(arg === 'ready-player');
        notice(changed ? 'Dev Test Player updated.' : 'Create a local waiting room with an open seat first.');
        fitathlonUi.update();
        renderDevRoot();
      } else if (store.devFitathlonCrown(arg === 'clear')) {
        notice(arg === 'clear' ? 'Daily Crown cleared.' : 'Crown of the Day and 500 FP awarded.');
        renderDevRoot();
      } else notice('Could not save the Fitathlon QA result.');
      break;
    }
    case 'trn': {
      if (arg === 'push' || arg === 'legs') {
        const preset = buildQaPresetWorkout(arg === 'legs' ? 'heavy-legs' : 'quick-push');
        const res = store.addWorkoutLog(preset);
        if (res) {
          colosseumChallengers = createFallbackVersusChallengers(db(), level());
          const pwr = computePlayerTrainingPower(db(), { leagueMode: colosseumLeagueMode });
          chime([523, 659, 784]);
          notice(`QA Logged ${arg === 'legs' ? 'Heavy Legs (28,000 lbs)' : 'Quick Push (12,000 lbs)'} · PWR ${pwr.powerRating}!`);
          if (db().story.introComplete && db().pet !== null) camp();
          if (colosseumOverlay && colosseumView === 'lobby') renderColosseumOverlay('lobby');
          renderDevRoot();
        }
      } else if (arg === 'clear') {
        const res = store.clearRecentWorkoutLogs({ days: 7 });
        colosseumChallengers = createFallbackVersusChallengers(db(), level());
        chime([392, 330]);
        notice(`Cleared ${res.removed} recent workout log${res.removed === 1 ? '' : 's'} (7d = 0w).`);
        if (db().story.introComplete && db().pet !== null) camp();
        if (colosseumOverlay && colosseumView === 'lobby') renderColosseumOverlay('lobby');
        renderDevRoot();
      }
      break;
    }
    case 'fullreset':
      devMode.setOpen(false);
      showFullResetConfirm();
      break;
  }
}

function showRecord(id) {
  const s = db();
  const r = region();
  const v = s.logs[id];
  if (!v) return;
  const parsed = parseSessionKey(id);
  dialog(
    'Workout ' + (parsed?.sessionId || id),
    '<p>Week ' + ((parsed?.weekIndex ?? 0) + 1) + ' · ' + new Date(v.time).toLocaleDateString() + ' · ' + (v.short ? 'Short' : 'Full') + '</p>'
    + Object.entries(v.sets).map(([code, x]) =>
      '<div class="line card"><div>' + esc(x.name) + '<p>Set ' + (+code.split('.')[1] + 1) + '</p></div><b>'
      + esc(x.lb) + ' ' + esc(r.weightUnit) + ' × ' + esc(x.rep) + '</b>' + button('edit:' + id + ':' + code, 'Edit', 'link') + '</div>'
    ).join('')
    + '<p>Enjoyed it? ' + esc(v.enjoy || 'Not rated') + '</p><p>Next time: ' + esc(v.notes || '—') + '</p>'
    + button('journal', 'Journal', 'btn wide')
  );
}

function showFrontierRecord(idx) {
  const fl = db().frontierLogs?.[idx];
  if (!fl) return;
  dialog(
    fl.title + ' Expedition',
    '<p>' + esc(fl.stamp) + ' · ' + new Date(fl.time).toLocaleDateString() + ' · ' + (fl.short ? 'Short' : 'Full') + '</p>'
    + Object.entries(fl.sets).map(([code, x]) =>
      '<div class="line card"><div>' + esc(x.name) + '<p>Set ' + (+code.split('.')[1] + 1) + '</p></div><b>'
      + esc(x.lb) + ' lb × ' + esc(x.rep) + '</b></div>'
    ).join('')
    + '<p>Enjoyed it? ' + esc(fl.enjoy || 'Not rated') + '</p><p>Next time: ' + esc(fl.notes || '—') + '</p>'
    + button('journal', 'Journal', 'btn wide')
  );
}

function play() {
  const a = [0, 1, 2, 3, 0, 1, 2, 3];
  for (let i = 7; i; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  game = { a, face: [], pairs: [], moves: 0, won: false };
  board();
}

function board() {
  const g = game;
  dialog(
    'Meadow match',
    '<p>Find four pairs to earn a heart. Play even on rest days. Hearts are for fun and don’t change XP.</p>'
    + '<div class="line bit"><span>' + g.moves + ' guesses</span><span style="color:#a22f48">♥ ' + db().hearts + '</span></div>'
    + '<div class="board">' + g.a.map((x, i) => {
      const revealed = g.pairs.includes(x) || g.face.includes(i);
      return '<button type="button" aria-label="' + (revealed ? (x === 3 ? 'Heart' : kin[x][0][0]) : 'Tile ' + (i + 1)) + '" class="tilecard px ' + (revealed ? 'turned' : '') + '" data-act="flip:' + i + '" ' + (revealed ? 'disabled' : '') + '>'
        + (revealed ? (x === 3 ? icon('heart', 39, '#eb5461') : beast(x)) : '?') + '</button>';
    }).join('') + '</div>'
    + (g.won ? '<h3>All matched! +1 heart</h3>' + button('play', 'Play again', 'btn wide gold') : '')
    + button('home', 'Back to camp', 'btn wide')
  );
}

function flip(n) {
  const g = game;
  if (!g || g.pairs.includes(g.a[n]) || g.face.includes(n) || g.face.length === 2) return;
  g.face.push(n);
  if (g.face.length === 2) {
    g.moves++;
    if (g.a[n] === g.a[g.face[0]]) {
      g.pairs.push(g.a[n]);
      g.face = [];
      chime([780, 990]);
      if (g.pairs.length === 4 && !g.won) {
        g.won = true;
        db().hearts++;
        store.save();
      }
    } else {
      setTimeout(() => {
        if (game === g && pop.open && $('.board')) {
          g.face = [];
          board();
        }
      }, 800);
    }
  }
  board();
}

function downloadJSON(filename, data) {
  const link = document.createElement('a');
  link.download = filename;
  link.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 3000);
}

function showRegions() {
  dialog('Regions', renderRegionsModal(db()));
}


function showExercisePicker() {
  dialog('Exercise Library', renderExercisePicker(builderDraft, db().customExercises));
  pop.classList.add('exercise-sheet');

}
function showNewExercise() {
  dialog('Create New Exercise', renderNewExercise(builderDraft));

}

function showFrontier() {
  dialog('Wild Frontier', renderFrontierModal(db(), frontierMode));
}

function showBuilder(source = null) {
  if (source !== undefined && source !== null) builderDraft = createBuilderDraft(source);
  else if (!builderDraft) builderDraft = createBuilderDraft(null);
  dialog(builderDraft.isEditingExisting ? 'Edit Region' : 'Build Region', renderBuilderHTML(builderDraft, getAllRegions(db().customRegions)));
}

function refreshBuilderAtScroll() {
  const scrollTop = pop.scrollTop;
  dialog(builderDraft.isEditingExisting ? 'Edit Region' : 'Build Region', renderBuilderHTML(builderDraft));
  pop.scrollTop = scrollTop;
}

function updateSwapResultsOnly() {
  const box = $('#swap-results');
  if (!box || swapIdx == null || !cur) return;
  const s = db();
  const sess = getSession(s, cur, region());
  const ex = sess?.exercises[swapIdx];
  const currentName = s.drafts[cur]?.names?.[swapIdx] || ex?.name || '';
  const source = findExerciseById(ex?.id) || findExerciseByName(currentName) || ex;
  const matches = getSmartSwaps(source, { query: swapQuery, limit: 16 });
  box.innerHTML = matches.length ? matches.map(m => `
    <button type="button" class="swap-item ${m.isTagMatch ? 'suggested' : ''}" data-act="pickswap:${esc(m.id)}">
      <div class="line">
        <b>${esc(m.name)}</b>
        ${m.isTagMatch ? '<span class="pill match">Smart match</span>' : `<span class="pill">${esc(m.equipment)}</span>`}
      </div>
      <div class="meta-row">
        <span class="pill">${esc(m.primaryMuscle)}</span>
        <span class="pill">${esc(m.pattern)}</span>
        <span class="pill">${esc(m.equipment)}</span>
      </div>
    </button>
  `).join('') : '<p class="small-note">No library matches. Enter a custom name below.</p>';
}

function updateBuilderResultsOnly() {
  const box = $('#b-results');
  if (!box || !builderDraft) return;
  box.innerHTML = renderBuilderResults(builderDraft);
}

function handleRestoreText(rawText) {
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    restoreState = { pending: null, errors: ['File is not valid JSON.'], duplicate: false, summary: null, confirmed: false };
    showJournal();
    return;
  }
  const res = validateSaveBackup(parsed, db());
  if (!res.ok) {
    restoreState = { pending: null, errors: res.errors, duplicate: res.duplicate, summary: res.summary, confirmed: false };
  } else {
    restoreState = { pending: res.save, errors: [], duplicate: false, summary: res.summary, confirmed: false };
  }
  showJournal();
}

function startWorkoutWithRestCheck(id, modeArg) {
  const s = db();
  if (!isFrontierKey(id) && s.logs[id]) return;
  const nextDate = getNextRecoveryDate(s);
  if (nextDate && Date.now() < +nextDate && !s.drafts[id]) {
    const startAct = isFrontierKey(id)
      ? 'fbacklog:' + id.slice('frontier:'.length) + ':' + (modeArg || 'full')
      : 'backlog:' + id + ':' + (modeArg || 'full');
    dialog(
      'Recovery day',
      '<p>Leave a full rest day between sessions. Your next suggested visit is ' + nextDate.toLocaleDateString() + '. Your level is safe.</p>'
      + button('play', 'Play Meadow match', 'btn wide gold')
      + button(startAct, 'Log a visit I already did', 'link')
    );
    return;
  }
  workout(id, modeArg === 'short');
}

function perform(a) {
  if (worldTransition || overworld?.isEntering()) return;
  const parts = a.split(':');
  const cmd = parts[0];
  const id = parts[1];
  const arg = parts[2];
  const i = +id;
  const s = db();
  const r = region();
  const d = cur ? s.drafts[cur] : null;

  switch (cmd) {
    case 'sound':
      s.sound = !s.sound;
      store.save();
      if (modalStack.current === 'Settings') showSettings();
      chime([660, 880]);
      break;
    case 'settings': showSettings(); break;
    case 'pause':
      if (pop.open && modalStack.current === 'Pause Menu') pop.close();
      else dialog('Pause Menu', renderPauseMenu(s.activeMap, renderQuest(s)));
      break;
    case 'fullscreen': toggleGameFullscreen(); break;
    case 'certificates':
      showTrainerCard({ preserveTab: false });
      $('#trainer-certificates')?.scrollIntoView({ block: 'center' });
      break;
    case 'help': explain(); break;
    case 'intronext':
      if (++intro.line >= INTRO_LINES.length) intro.step = 'trainer';
      showIntro({ focusAdvance: true });
      break;
    case 'introskip':
      intro.step = 'trainer';
      showIntro();
      break;
    case 'introback': {
      Object.assign(intro, readCreatorFields(app.querySelector('[data-creator-form]')));
      intro.step = { starter: 'rival', rival: 'trainer', trainer: 'welcome' }[intro.step];
      if (intro.step === 'welcome') intro.line = INTRO_LINES.length - 1;
      showIntro();
      break;
    }
    case 'rivalname': {
      const input = $('#creator-rival-name');
      if (input && RIVAL_NAMES.includes(id)) input.value = id;
      break;
    }
    case 'campaign': showCampaign(); break;
    case 'encounter': showEncounter(id); break;
    case 'claimchapter':
      if (store.claimChapter(id)) {
        chime([520, 660, 880]);
        camp();
        showEncounter(id, true);
      } else notice('Couldn’t claim this chapter. Check your save and try again.');
      break;
    case 'cardedit':
      tcEditing = id;
      showTrainerCard();
      pop.querySelector('[data-card-rename] input')?.focus();
      pop.querySelector('[data-card-rename] input')?.select();
      break;
    case 'cardcancel': tcEditing = null; showTrainerCard(); break;
    case 'wardrobe':
      dialog('Wardrobe & Gear', renderWardrobe(s, id));
      break;
    case 'equipgear':
    case 'buygear': {
      const ok = cmd === 'buygear' ? store.buyGear(arg) : store.equipGear(id, arg);
      if (!ok) { notice('Could not save gear. Check your unlocks and storage.'); break; }
      const offset = pop.scrollTop;
      camp();
      if (id === 'partner') overworld?.setPartner?.({ speciesId: getLeadLiftling(db())?.speciesId, accessory: arg });
      dialog('Wardrobe & Gear', renderWardrobe(db(), id));
      pop.scrollTop = offset;
      if (cmd === 'buygear') notice('Added to your wardrobe. Select Equip to wear it.');
      break;
    }
    case 'customize': tcEditing = null; dialog('Appearance & Rival', renderCustomization(s)); break;
    case 'modalback': {
      const previous = modalStack.back();
      if (previous) {
        pop.replaceChildren(...previous.nodes);
        pop.className = previous.className;
        if (previous.key === 'Story Campaign' && previous.story !== s.story) showCampaign();
        if (previous.key === 'Trainer Card') showTrainerCard();
        if (previous.key === 'Party & Roster') showParty();
        pop.scrollTop = previous.scroll;
        const heading = $('#dt');
        heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
      }
      break;
    }
    case 'close': if (accountIsOpen() && guild.getState().busy) break; modalStack.reset(); pop.close(); closeBattleScreen(); flushPendingBeat(); break;
    case 'home': pop.close(); cur = null; game = null; closeBattleScreen(); restoreState = null; render(); flushPendingBeat(); break;
    case 'pwaupdate': {
      const res = pwa.applyUpdate();
      if (!res.ok && res.reason === 'busy') {
        notice('Finish your workout or battle before updating.');
      }
      break;
    }
    case 'pwainstall': {
      pwa.promptInstall().then(choice => {
        if (choice?.outcome === 'accepted') notice('Liftlings installed!');
        syncPwaUi();
      });
      break;
    }
    case 'storybeat': pop.close(); render(); flushPendingBeat(); break;
    case 'qtrain': triggerQuickTrain(); break;
    case 'playhub': showPlayHub(); break;
    case 'shop': showShop(shopTab); break;
    case 'shoptab': showShop(id || 'decor'); break;
    case 'shopbuy': {
      const res = store.buyShopItem(id, arg);
      if (!res.ok) {
        notice(res.reason === 'no-hearts' ? 'Not enough Hearts yet! Play Meadow Match or Battle Arena.' : 'Already owned!');
      } else {
        chime([660, 880]);
        notice(`Bought ${res.name}!`);
        camp();
      }
      showShop(shopTab);
      break;
    }
    case 'decortoggle': {
      const res = store.toggleDecorPlaced(id);
      if (res.ok) {
        chime([580, 740]);
        notice(res.placed ? 'Placed in Grove Camp!' : 'Hidden from Grove Camp.');
        camp();
      }
      showShop('decor');
      break;
    }
    case 'party': showParty(null); break;
    case 'psummary': showParty(id); break;
    case 'plead': {
      const nextLead = getLeadLiftling(db());
      if (store.setLeadPartner(id)) {
        chime([660, 880]);
        notice('Lead Partner updated!');
        overworld?.setPartner?.({ speciesId: getLeadLiftling(db())?.speciesId, accessory: getLeadLiftling(db())?.accessory });
        camp();
      }
      void nextLead;
      showParty(partySelectedUid);
      break;
    }
    case 'pevolock': {
      const inst = (db().roster || []).find(r => r.uid === id);
      if (inst) {
        const nextLocked = !inst.preventEvolution;
        store.setPreventEvolution(id, nextLocked);
        chime(nextLocked ? [440, 392] : [523, 659]);
        notice(nextLocked ? `${getLiftlingDisplayName(inst)} will hold off evolving.` : `Evolution unlocked for ${getLiftlingDisplayName(inst)}!`);
        if (modalStack.current === 'Wardrobe & Gear') {
          dialog('Wardrobe & Gear', renderWardrobe(db(), 'partner'));
        } else {
          showParty(partySelectedUid);
        }
      }
      break;
    }
    case 'pevonow': {
      const entry = store.triggerEvolutionNow(id);
      if (entry) {
        pop.close();
        flushPendingEvolutions();
      }
      break;
    }
    case 'ppartyadd': {
      const res = store.addToParty(id);
      if (!res.ok) notice(res.reason === 'party-full' ? 'Party is full (4/4). Bench one first!' : 'Could not add.');
      else { chime([620, 780]); notice('Added to active Party!'); camp(); }
      showParty(partySelectedUid);
      break;
    }
    case 'ppartyrem': {
      const res = store.removeFromParty(id);
      if (!res.ok) notice('Keep at least 1 Liftling in your Party!');
      else { notice('Moved to Roster.'); camp(); }
      showParty(partySelectedUid);
      break;
    }
    case 'prename': {
      const next = $('#liftling-nick-input')?.value || '';
      const saved = store.renameLiftling(id, next);
      if (saved) { notice(`Renamed to ${saved}!`); camp(); }
      showParty(id);
      break;
    }
    case 'mequip': {
      const res = store.equipMove(id, arg);
      if (!res.ok) notice('Could not equip move.');
      else { chime([640, 800]); notice(`Equipped ${MOVES[arg]?.name || arg}!`); }
      showParty(id);
      break;
    }
    case 'mremove': {
      const res = store.removeMove(id, arg);
      if (!res.ok) notice('Keep at least 1 active move!');
      else notice(`Moved ${MOVES[arg]?.name || arg} to Move Bench.`);
      showParty(id);
      break;
    }
    case 'mswapstart':
      partySwapMoveId = arg;
      dialog('Liftling Summary', renderPartyModal(db(), { selectedUid: id, swapBenchMoveId: partySwapMoveId }));
      break;
    case 'mswapcancel':
      partySwapMoveId = null;
      dialog('Liftling Summary', renderPartyModal(db(), { selectedUid: id, swapBenchMoveId: null }));
      break;
    case 'mswapdo': {
      const res = store.swapMove(id, Number(arg), parts[3]);
      if (res.ok) { chime([640, 840]); notice(`Swapped in ${MOVES[parts[3]]?.name || parts[3]}!`); }
      partySwapMoveId = null;
      dialog('Liftling Summary', renderPartyModal(db(), { selectedUid: id, swapBenchMoveId: null }));
      break;
    }
    case 'mreorder': {
      const res = store.reorderMove(id, Number(arg), Number(parts[3]));
      if (res.ok) chime([540]);
      showParty(id);
      break;
    }
    case 'mteach': {
      const res = store.teachManual(id, arg);
      if (res.ok) {
        chime([660, 880, 1040]);
        notice(`Taught ${MOVES[res.moveId]?.name || res.moveId}!${res.equipped ? ' (Equipped)' : ' (Added to Bench)'}`);
      } else {
        notice(res.reason === 'incompatible' ? 'Not compatible with this type.' : 'Already known.');
      }
      showParty(id);
      break;
    }
    case 'lvswap': {
      const uid = id;
      const slotIdx = Number(arg);
      const newMoveId = parts[3];
      const res = store.swapMove(uid, slotIdx, newMoveId);
      if (res.ok) {
        chime([660, 880]);
        notice(`Equipped ${MOVES[newMoveId]?.name || newMoveId}! Previous move saved to Bench.`);
        levelUpPrompts = levelUpPrompts.filter(p => !(p.uid === uid && p.moveId === newMoveId));
        dialog('Move Updated!', renderLevelUpMovePrompts(db(), levelUpPrompts)
          + `<div class="card ok-card"><p><strong>${esc(MOVES[newMoveId]?.name || newMoveId)}</strong> is now active!</p></div>`
          + button('home', 'Back to camp', 'btn gold wide'));
      }
      break;
    }
    case 'arena': startBattle('arena', db().week); break;
    case 'wlog': openWorkoutLogger({ returnToColosseum: false }); break;
    case 'colosseum': openColosseumLobby('versus'); break;
    case 'btlmenu': battleSubMenu = id || 'root'; renderBattleDialog(); break;
    case 'btlmove': {
      if (!battleState) break;
      const res = resolveTurn(battleState, { type: 'move', moveId: id });
      if (!res.ok) { notice(res.logs?.[0] || 'Choose another action.'); break; }
      battleSubMenu = 'root';
      chime(battleState.status === 'won' ? [523, 659, 784, 1046] : [580]);
      if (battleState.status === 'won') {
        battleRewards = store.recordBattleResult(battleState.mode, 'won');
        camp();
      }
      renderBattleDialog();
      break;
    }
    case 'btlswitch': {
      if (!battleState) break;
      const res = resolveTurn(battleState, { type: 'switch', index: i });
      if (!res.ok) { notice(res.logs?.[0] || 'Cannot switch.'); break; }
      battleSubMenu = 'root';
      chime([520, 640]);
      renderBattleDialog();
      break;
    }
    case 'btlitem': {
      if (!battleState) break;
      if ((db().inventory?.[id] || 0) <= 0) { notice('Out of that item!'); break; }
      const res = resolveTurn(battleState, { type: 'item', itemId: id });
      if (!res.ok) { notice(res.logs?.[0] || 'Cannot use item.'); break; }
      store.consumeInventoryItem(id, 1);
      battleSubMenu = 'root';
      if (battleState.status === 'befriended' && battleState.befriendedSpecies) {
        const added = store.addLiftlingToRoster(battleState.befriendedSpecies);
        chime([523, 659, 784, 1046]);
        if (added) notice(`${getSpecies(battleState.befriendedSpecies).name} joined your ${added.addedToParty ? 'Party' : 'Roster'}!`);
        camp();
      } else {
        chime([620, 740]);
      }
      renderBattleDialog();
      break;
    }
    case 'btlretreat': {
      if (!battleState) break;
      resolveTurn(battleState, { type: 'retreat' });
      chime([400]);
      renderBattleDialog();
      break;
    }
    case 'sail': {
      const dest = id === SPAWN_HUB || id === 'island' || id === 'grove-plaza' ? id : 'grove-camp';
      const pos = dest === SPAWN_HUB ? HUB_SPAWN : dest === 'grove-plaza' ? { x: 7, y: 8, dir: 'up' } : { x: 7, y: 7, dir: 'up' };
      store.setActiveMap(dest, pos);
      pop.close();
      camp();
      notice(dest === SPAWN_HUB ? 'Returned to Spawn Hub!' : dest === 'grove-plaza'
        ? 'Welcome to Grove Plaza!'
        : dest === 'island'
          ? `Sailed to ${region().badges?.[db().week]?.island || region().regionName}!`
          : 'Returned to Grove Camp!');
      break;
    }
    case 'raid': showRaidShrine(); break;
    case 'raidspar': {
      const titan = getWeeklyTitan();
      const playerTeam = buildPartyBattleTeam(db(), level());
      if (!playerTeam.length) { notice('Adopt a starter Liftling first!'); break; }
      battleState = createBattle({ ...buildTitanPracticeTeam(titan, level()), playerTeam });
      battleSubMenu = 'root';
      battleRewards = null;
      chime([440, 587, 740]);
      renderBattleDialog();
      break;
    }
    case 'settitle': {
      if (store.setPlazaTitle(id)) {
        chime([660, 880]);
        notice(`Equipped title: ${getPlazaTitleMeta(id).label}`);
      }
      showRaidShrine();
      break;
    }
    case 'emote': {
      const emMeta = PLAZA_EMOTES.find(x => x.id === id) || PLAZA_EMOTES[0];
      if (plazaMode === 'live') {
        store.awardSticker('plaza-friend');
        store.unlockTitle('plaza-friend');
      }
      plazaSession?.sendEmote(emMeta.id);
      if (pop.open && $('#dt')?.textContent === 'Plaza Emotes') pop.close();
      chime([580, 720]);
      notice(`${emMeta.symbol} ${emMeta.label}`);
      break;
    }
    case 'cheerpeer': {
      const peer = plazaSession?.getPeer(id) || { id, trainerName: 'Trainer' };
      if (plazaSession) {
        const res = plazaSession.sendCheer(id);
        if (!res.ok) {
          notice(res.remainingMs ? `Wait ${Math.ceil(res.remainingMs / 1000)}s before cheering again.` : 'This Trainer has left the Plaza.');
          showInspectPeer(peer);
          break;
        }
      }
      store.awardSticker('plaza-friend');
      store.unlockTitle('plaza-friend');
      chime([660, 880, 1046]);
      notice(`♥ Sent a warm Cheer to ${peer.trainerName}!`);
      showInspectPeer(plazaSession?.getPeer(id) || peer);
      break;
    }
    case 'account': showAccount({ reset: true }); break;
    case 'guildopen': {
      if (guild.getState().busy) break;
      const email = app.querySelector('[data-guild-form] [name=email]') || pop.querySelector('[data-guild-form] [name=email]');
      guild.open(id, { email: email?.value.trim() || guild.getState().email });
      renderGuildView();
      break;
    }
    case 'guildback':
      guild.back();
      if (!guild.getState().busy) renderGuildView();
      break;
    case 'guildguest':
      rememberGuest();
      welcomeActive = false;
      guild.open('account', { email: '' });
      render();
      break;
    case 'guildvisibility': {
      const toggle = document.querySelector('[data-act="guildvisibility:' + id + '"]');
      const input = toggle?.parentElement?.querySelector('input');
      togglePasswordVisibility(input, toggle);
      break;
    }
    case 'guildresend': submitGuildForm({}, { resend: true }); break;
    case 'syncnow': cloudSync.run(); break;
    case 'card': tcPolishKey = null; showTrainerCard({ preserveTab: false }); break;
    case 'tctab': tcTab = id; tcBadgeId = null; tcPolishKey = null; showTrainerCard(); break;
    case 'tcbadge': {
      const rid = id;
      const bid = arg;
      tcTab = rid;
      tcBadgeId = bid;
      const earnedRec = s.badges?.[rid]?.[bid];
      if (earnedRec) {
        tcPolishKey = `${rid}:${bid}`;
        chime([660, 880, 1100]);
      } else {
        tcPolishKey = null;
      }
      showTrainerCard();
      if (earnedRec) {
        setTimeout(() => { tcPolishKey = null; }, 750);
      }
      break;
    }
    case 'pat': $('.buddy')?.animate?.([{ scale: 1 }, { scale: 1.09 }, { scale: 1 }], { duration: 360 }); notice(petName() + ' ♥'); chime([650, 820]); break;
    case 'guide': guide(); break;
    case 'journey': journey(); break;
    case 'regions': showRegions(); break;
    case 'switchregion': {
      const res = store.switchRegion(id);
      if (res.ok) {
        cur = null;
        notice('Switched to ' + res.region.regionName);
        pop.close();
        render();
      }
      break;
    }
    case 'frontier': showFrontier(); break;
    case 'fmode': frontierMode = id === 'short' ? 'short' : 'full'; showFrontier(); break;
    case 'fstart': startWorkoutWithRestCheck(frontierKey(id), arg || frontierMode); break;
    case 'fbacklog': workout(frontierKey(id), arg === 'short'); break;
    case 'frecord': showFrontierRecord(i); break;
    case 'journal': restoreState = null; showJournal(); break;
    case 'resetmenu': showResetMenu(); break;
    case 'resetpartner':
      if (id === 'go') performResetPartner(!!$('#reset-partner-xp')?.checked);
      else showResetPartnerConfirm();
      break;
    case 'resetfull':
      if (id === 'go') performFullReset();
      else showFullResetConfirm();
      break;
    case 'devver': {
      const res = devMode.tapVersion();
      if (res.unlocked && res.tapsLeft === 0) {
        notice('Dev Mode toggle unlocked!');
        if (modalStack.current === 'Training journal') showJournal();
        else if (modalStack.current === 'Reset & Save Data') showResetMenu();
      } else if (res.tapsLeft > 0 && res.tapsLeft <= 3) {
        notice(`${res.tapsLeft} more ${res.tapsLeft === 1 ? 'tap' : 'taps'} to unlock Dev Mode`);
      }
      break;
    }
    case 'devtoggle': {
      const next = devMode.toggleEnabled();
      if (modalStack.current === 'Training journal') showJournal();
      else if (modalStack.current === 'Reset & Save Data') showResetMenu();
      else if (modalStack.current === 'Settings') showSettings();
      notice(next.enabled ? 'Dev Mode enabled!' : 'Dev Mode hidden.');
      break;
    }
    case 'record': showRecord(id); break;
    case 'edit': {
      const x = s.logs[id]?.sets?.[arg];
      if (!x) break;
      dialog(
        'Edit set',
        '<h3>' + esc(x.name) + '</h3>'
        + '<label>Weight in ' + esc(r.weightUnit) + '<input id="load" type="number" min="0" step="any" value="' + esc(x.lb) + '"></label>'
        + '<label>Reps<input id="reps" type="number" min="1" value="' + esc(x.rep) + '"></label>'
        + button('update:' + id + ':' + arg, 'Save changes', 'btn wide gold')
      );
      break;
    }
    case 'update': {
      const lb = $('#load').value.trim();
      const rep = $('#reps').value.trim();
      if (!lb || !Number.isFinite(+lb) || +lb < 0 || !rep || !Number.isInteger(+rep) || +rep <= 0) {
        return notice(`Check ${r.weightUnit === 'kg' ? 'kilograms' : 'pounds'} and reps.`);
      }
      Object.assign(s.logs[id].sets[arg], { lb, rep });
      store.save();
      showRecord(id);
      break;
    }
    case 'play': play(); break;
    case 'flip': flip(i); break;
    case 'plan': planView(); break;
    case 'week': planView(i); break;
    case 'dates':
      dialog(
        'Schedule',
        '<p>Choose the first day of this Region. This moves weekly labels, not your workout history.</p>'
        + '<input type="date" id="start" min="2000-01-01" max="2099-12-31" value="' + esc(s.start) + '">'
        + button('calendar', 'Set start date', 'btn wide gold')
      );
      break;
    case 'calendar': {
      const val = $('#start').value;
      if (!val || !isValidISODate(val)) return notice('Choose a valid start date.');
      s.start = val;
      store.save();
      planView();
      break;
    }
    case 'next': {
      const lastW = r.weeks.length - 1;
      if (cleared(s.week) && s.week < lastW) {
        const pendingOpt = r.weeks[s.week].sessions.some(x => x.optional && !s.logs[s.week + x.id]);
        if (pendingOpt) {
          dialog(
            'Move on?',
            '<p>Bonus sessions are optional. Moving on closes them for this week. No friend or evolution requires them.</p>'
            + button('advance', 'Start next week', 'btn gold wide')
            + button('home', 'Stay here', 'btn wide')
          );
        } else {
          perform('advance');
        }
      }
      break;
    }
    case 'advance':
      if (cleared(s.week) && s.week < r.weeks.length - 1) {
        s.week++;
        store.save();
        perform('home');
      }
      break;
    case 'end':
      dialog(
        'Region cleared!',
        '<div class="celebrate">' + partnerPortrait() + '</div>'
        + '<h3>' + count() + ' visits with ' + esc(petName()) + '</h3>'
        + '<p>Keep all your visits and start another cycle of ' + esc(r.regionName) + ', or switch to a new Region. Your partner keeps every level.</p>'
        + button('new', 'Start another cycle', 'btn gold wide')
        + button('regions', 'Choose another Region', 'btn wide')
        + button('guide', 'Field guide', 'btn wide')
      );
      break;
    case 'new':
      if (isRegionComplete(s, r)) {
        store.startNewCycle();
        perform('home');
      }
      break;
    case 'log': startWorkoutWithRestCheck(id, arg || 'full'); break;
    case 'backlog': workout(id, arg === 'short'); break;
    case 'mode': if (d) { d.short = !!i; store.save(); logger(); } break;
    case 'set': logSet(id); break;
    case 'rest': if (d) { d.rest = 0; store.save(); clock(); } break;
    case 'swap': {
      const sess = getSession(s, cur, r);
      const ex = sess?.exercises[i];
      if (!ex || !d) break;
      swapIdx = i;
      swapQuery = '';
      dialog('Change lift', renderSwapModal({ ...ex, _idx: i }, d.names[i] || ex.name, ''));
      break;
    }
    case 'pickswap': {
      if (swapIdx == null || !d) break;
      const ex = findExerciseById(id);
      if (!ex) break;
      d.names[swapIdx] = ex.name;
      store.save();
      notice('Swapped to ' + ex.name);
      logger();
      break;
    }
    case 'default': if (d) { delete d.names[i]; store.save(); logger(); } break;
    case 'name': {
      const v = $('#change')?.value.trim();
      if (!v) return notice('Enter an exercise.');
      if (d) { d.names[i] = v; store.save(); logger(); }
      break;
    }
    case 'finish':
      if (!d || !totalSets(d)) return notice('Log at least one working set to finish.');
      {
        const n = totalSets(d);
        dialog(
          'Finish this visit?',
          '<p>' + n + ' ' + (n === 1 ? 'set' : 'sets') + ' logged. Unlogged sets will be skipped. A short visit earns the same level.</p>'
          + button('complete:' + cur, 'Finish & level up', 'btn gold wide')
          + button('resume', 'Back to workout', 'btn wide')
        );
      }
      break;
    case 'resume': logger(); break;
    case 'complete': completeWorkout(parts.slice(1).join(':')); break;
    case 'export': downloadJSON('liftlings-history.json', s); break;
    case 'restoreparse': {
      const text = $('#restore-paste')?.value || '';
      if (!text.trim()) return notice('Paste backup JSON first.');
      handleRestoreText(text);
      break;
    }
    case 'restoreclear': restoreState = null; showJournal(); break;
    case 'restoreapply': {
      if (!restoreState?.pending) break;
      if (!$('#restore-confirm')?.checked) return notice('Check the confirmation box before restoring.');
      store.replaceDb(restoreState.pending);
      restoreState = null;
      cur = null;
      notice('Backup restored safely!');
      render();
      showJournal();
      break;
    }
    case 'builder': builderDraft = createBuilderDraft(null); showBuilder(null); break;
    case 'bdup': {
      const src = getRegionById(id, s.customRegions);
      builderDraft = createBuilderDraft(src, { duplicate: true });
      dialog('Build Region', renderBuilderHTML(builderDraft, getAllRegions(s.customRegions)));
      break;
    }
    case 'bedit': {
      const src = (s.customRegions || []).find(c => c.id === id);
      if (!src) break;
      builderDraft = createBuilderDraft(src);
      dialog('Edit Region', renderBuilderHTML(builderDraft, getAllRegions(s.customRegions)));
      break;
    }
    case 'bdel': {
      store.deleteCustomRegion(id);
      notice('Custom Region removed.');
      showRegions();
      render();
      break;
    }
    case 'bsel': if (builderDraft) { builderDraft.activeSessionIdx = i; dialog(builderDraft.isEditingExisting ? 'Edit Region' : 'Build Region', renderBuilderHTML(builderDraft, getAllRegions(s.customRegions))); } break;
    case 'baddsession': if (builderDraft) { addBuilderSession(builderDraft); dialog(builderDraft.isEditingExisting ? 'Edit Region' : 'Build Region', renderBuilderHTML(builderDraft, getAllRegions(s.customRegions))); } break;
    case 'bremsession':
      if (builderDraft && builderDraft.sessions.length > 1) {
        removeBuilderSession(builderDraft, i);
        dialog(builderDraft.isEditingExisting ? 'Edit Region' : 'Build Region', renderBuilderHTML(builderDraft, getAllRegions(s.customRegions)));
      }
      break;
    case 'bopenpicker': builderDraft.selectedExercises = []; builderDraft.query = ''; showExercisePicker(); break;
    case 'bpclose': showBuilder(); break;
    case 'bpback': showExercisePicker(); break;
    case 'bpnew': builderDraft.newExerciseName = ''; builderDraft.newExerciseBody = ''; builderDraft.newExerciseCategory = ''; showNewExercise(); break;
    case 'bpbody': builderDraft.newExerciseBody = id; showNewExercise(); break;
    case 'bpsort': { const sorts = ['A–Z', 'Body Part', 'Category']; builderDraft.pickerSort = sorts[(sorts.indexOf(builderDraft.pickerSort || 'A–Z') + 1) % sorts.length]; showExercisePicker(); break; }
    case 'bptoggle': { const selected = builderDraft.selectedExercises; const idx = selected.indexOf(id); if (idx < 0) selected.push(id); else selected.splice(idx, 1); const scroll = pop.scrollTop; showExercisePicker(); pop.scrollTop = scroll; break; }
    case 'bpinfo': { const ex = pickerExercises(s.customExercises).find(x => x.id === id); if (!ex) break; dialog('Exercise details', `<h3>${esc(ex.name)}</h3><p>Primary: ${esc(ex.primaryMuscle)} · Secondary: ${esc((ex.secondaryMuscles || []).join(', ') || 'None listed')}</p><p>${esc(ex.difficulty)} · ${esc(ex.defaultRepRange.join('–'))} reps</p><p>${esc(ex.cue)}</p>${button('bpback', 'Back to exercises', 'btn wide')}`); break; }
    case 'bpadd': { const available = pickerExercises(s.customExercises); for (const exerciseId of builderDraft.selectedExercises) { const ex = available.find(x => x.id === exerciseId); if (ex) addExerciseToBuilderSession(builderDraft, ex); } builderDraft.selectedExercises = []; showBuilder(); break; }
    case 'bpsavenew': { const name = (builderDraft.newExerciseName || '').trim(); const bodyPart = builderDraft.newExerciseBody; const category = builderDraft.newExerciseCategory; if (!name || !bodyPart || !category) return notice('Enter a name and choose a body part and category.'); const equipment = ({'Barbell':'barbell','Dumbbell':'dumbbell','Cable':'cable','Kettlebell / Band':'kettlebell','Reps Only':'bodyweight','Weighted Bodyweight':'bodyweight','Assisted Bodyweight':'bodyweight'})[category] || 'machine'; const ex = { id: 'custom-ex-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name, bodyPart, category, primaryMuscle: bodyPart.toLowerCase(), secondaryMuscles: [], equipment, pattern: 'mobility', bodyweight: equipment === 'bodyweight', difficulty: 'Custom', defaultRepRange: [8, 12], swapTags: [], cue: 'Use a comfortable range of motion and controlled form.' }; s.customExercises.push(ex); store.save(); builderDraft.selectedExercises.push(ex.id); showExercisePicker(); break; }
    case 'bpicker':
      if (builderDraft) {
        builderDraft.pickerTab = id;
        refreshBuilderAtScroll();
      }
      break;
    case 'baddex':
      if (builderDraft && addExerciseToBuilderSession(builderDraft, id)) {
        const draft = builderDraft;
        draft.addedExerciseId = id;
        refreshBuilderAtScroll();
        setTimeout(() => {
          if (builderDraft === draft && draft.addedExerciseId === id) {
            draft.addedExerciseId = null;
            updateBuilderResultsOnly();
          }
        }, 1400);
      }
      break;
    case 'baddcustom': {
      if (!builderDraft) break;
      const name = (builderDraft.customLift || '').trim();
      if (!name) return notice('Enter a lift name.');
      const minReps = Number(builderDraft.customMin ?? 8);
      const maxReps = Number(builderDraft.customMax ?? 12);
      if (maxReps < minReps) return notice('Max reps must be at least min reps.');
      addExerciseToBuilderSession(builderDraft, name, { sets: builderDraft.customSets, minReps, maxReps });
      builderDraft.customLift = '';
      refreshBuilderAtScroll();
      notice('Added exercise!');
      break;
    }
    case 'bmove': {
      if (!builderDraft) break;
      const list = builderDraft.sessions[builderDraft.activeSessionIdx]?.exercises;
      const delta = Number(arg);
      const target = i + delta;
      if (list && target >= 0 && target < list.length) {
        [list[i], list[target]] = [list[target], list[i]];
        dialog(builderDraft.isEditingExisting ? 'Edit Region' : 'Build Region', renderBuilderHTML(builderDraft, getAllRegions(s.customRegions)));
      }
      break;
    }
    case 'bremex': {
      if (!builderDraft) break;
      builderDraft.sessions[builderDraft.activeSessionIdx]?.exercises.splice(i, 1);
      dialog(builderDraft.isEditingExisting ? 'Edit Region' : 'Build Region', renderBuilderHTML(builderDraft, getAllRegions(s.customRegions)));
      break;
    }
    case 'bsave': {
      if (!builderDraft) break;
      const built = buildCartridgeFromDraft(builderDraft);
      if (!built.ok) return notice(built.errors[0]);
      const saved = store.saveCustomRegion(built.cartridge);
      if (!saved.ok) return notice(saved.errors[0]);
      builderDraft = null;
      notice('Saved "' + saved.cartridge.regionName + '"!');
      showRegions();
      break;
    }
    case 'bexport': {
      if (!builderDraft) break;
      const built = buildCartridgeFromDraft(builderDraft);
      if (!built.ok) return notice(built.errors[0]);
      downloadJSON(built.cartridge.id + '.json', built.cartridge);
      notice('Exported cartridge JSON.');
      break;
    }
  }
}

document.addEventListener('input', e => {
  const t = e.target;
  const v = t.value;
  const k = t.dataset?.code;
  const s = db();
  if (k && cur && s.drafts[cur]) {
    const x = s.drafts[cur].sets[k] ??= {};
    x[t.dataset.f] = v;
    store.save();
    return;
  }
  if (t.id === 'notes' && cur && s.drafts[cur]) { s.drafts[cur].notes = v; store.save(); return; }
  if (t.id === 'feel' && cur && s.drafts[cur]) { s.drafts[cur].enjoy = v; store.save(); return; }
  if (t.dataset?.ref != null) { s.refs[t.dataset.ref] = v; store.save(); return; }
  if (t.id === 'swap-search') { swapQuery = v; updateSwapResultsOnly(); return; }
  if (t.id === 'restore-confirm' && restoreState) { restoreState.confirmed = !!t.checked; return; }

  if (!builderDraft) return;
  if (t.id === 'bp-new-name') builderDraft.newExerciseName = v;
  else if (t.id === 'bp-new-category') builderDraft.newExerciseCategory = v;
  else if (t.id === 'bp-search') { builderDraft.query = v; const position = t.selectionStart; showExercisePicker(); const search = $('#bp-search'); search.focus(); search.setSelectionRange(position, position); }
  else if (t.id === 'bp-body') { builderDraft.bodyPart = v; showExercisePicker(); }
  else if (t.id === 'bp-category') { builderDraft.category = v; showExercisePicker(); }
  else if (t.id === 'b-name') builderDraft.regionName = v;
  else if (t.id === 'b-split') builderDraft.splitType = v;
  else if (t.id === 'b-weeks') builderDraft.weekCount = v;
  else if (t.id === 'b-unit') builderDraft.weightUnit = v;
  else if (t.id === 'b-theme') builderDraft.theme = v;
  else if (t.id === 'b-sname') { const sess = builderDraft.sessions[builderDraft.activeSessionIdx]; if (sess) sess.name = v; }
  else if (t.id === 'b-sopt') { const sess = builderDraft.sessions[builderDraft.activeSessionIdx]; if (sess) sess.optional = !!t.checked; }
  else if (t.id === 'b-search') { builderDraft.query = v; updateBuilderResultsOnly(); }
  else if (t.id === 'b-pat') { builderDraft.pattern = v; updateBuilderResultsOnly(); }
  else if (t.id === 'b-eq') { builderDraft.equipment = v; updateBuilderResultsOnly(); }
  else if (t.id === 'b-sort') { builderDraft.sort = v; updateBuilderResultsOnly(); }
  else if (t.id === 'b-custom') builderDraft.customLift = v;
  else if (t.id === 'b-custom-sets') builderDraft.customSets = v;
  else if (t.id === 'b-custom-min') builderDraft.customMin = v;
  else if (t.id === 'b-custom-max') builderDraft.customMax = v;
  else if (t.dataset?.bex != null) {
    const ex = builderDraft.sessions[builderDraft.activeSessionIdx]?.exercises?.[+t.dataset.bex];
    if (ex) {
      if (t.dataset.bf === 'sets') ex.sets = Number(v);
      else if (t.dataset.bf === 'r0') ex.repRange[0] = Number(v);
      else if (t.dataset.bf === 'r1') ex.repRange[1] = Number(v);
    }
  }
});

document.addEventListener('change', async e => {
  const t = e.target;
  if (t.id === 'dev-species-select') {
    devSelectedSpecies = t.value;
    return;
  }
  if (t.dataset?.devCheck === 'preventevo') {
    const lead = getLeadLiftling(db());
    if (lead) {
      store.setPreventEvolution(lead.uid, !!t.checked);
      notice(t.checked ? `${getLiftlingDisplayName(lead)} will hold off evolving.` : `Evolution unlocked for ${getLiftlingDisplayName(lead)}!`);
      renderDevRoot();
    }
    return;
  }
  if (t.id === 'restore-file' && t.files?.[0]) {
    const text = await t.files[0].text();
    handleRestoreText(text);
    return;
  }
  if (t.id === 'b-import-file' && t.files?.[0] && builderDraft) {
    const text = await t.files[0].text();
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      builderDraft.importError = 'File is not valid JSON.';
      dialog('Build Region', renderBuilderHTML(builderDraft, getAllRegions(db().customRegions)));
      return;
    }
    const res = validateCartridge(parsed);
    if (!res.ok) {
      builderDraft.importError = res.errors.join(' ');
      dialog('Build Region', renderBuilderHTML(builderDraft, getAllRegions(db().customRegions)));
      return;
    }
    const saved = store.saveCustomRegion(res.cartridge);
    builderDraft = null;
    notice('Imported "' + saved.cartridge.regionName + '"!');
    showRegions();
  }
});

function worldInputBlocked() {
  return Boolean(worldTransition) || pop.open || dialogue.isOpen() || dialogue.justClosed() || !!activeEvolution || !!battleScreen
    || fitathlonUi.isOpen() || !!colosseumOverlay || !!workoutLoggerOverlay || devMode.getState().open;
}

function handleWorldControl(action) {
  if (worldTransition || overworld?.isEntering()) return;
  if (dialogue.hasChoices()) {
    if (action === 'confirm') dialogue.advance();
    if (action === 'cancel') dialogue.close(true);
    return;
  }
  if (action === 'confirm') {
    if (!worldInputBlocked()) overworld?.interact();
    return;
  }
  if (action === 'menu' && pop.open && modalStack.current !== 'Pause Menu') return;
  if (fitathlonUi.isOpen()) fitathlonUi.close();
  else if (workoutLoggerOverlay) closeWorkoutLogger();
  else if (colosseumOverlay) closeColosseumOverlay();
  else if (devMode.getState().open) devMode.setOpen(false);
  else if (pop.open) {
    if (accountIsOpen() && guild.getState().busy) return;
    if (modalStack.depth > 1 && action !== 'menu') perform('modalback');
    else perform('close');
  } else if (!worldInputBlocked() && $('#world-canvas')) perform('pause');
}

let gamepadState = {};
let gamepadRepeatAt = 0;
let gamepadAvailable = typeof navigator.getGamepads === 'function';
const controllerKeys = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', confirm: ' ', cancel: 'Escape', menu: 'm' };

function pollOverworldGamepad() {
  if (!gamepadAvailable || document.hidden || !document.hasFocus()) return null;
  let gamepad;
  try {
    gamepad = Array.from(navigator.getGamepads()).find(pad => pad?.connected && pad.mapping === 'standard');
  } catch {
    gamepadAvailable = false;
    return null;
  }
  const input = readGamepadInput(gamepad);
  const now = performance.now();
  const navDir = input.dir && (input.dir !== gamepadState.dir || now >= gamepadRepeatAt) ? input.dir : null;
  const action = ['cancel', 'menu', 'confirm'].find(key => input[key] && !gamepadState[key]);
  gamepadState = input;
  if (navDir) gamepadRepeatAt = now + 170;

  if (battleScreen || dialogue.isOpen() || activeEvolution) {
    const command = action || navDir;
    if (command) document.body.dispatchEvent(new KeyboardEvent('keydown', { key: controllerKeys[command], bubbles: true, cancelable: true }));
    return null;
  }
  const modal = pop.open ? pop : fitathlonUi.element() || workoutLoggerOverlay || colosseumOverlay;
  if (modal && (navDir || action === 'confirm')) {
    const buttons = [...modal.querySelectorAll('button:not(:disabled)')].filter(btn => btn.getClientRects().length);
    const current = buttons.indexOf(document.activeElement);
    if (action === 'confirm' && current >= 0) buttons[current].click();
    else if (buttons.length) {
      const step = navDir === 'up' || navDir === 'left' ? -1 : 1;
      buttons[current < 0 ? 0 : (current + step + buttons.length) % buttons.length].focus();
    }
  } else if (action) handleWorldControl(action);
  return worldInputBlocked() || modal || action ? null : input.dir;
}

async function toggleGameFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (document.fullscreenEnabled && document.documentElement.requestFullscreen) {
      await document.documentElement.requestFullscreen();
    } else notice('Fullscreen is unavailable in this browser.');
  } catch {
    notice('Could not switch fullscreen.');
  }
}

document.addEventListener('fullscreenchange', () => {
  $('[data-act="fullscreen"]')?.setAttribute('aria-pressed', String(Boolean(document.fullscreenElement)));
});
desktopControls.addEventListener('change', () => syncWorldControls?.());
document.addEventListener('change', event => {
  if (event.target.id !== 'game-control-mode') return;
  if (store.setControlMode(event.target.value)) syncWorldControls?.();
  else {
    event.target.value = controlMode();
    notice('Could not save your controls on this device.');
  }
});

document.addEventListener('click', ev => {
  const devBtn = ev.target.closest('[data-dev]');
  if (devBtn) {
    ev.stopPropagation();
    handleDevAction(devBtn.dataset.dev);
    return;
  }
  const card = ev.target.closest('.region-tile');
  if (card && !ev.target.closest('.region-menu, summary, button, a, input, select')) {
    const details = card.querySelector(':scope > details:not(.region-menu)');
    if (details) details.open = !details.open;
    return;
  }
  const b = ev.target.closest('[data-act]');
  if (!b || b.disabled) return;
  if (!pop.contains(b)) modalStack.reset();
  if (!b.dataset.act.startsWith('sound')) chime([460]);
  perform(b.dataset.act);
});

window.addEventListener('storage', e => {
  if (e.key !== SAVE_KEY || !e.newValue) return;
  const res = store.applyExternalStorage(e.newValue, cur);
  if (!res.ok) return notice('Ignored unreadable update from another tab.');
  if (res.preservedDraft) return notice('Updated from another tab. Active draft kept.');
  worldTransition?.();
  worldTransition = null;
  if (!accountIsOpen()) pop.close();
  cur = null;
  render();
  fitathlonUi.update();
  notice('Updated from another tab.');
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (cur && db().drafts[cur]) store.save();
    overworld?.pause?.();
  } else {
    clock();
    overworld?.resume?.();
    syncTrainerCrown();
    syncPwaUi();
    resumeGuildSync();
  }
});

window.addEventListener('pageshow', () => {
  clock();
  overworld?.resume?.();
  syncTrainerCrown();
  syncPwaUi();
  resumeGuildSync();
});

function resumeGuildSync() {
  cloudSync.run();
  flushOfflineRaidStrikes({ quiet: true });
  updateGuildForm();
}

window.addEventListener('focus', resumeGuildSync);
window.addEventListener('online', () => {
  resumeGuildSync();
  if (db().activeMap === 'grove-plaza') refreshCloudWorldBoss();
});
window.addEventListener('offline', () => {
  cloudSync.offline();
  updateGuildForm();
});

document.addEventListener('submit', event => {
  if (event.target.matches('[data-weigh-in]')) {
    event.preventDefault();
    const form = event.target;
    const result = readWeighIn(Object.fromEntries(new FormData(form)));
    const status = form.querySelector('[data-weigh-in-error]');
    status.textContent = result.error || (store.updateIdentity(result) ? 'Weigh-in saved.' : 'Could not save your weigh-in.');
    status.classList.toggle('warn', Boolean(result.error));
    return;
  }
  if (event.target.matches('[data-card-rename]')) {
    event.preventDefault();
    const form = event.target;
    const name = form.elements.name.value.trim();
    if (form.dataset.cardRename === 'trainer' && !name) {
      form.elements.name.setCustomValidity('Enter a trainer name.');
      form.elements.name.reportValidity();
      form.elements.name.setCustomValidity('');
      return;
    }
    const saved = form.dataset.cardRename === 'trainer'
      ? store.updateIdentity({ name })
      : store.renameLiftling(db().party[0], name) !== null;
    if (saved) {
      tcEditing = null;
      camp();
      showTrainerCard();
    } else notice('Couldn’t save your name on this device.');
    return;
  }
  if (event.target.matches('[data-creator-form]')) {
    event.preventDefault();
    saveCreator(event.target);
    return;
  }
  if (!event.target.matches('[data-guild-form]')) return;
  event.preventDefault();
  submitGuildForm(Object.fromEntries(new FormData(event.target)));
});

document.addEventListener('input', event => {
  const creator = event.target.closest('[data-creator-form]');
  if (creator) {
    if (event.target.name === 'dotsDivision') event.target.dataset.chosen = 'true';
    const division = creator.elements.dotsDivision;
    if (event.target.name === 'trainer.gender' && division && !division.dataset.chosen) {
      division.value = defaultDotsDivision(event.target.value);
    }
    updatePreview(creator, event.target);
  }
  if (!event.target.matches('[data-guild-form] [name=code]')) return;
  const code = normalizeCode(event.target.value);
  if (event.target.value !== code) event.target.value = code;
});

document.addEventListener('change', event => {
  if (event.target.name !== 'weightUnit') return;
  const weight = event.target.form?.elements.bodyweight;
  if (weight?.value) {
    const converted = Number(weight.value) * (event.target.value === 'kg' ? KG_PER_LB : 1 / KG_PER_LB);
    weight.value = Number(converted.toFixed(3));
  }
});
document.addEventListener('click', event => fittingClick(event.target));
document.addEventListener('invalid', event => {
  const pane = event.target.closest('[data-creator-form] > [data-pane][hidden]');
  if (pane) pane.parentElement.querySelector('[data-panel="' + pane.dataset.pane + '"]').click();
}, true);
startPortraits();
setInterval(fitathlonUi.tick, 1000);

const viewport = window.visualViewport;
function syncGuildViewport() {
  if (!viewport || viewport.scale !== 1) return;
  document.documentElement.style.setProperty('--guild-vv-height', viewport.height + 'px');
  document.documentElement.style.setProperty('--guild-vv-top', viewport.offsetTop + 'px');
}
viewport?.addEventListener('resize', syncGuildViewport);
viewport?.addEventListener('scroll', syncGuildViewport);
syncGuildViewport();
setInterval(updateGuildForm, 500);

function startLiftlings(user = null) {
  if (started) return;
  started = true;
  welcomeActive = shouldShowWelcome({ user: recoveryUser ? null : user, guestMode, save: db() });
  if (!recoveryUser) activateGuildUser(user);
  render();
  if (recoveryUser && !welcomeActive) showAccount();
}

function restoreRecovery(user) {
  let pending;
  try { pending = sessionStorage.getItem(recoveryKey); } catch {}
  if (!user || pending !== user.id) return false;
  recoveryUser = user;
  guild.open('reset-password');
  return true;
}

if (auth.configured()) {
  auth.onAuthChange((event, user) => {
    if (guild.getState().busy) return;
    // Supabase auth callbacks run under its session lock. Defer downstream network work.
    setTimeout(() => {
      if (guild.getState().busy) return;
      if (event === 'INITIAL_SESSION' && restoreRecovery(user)) {
        if (!started) startLiftlings(user);
        else renderGuildView();
        return;
      }
      if (!started) startLiftlings(user);
      else if (!recoveryUser || event === 'SIGNED_OUT') {
        if (event === 'SIGNED_OUT') rememberRecovery(null);
        activateGuildUser(user);
        if (accountIsOpen() && guild.getState().view === 'account') showAccount();
      }
    }, 0);
  });
  if (!shouldShowWelcome({ guestMode, save: db() })) startLiftlings();
  else setTimeout(startLiftlings, 900);
} else {
  startLiftlings();
}
pwa.init();

document.addEventListener('keydown', event => {
  if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === 'd') {
    event.preventDefault();
    if (worldTransition || overworld?.isEntering()) return;
    const st = devMode.toggleEnabled();
    notice(st.enabled ? 'Dev Mode QA Drawer ON (Ctrl/Cmd+Shift+D)' : 'Dev Mode hidden.');
    return;
  }
  if (event.key === 'Escape' && event.target.closest('[data-card-rename]')) {
    event.preventDefault();
    event.stopPropagation();
    tcEditing = null;
    showTrainerCard();
    return;
  }
  if (event.repeat || event.defaultPrevented || !$('#world-canvas') || battleScreen || activeEvolution || dialogue.isOpen()) return;
  const key = event.key.toLowerCase();
  const textField = event.target.closest('input, textarea, select');
  if (key === 'escape' || (key === 'x' && !textField) || (key === 'm' && !textField && !pop.open)) {
    if (key === 'escape' && textField && event.target.tagName === 'SELECT') return;
    event.preventDefault();
    handleWorldControl(key === 'm' ? 'menu' : 'cancel');
  }
});
