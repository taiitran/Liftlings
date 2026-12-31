import { SPECIES, getLiftlingDisplayName, getSpecies, getSpeciesFamilyIds } from '../data/creatures.js';
import { PROFESSOR } from '../data/campaign.js';
import { getLeadLiftling, getLevel } from '../state/selectors.js';
import { esc } from './kit.js';

export const DEV_STORAGE_KEY = 'liftlings.devMode';
export const APP_VERSION = '1.0.0';

export function isLocalDevHost(hostname = '') {
  const h = String(hostname || '').toLowerCase();
  return h === 'localhost' || h === '127.0.0.1' || h === '[::1]';
}

export function readDevModeInit({ search = '', storage = null, hostname = '' } = {}) {
  const params = new URLSearchParams(String(search || ''));
  if (params.get('dev') === '1') {
    const state = { enabled: true, open: true };
    try {
      storage?.setItem?.(DEV_STORAGE_KEY, JSON.stringify(state));
    } catch {}
    return state;
  }
  try {
    const raw = storage?.getItem?.(DEV_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        enabled: !!parsed?.enabled,
        open: !!parsed?.enabled && !!parsed?.open
      };
    }
  } catch {}
  return { enabled: false, open: false, localHost: isLocalDevHost(hostname) };
}

export function createDevModeController({
  storage = typeof sessionStorage !== 'undefined' ? sessionStorage : null,
  location = typeof window !== 'undefined' ? window.location : null,
  onChange = () => {}
} = {}) {
  const hostname = location?.hostname || '';
  const search = location?.search || '';
  const localHost = isLocalDevHost(hostname);
  const init = readDevModeInit({ search, storage, hostname });

  let enabled = !!init.enabled;
  let open = !!init.open;
  let versionTaps = 0;

  function persist() {
    try {
      storage?.setItem?.(DEV_STORAGE_KEY, JSON.stringify({ enabled, open }));
    } catch {}
  }

  function emit() {
    persist();
    onChange(getState());
  }

  function getState() {
    return {
      enabled,
      open,
      localHost,
      versionTaps,
      canShowToggle: localHost || versionTaps >= 5 || enabled
    };
  }

  function setEnabled(next, { openDrawer = next } = {}) {
    enabled = !!next;
    open = enabled ? !!openDrawer : false;
    emit();
    return getState();
  }

  function toggleEnabled() {
    if (!enabled) return setEnabled(true, { openDrawer: true });
    return setEnabled(false, { openDrawer: false });
  }

  function setOpen(next) {
    if (!enabled) return getState();
    open = !!next;
    emit();
    return getState();
  }

  function toggleOpen() {
    if (!enabled) return setEnabled(true, { openDrawer: true });
    return setOpen(!open);
  }

  function tapVersion() {
    versionTaps = Math.min(5, versionTaps + 1);
    const unlocked = versionTaps >= 5 || localHost || enabled;
    return { unlocked, tapsLeft: Math.max(0, 5 - versionTaps), state: getState() };
  }

  return {
    getState,
    isEnabled: () => enabled,
    isOpen: () => open,
    setEnabled,
    toggleEnabled,
    setOpen,
    toggleOpen,
    tapVersion
  };
}

export function buildDevEvolutionEntry(db) {
  const lead = getLeadLiftling(db);
  const fallbackSpeciesId = lead?.speciesId || 'mossby';
  const sp = getSpecies(fallbackSpeciesId);
  const uid = lead?.uid || 'starter-0';
  const nickname = lead ? getLiftlingDisplayName(lead) : sp.name;

  if (sp.evolvesTo && SPECIES[sp.evolvesTo]) {
    return {
      uid,
      fromSpeciesId: sp.id,
      toSpeciesId: sp.evolvesTo,
      nickname,
      applyToSave: !!lead
    };
  }

  // Final-stage partner: preview the previous stage evolving into this stage so Cutscene is always testable.
  const prevEntry = Object.values(SPECIES).find(candidate => candidate.evolvesTo === sp.id);
  if (prevEntry) {
    return {
      uid,
      fromSpeciesId: prevEntry.id,
      toSpeciesId: sp.id,
      nickname,
      applyToSave: false
    };
  }

  const starterFamily = getSpeciesFamilyIds('mossby');
  return {
    uid,
    fromSpeciesId: starterFamily[0],
    toSpeciesId: starterFamily[1],
    nickname: SPECIES[starterFamily[0]].name,
    applyToSave: false
  };
}

export function getDevDialogueLines(npcKey, db) {
  const trainerName = db?.trainer?.name || db?.trainerName || 'Trainer';
  switch (npcKey) {
    case 'professor':
      return [
        {
          portrait: 'professor',
          speaker: PROFESSOR,
          role: 'Guild Field Journals',
          text: `Hello, ${trainerName}! Checking your field journal in Dev Mode? Every portrait centers cleanly and closes with Space.`
        },
        {
          portrait: 'professor',
          speaker: PROFESSOR,
          role: 'Guild Field Journals',
          text: 'Full visits and short visits both earn equal progress. Press Space or tap to close this test dialogue!'
        }
      ];
    case 'rowan':
      return [
        {
          portrait: 'master',
          speaker: 'Master Rowan',
          role: 'Bramble Pass Dojo',
          text: 'The shortcut through the thorns looks fast, but the clear path always lasts longer.'
        },
        {
          portrait: 'master',
          speaker: 'Master Rowan',
          role: 'Bramble Pass Dojo',
          text: 'Consistency beats heroics every time — even a Short trail visit counts here!'
        }
      ];
    case 'captain':
      return [
        {
          portrait: 'captain',
          speaker: 'Captain Ilex',
          role: 'Harbor Lantern Watch',
          text: `Ahoy, ${trainerName}! The watch lantern glows bright for steady Trainers across the archipelago.`
        },
        {
          portrait: 'captain',
          speaker: 'Captain Ilex',
          role: 'Harbor Lantern Watch',
          text: 'Whenever you want to test the Plaza or ferry docks, you can sail straight from this dock!'
        }
      ];
    default:
      return [];
  }
}

export function renderDevToggleSection(devState = {}) {
  if (!devState?.canShowToggle) {
    return `<div class="version-row">
      <button type="button" class="link version-tap" data-act="devver" aria-label="App version ${esc(APP_VERSION)}">Liftlings v${esc(APP_VERSION)}</button>
    </div>`;
  }
  return `<div class="version-row dev-toggle-row">
    <button type="button" class="link version-tap" data-act="devver" aria-label="App version ${esc(APP_VERSION)}">Liftlings v${esc(APP_VERSION)}</button>
    <button type="button" class="chip sm ${devState.enabled ? 'selected' : ''}" data-act="devtoggle" aria-pressed="${!!devState.enabled}">
      Dev Mode: ${devState.enabled ? 'ON' : 'OFF'}
    </button>
  </div>`;
}

export function renderDevDrawer(db, { enabled = false, open = false, selectedSpeciesId = null } = {}) {
  if (!enabled) return '';
  const lead = getLeadLiftling(db);
  const currentSpeciesId = lead?.speciesId || 'mossby';
  const pickerVal = selectedSpeciesId && SPECIES[selectedSpeciesId] ? selectedSpeciesId : currentSpeciesId;
  const lv = getLevel(db);
  const sp = getSpecies(currentSpeciesId);
  const discoveredCount = new Set(db.discoveredSpecies || []).size;
  const speciesList = Object.values(SPECIES);
  const evoLocked = !!lead?.preventEvolution;

  const badge = `<button type="button" class="dev-badge" data-dev="toggle" aria-expanded="${!!open}" aria-controls="dev-drawer-panel" title="Toggle Dev Mode QA Drawer (Ctrl/Cmd+Shift+D)">DEV${open ? ' ×' : ''}</button>`;
  if (!open) {
    return `<div class="dev-root is-collapsed">${badge}</div>`;
  }

  const options = speciesList.map((entry, idx) =>
    `<option value="${esc(entry.id)}"${entry.id === pickerVal ? ' selected' : ''}>#${String(idx + 1).padStart(2, '0')} ${esc(entry.name)} (${esc(entry.types.join('/'))})</option>`
  ).join('');

  return `<div class="dev-root is-open">
    ${badge}
    <aside id="dev-drawer-panel" class="dev-drawer panel" role="region" aria-label="Dev Mode QA Drawer">
      <div class="dev-head">
        <div>
          <strong>DEV QA Drawer</strong>
          <small>Lv.${lv} · ${esc(sp.name)} · Dex ${discoveredCount}/${speciesList.length}</small>
        </div>
        <button type="button" class="chip sm" data-dev="hide" title="Disable Dev Mode">Off</button>
      </div>

      <section class="dev-group">
        <h4>Evolution &amp; Leveling</h4>
        <div class="dev-grid-2">
          <button type="button" class="btn sm" data-dev="addlv:1">+1 Level</button>
          <button type="button" class="btn sm" data-dev="addlv:5">+5 Levels</button>
        </div>
        <div class="dev-grid-2">
          <button type="button" class="btn sm" data-dev="jumpevo">Jump to Evo Lv.</button>
          <button type="button" class="btn gold sm" data-dev="forceevo">Force Evo Cutscene</button>
        </div>
        <label class="dev-check">
          <input type="checkbox" data-dev-check="preventevo" ${evoLocked ? 'checked' : ''} ${lead ? '' : 'disabled'}>
          <span>Prevent Evolution (${esc(lead ? getLiftlingDisplayName(lead) : 'No partner')})</span>
        </label>
      </section>

      <section class="dev-group">
        <h4>Liftlings &amp; Following Partner</h4>
        <select id="dev-species-select" class="dev-select" aria-label="Pick Liftling species">${options}</select>
        <div class="dev-grid-2">
          <button type="button" class="btn gold sm" data-dev="switchpartner">Switch Active Partner</button>
          <button type="button" class="btn sm" data-dev="emote">Trigger Partner Emote</button>
        </div>
      </section>

      <section class="dev-group">
        <h4>Field Guide / "???" Silhouettes</h4>
        <div class="dev-grid-2">
          <button type="button" class="btn sm" data-dev="discoverall">Discover All ${speciesList.length}</button>
          <button type="button" class="btn sm" data-dev="resetdiscovery">Reset Discovery</button>
        </div>
      </section>

      <section class="dev-group">
        <h4>Wardrobe, World &amp; Jumps</h4>
        <button type="button" class="btn sm wide" data-dev="unlockwardrobe">${db.devUnlockWardrobe ? '✓ All Wardrobe Unlocked' : 'Unlock All Wardrobe Items'}</button>
        <div class="dev-grid-3">
          <button type="button" class="chip sm" data-dev="jump:trainer">Create Trainer</button>
          <button type="button" class="chip sm" data-dev="jump:rival">Create Rival</button>
          <button type="button" class="chip sm" data-dev="jump:starter">Starter Select</button>
        </div>
        <div class="dev-grid-2">
          <button type="button" class="chip sm" data-dev="jump:spawn-hub">Spawn Hub</button>
          <button type="button" class="chip sm" data-dev="jump:grove-camp">Grove Camp</button>
          <button type="button" class="chip sm" data-dev="jump:grove-plaza">Grove Plaza</button>
        </div>
      </section>

      <section class="dev-group">
        <h4>Test Dialogue</h4>
        <div class="dev-grid-3">
          <button type="button" class="chip sm" data-dev="dlg:professor">Professor Tansy</button>
          <button type="button" class="chip sm" data-dev="dlg:rowan">Master Rowan</button>
          <button type="button" class="chip sm" data-dev="dlg:captain">Captain</button>
        </div>
      </section>

      <section class="dev-group">
        <h4>Battle QA (Phase 6E)</h4>
        <div class="dev-grid-2">
          <button type="button" class="btn gold sm" data-dev="btl:trial">Launch Trial Battle</button>
          <button type="button" class="btn sm" data-dev="btl:pad">Toggle Mobile Pad</button>
        </div>
        <button type="button" class="btn sm wide" data-dev="btl:win">Instant Win Battle</button>
      </section>

      <section class="dev-group">
        <h4>Colosseum QA (Phase 6F)</h4>
        <button type="button" class="btn gold sm wide" data-dev="col:lobby">Open Colosseum Lobby</button>
        <div class="dev-grid-2">
          <button type="button" class="btn sm" data-dev="col:gauntlet">Start Gauntlet</button>
          <button type="button" class="btn sm" data-dev="col:boss">Skip to Boss Round</button>
        </div>
      </section>

      <section class="dev-group">
        <h4>Training &amp; Versus QA</h4>
        <div class="dev-grid-2">
          <button type="button" class="btn gold sm" data-dev="trn:push">+Log Quick Push (12,000 lbs)</button>
          <button type="button" class="btn gold sm" data-dev="trn:legs">+Log Heavy Legs (28,000 lbs)</button>
        </div>
        <button type="button" class="btn sm wide" data-dev="trn:clear">Clear 7-Day Logs</button>
      </section>

      <section class="dev-group">
        <h4>Fitathlon QA</h4>
        <button type="button" class="btn sm wide" data-dev="fitathlon:add-player">Add Dev Test Player to Lobby</button>
        <button type="button" class="btn sm wide" data-dev="fitathlon:ready-player">Toggle Dev Player Ready</button>
        <button type="button" class="btn sm wide" data-dev="fitathlon:warp">Warp to Plaza Interior</button>
        <button type="button" class="btn gold sm wide" data-dev="fitathlon:win">Simulate Winning Day (Award Crown + 500 FP)</button>
        <button type="button" class="btn sm wide" data-dev="fitathlon:clear">Clear Daily Crown</button>
      </section>

      <section class="dev-group dev-danger-group">
        <button type="button" class="btn danger sm wide" data-dev="fullreset">Full Reset (Start Over)</button>
      </section>
    </aside>
  </div>`;
}
