import { getSmartSwaps, findExerciseById, findExerciseByName } from '../data/exerciseDb.js';
import { STICKERS } from '../data/creatures.js';
import { FRONTIER_WORKOUTS } from '../data/frontier.js';
import { REGION_THEMES } from '../data/plans/cartridge.js';
import { PREMADE_REGIONS, getAllRegions } from '../data/plans/index.js';
import { getRegionClears, frontierKey, periodLabel, dayOffset, totalSets, getCount } from '../state/selectors.js';
import { button, esc, kin } from './kit.js';
import { renderDevToggleSection } from './devMode.js';

const PREMADE_IDS = new Set(PREMADE_REGIONS.map(r => r.id));

export function renderResetSection() {
  return `
    <section class="card reset-card">
      <h3>Reset &amp; Save Data</h3>
      <p class="small-note">Every reset asks for confirmation first so you never wipe progress by accident.</p>
      <div class="reset-actions">
        ${button('resetpartner:confirm', 'Choose New Partner (Keep Trainer &amp; Rival)', 'btn sm wide')}
        ${button('resetfull:confirm', 'Full Reset (Start Over)', 'btn danger sm wide')}
      </div>
    </section>
  `;
}

export function renderRegionsModal(db) {
  const all = getAllRegions(db.customRegions);
  const active = all.find(r => r.id === db.activeRegionId) || all[0];
  const custom = all.filter(r => !PREMADE_IDS.has(r.id));
  const card = r => {
    const theme = REGION_THEMES[r.theme] || REGION_THEMES.verdant;
    const isCustom = !PREMADE_IDS.has(r.id);
    const sessions = [...new Map(r.weeks.flatMap((week, index) => week.sessions.map(session => [session.id, { session, week: index + 1 }])).reverse()).values()].sort((a, b) => a.session.id.localeCompare(b.session.id));
    const preview = r.weeks[0].sessions.flatMap(s => s.exercises).slice(0, 3).map(e => e.name).join(', ');
    return `<article class="region-tile ${r.id === db.activeRegionId ? 'active-card' : ''}"><details><summary><strong>${esc(r.regionName)}</strong><span class="split-label">${esc(r.splitType)}${r.id === 'cinderforge-ppl-v1' ? ' (PPL)' : ''}</span><span class="pill" style="background:${theme.chip};color:${theme.ink};border-color:${theme.accent}">${esc(theme.label)}</span><small>${esc(r.splitSchedule || r.weeklyGoal.join('/'))} · ${r.weeks.length} weeks</small><p>${esc(preview || 'No exercises yet')}</p></summary><div class="region-overview-content"><p><strong>Split: ${esc(r.splitType)}</strong></p><p>Estimated session: ${Math.min(...r.weeks[0].sessions.map(s => Math.max(10, 5 + s.exercises.reduce((n, e) => n + (Number(e.sets) || 0), 0) * 3)))}–${Math.max(...r.weeks[0].sessions.map(s => Math.max(15, 10 + s.exercises.reduce((n, e) => n + (Number(e.sets) || 0), 0) * 4)))} minutes.</p>${sessions.map(({session:s, week}) => `<div><strong>Session ${esc(s.id)}: ${esc(s.name)} · Week ${week}</strong><ul>${s.exercises.map(e => `<li>${esc(e.name)}: ${esc(e.sets)} sets × ${esc(e.repRange.join('–'))} reps</li>`).join('')}</ul></div>`).join('')}</div></details><details class="region-menu"><summary aria-label="Actions for ${esc(r.regionName)}">•••</summary><div>${isCustom ? button(`bedit:${r.id}`, 'Edit', 'chip') : ''}${button(`bdup:${r.id}`, 'Duplicate to My Regions', 'chip')}${r.id === db.activeRegionId ? button('plan', 'Active · View plan', 'chip') : button(`switchregion:${r.id}`, 'Switch Here', 'chip')}${isCustom ? button(`bdel:${r.id}`, 'Delete', 'chip danger') : ''}</div></details></article>`;
  };
  return `<div class="active-region-strip"><div><small>Active Region</small><strong>${esc(active.regionName)}</strong></div>${button('plan', 'Resume / View Plan', 'btn gold sm')}</div><div class="line region-heading"><h3>My Regions (${custom.length})</h3>${button('builder', '+ Region', 'btn gold sm')}</div><div class="region-grid">${custom.length ? custom.map(card).join('') : button('builder', 'Tap to Add New Region', 'region-empty')}</div><div class="line region-heading"><h3>Premade Regions (${PREMADE_REGIONS.length})</h3></div><div class="region-grid">${PREMADE_REGIONS.map(card).join('')}</div>`;
}

export function renderFrontierModal(db, mode = 'full') {
  const isShort = mode === 'short';
  const stampCount = (db.frontierStamps || []).length;
  return `
    <p>Quick scouting expeditions off the ferry dock. Every session grants <strong>+100 XP / +1 Level</strong> and a Frontier Stamp without touching your active Region week.</p>
    <div class="line card">
      <span><strong>Frontier Stamps earned</strong></span>
      <span class="bit">${stampCount}</span>
    </div>
    <div class="actions modes">
      ${button('fmode:full', 'Full', `btn ${!isShort ? 'gold' : ''}`)}
      ${button('fmode:short', 'Short (3 lifts · 1 set)', `btn ${isShort ? 'gold' : ''}`)}
    </div>
    ${FRONTIER_WORKOUTS.map(f => {
      const fkey = frontierKey(f.id);
      const hasDraft = !!db.drafts?.[fkey];
      const theme = REGION_THEMES[f.theme] || REGION_THEMES.verdant;
      const doneCount = (db.frontierLogs || []).filter(l => l.frontierId === f.id).length;
      const liftCount = isShort ? Math.min(3, f.exercises.length) : f.exercises.length;
      return `
        <section class="card">
          <div class="line wrap">
            <h3>${esc(f.title)}</h3>
            <span class="pill" style="background:${theme.chip};color:${theme.ink};border-color:${theme.accent}">${esc(f.stamp)}</span>
          </div>
          <p>${esc(f.summary)}</p>
          <div class="meta-row">
            <span class="pill">${liftCount} lifts · ${isShort ? '1 set each' : 'full sets'}</span>
            ${doneCount ? `<span class="pill match">Stamped ×${doneCount}</span>` : ''}
          </div>
          ${button(`fstart:${f.id}:${isShort ? 'short' : 'full'}`, hasDraft ? 'Resume expedition' : `Start ${isShort ? 'Short' : 'Full'}`, 'btn gold sm wide')}
        </section>
      `;
    }).join('')}
    ${button('home', 'Back to camp', 'btn wide')}
  `;
}

export function renderSwapModal(exercise, currentName, query = '') {
  const source = findExerciseById(exercise?.id) || findExerciseByName(currentName) || exercise;
  const matches = getSmartSwaps(source, { query, limit: 16 });
  return `
    ${exercise?.swapOrNote ? `<p>${esc(exercise.swapOrNote)}</p>` : ''}
    <label>Search exercise library
      <input id="swap-search" maxlength="60" placeholder="Search name, muscle, or equipment..." value="${esc(query)}">
    </label>
    <div class="swap-list" id="swap-results">
      ${matches.length ? matches.map(m => `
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
      `).join('') : '<p class="small-note">No library matches. Enter a custom name below.</p>'}
    </div>
    <label>Or type a custom exercise name
      <input id="change" maxlength="65" value="${esc(currentName)}">
    </label>
    <p class="small-note">Existing logged sets keep their original names.</p>
    ${button('name:' + (exercise?._idx ?? 0), 'Use custom name', 'btn gold wide')}
    ${button('default:' + (exercise?._idx ?? 0), 'Use original', 'btn wide')}
  `;
}

export function renderJournalModal(db, region, restoreState = null, pwaState = null, devState = null) {
  const visits = getCount(db);
  const fLogs = db.frontierLogs || [];
  const fStamps = db.frontierStamps || [];

  const appStatusCard = pwaState ? `
    <section class="card pwa-card">
      <div class="line wrap">
        <h3>App &amp; Offline</h3>
        ${pwaState.isOffline
          ? '<span class="pill offline-inline">Offline · saves locally</span>'
          : (pwaState.isStandalone
            ? `<span class="pill match">Installed · ${pwaState.swReady ? 'ready offline' : 'syncing'}</span>`
            : `<span class="pill ${pwaState.swReady ? 'match' : ''}">${pwaState.swReady ? 'Ready offline' : 'Offline-ready'}</span>`)}
      </div>
      ${pwaState.updateVisible
        ? `<p class="small-note">A newer version of Liftlings is ready. It will only reload when you tap below.</p>${button('pwaupdate', '↻ Update ready · Reload now', 'btn gold sm wide')}`
        : ''}
      ${pwaState.canInstall
        ? `<p class="small-note">Install Liftlings to your home screen for quick gym launches and full offline play.</p>${button('pwainstall', 'Install App', 'btn gold sm wide')}`
        : (pwaState.showIosHint
          ? '<p class="small-note pwa-ios-hint">iOS Safari: tap Share → Add to Home Screen to install.</p>'
          : '')}
      ${renderDevToggleSection(devState)}
    </section>
  ` : '';

  let restoreSection = `
    <div class="card">
      <h3>Backup & Restore</h3>
      <p>Saved in this browser only. Download a copy before clearing site data.</p>
      ${button('export', 'Download backup JSON', 'btn wide')}
      ${button('account', 'Guild Account & Cloud Sync', 'btn gold sm wide')}
      <label style="margin-top:12px">Restore from backup JSON file
        <input type="file" id="restore-file" accept=".json,application/json" aria-label="Choose backup JSON file to restore">
      </label>
      <details>
        <summary>Or paste backup JSON</summary>
        <textarea id="restore-paste" placeholder='{"schemaVersion":2,"logs":{...}}'></textarea>
        ${button('restoreparse', 'Validate pasted JSON', 'btn sm wide')}
      </details>
    </div>
  `;

  if (restoreState?.errors?.length) {
    restoreSection += `
      <section class="card err-card" role="alert">
        <h3>${restoreState.duplicate ? 'Duplicate backup skipped' : 'Backup rejected'}</h3>
        <p>${restoreState.errors.map(e => esc(e)).join('<br>')}</p>
        <p class="small-note">Your current save was not changed.</p>
        ${button('restoreclear', 'Dismiss', 'btn sm')}
      </section>
    `;
  } else if (restoreState?.pending && restoreState?.summary) {
    const s = restoreState.summary;
    const petName = s.pet != null ? kin[s.pet][0][0] : 'No starter yet';
    restoreSection += `
      <section class="card ok-card">
        <h3>Preview backup before restoring</h3>
        <div class="meta-row">
          <span class="pill match">Valid v${esc(s.schemaVersion)}</span>
          <span class="pill">Pet: ${esc(petName)}</span>
          <span class="pill">Lv. ${s.level}</span>
          <span class="pill">${s.visits} visits</span>
          <span class="pill">♥ ${s.hearts}</span>
        </div>
        <p class="small-note">${s.regionVisits} Region visits · ${s.frontierVisits} Frontier visits · ${s.pastCycles} past cycle(s) · ${s.customRegions} custom Region(s)${s.latestVisit ? ` · Latest: ${new Date(s.latestVisit).toLocaleDateString()}` : ''}</p>
        ${button('export', 'Download current save first', 'btn sm wide')}
        <label class="checkline">
          <input type="checkbox" id="restore-confirm" ${restoreState.confirmed ? 'checked' : ''}>
          <span>I understand this replaces my current browser save.</span>
        </label>
        <div class="actions wrap">
          ${button('restoreapply', 'Confirm Restore', `btn gold ${restoreState.confirmed ? '' : ''}`)}
          ${button('restoreclear', 'Cancel', 'btn')}
        </div>
      </section>
    `;
  }

  return `
    <div class="line card wrap">
      <span><strong>${visits}</strong> visits</span>
      <span><strong>${visits * 100}</strong> XP</span>
      <span>♥ ${db.hearts}</span>
      <span>${fStamps.length} stamps</span>
      <span>${(db.stickers || []).length}/${STICKERS.length} stickers</span>
    </div>
    <div class="trainer-actions journal-story-actions">
      ${button('campaign', 'Story Campaign', 'btn gold')}
      ${button('customize', 'Appearance &amp; Rival', 'btn')}
    </div>
    ${(db.stickers || []).length ? `
      <section class="card">
        <h3>Journal Stickers</h3>
        <div class="sticker-grid">
          ${STICKERS.filter(st => db.stickers.includes(st.id)).map(st =>
            `<span class="sticker-chip earned" title="${esc(st.desc)}">★ ${esc(st.name)}</span>`
          ).join('')}
        </div>
      </section>
    ` : ''}
    ${appStatusCard}
    ${restoreSection}
    ${renderResetSection()}
    ${fLogs.length ? `
      <section class="card">
        <h3>Wild Frontier Expeditions (${fLogs.length})</h3>
        ${fLogs.slice().reverse().slice(0, 12).map((fl, revIdx) => {
          const idx = fLogs.length - 1 - revIdx;
          return `<div class="line lift">
            <span>${esc(fl.title)} · ${esc(fl.stamp)}</span>
            ${button(`frecord:${idx}`, `${fl.short ? 'Short' : 'Full'} · ${totalSets(fl)} ${totalSets(fl) === 1 ? 'set' : 'sets'}`, 'link')}
          </div>`;
        }).join('')}
      </section>
    ` : ''}
    <h3>${esc(region.regionName)}</h3>
    ${region.weeks.map((t, w) => `
      <section class="card">
        <h3>${periodLabel(db.start, w)} · ${dayOffset(db.start, w * 7).getFullYear()}</h3>
        ${t.sessions.map(s => {
          const id = w + s.id;
          const v = db.logs[id];
          return `<div class="line lift">
            <span>${esc(s.id)} · ${esc(s.name)}</span>
            ${v ? button(`record:${id}`, `${v.short ? 'Short' : 'Full'} · ${totalSets(v)} ${totalSets(v) === 1 ? 'set' : 'sets'}`, 'link')
              : db.drafts[id] ? button(`log:${id}`, 'Resume', 'link')
              : `<span>${s.optional ? 'Optional' : 'Not logged'}</span>`}
          </div>`;
        }).join('')}
        <label>${esc(t.reflection)}
          <input data-ref="${w}" value="${esc(db.refs[w])}" maxlength="180">
        </label>
      </section>
    `).join('')}
  `;
}
