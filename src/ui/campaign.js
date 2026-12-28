import {
  CHAPTERS, GUILD_TITLES, INTRO_LINES, PROFESSOR, RIVAL_NAMES, RIVAL_TYPES, STARTERS, TRAINER_ACCENTS, TRAINER_STYLES
} from '../data/campaign.js';
import { SPECIES, TYPE_META } from '../data/creatures.js';
import { getCampaign, getEncounterStats } from '../state/campaign.js';
import { button, esc, tool } from './kit.js';

const HEADWEAR = {
  cap: 'M4 2h8v2h2v2H3V4h1z',
  band: 'M3 5h10v2H3z',
  tuft: 'M4 4V2h2V1h2v2h2V2h2v4H4z'
};

export function renderTrainerAvatar(trainer, style = trainer.style) {
  return `<svg class="creator-avatar" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true"
      style="--avatar-accent:${TRAINER_ACCENTS[trainer.accent].color}">
    <path fill="#172738" d="M4 2h8v2h2v6h-2v1h2v5H2v-5h2v-1H3V4h1z"/>
    <path fill="#e8b88e" d="M4 5h8v4h-1v1H5V9H4z"/>
    <path fill="#172738" d="M5 7h1v2H5zm5 0h1v2h-1z"/>
    <path fill="#fff0cb" d="M4 11h8v2h1v2H3v-2h1z"/>
    <path fill="var(--avatar-accent)" d="${HEADWEAR[style]} M7 11h2v4H7z"/>
  </svg>`;
}

function renderOptions(options, selected) {
  return Object.entries(options).map(([id, label]) =>
    `<option value="${id}"${id === selected ? ' selected' : ''}>${esc(label)}</option>`).join('');
}

function trainerFields(trainer, { includeName = true } = {}) {
  return `
    ${includeName ? `<label for="creator-trainer-name">Trainer name</label>
    <input id="creator-trainer-name" name="trainerName" maxlength="24" value="${esc(trainer.name)}" autocomplete="off" required>` : ''}
    <fieldset class="creator-fieldset">
      <legend>Trainer style</legend>
      <div class="creator-style-grid">
        ${Object.entries(TRAINER_STYLES).map(([id, item]) => `
          <label class="creator-choice">
            <input type="radio" name="style" value="${id}" ${trainer.style === id ? 'checked' : ''}>
            <span class="creator-style-sprite">${renderTrainerAvatar(trainer, id)}</span><span>${item.label}</span>
          </label>`).join('')}
      </div>
    </fieldset>
    <div class="creator-selects">
      <div><label for="creator-accent">Accent color</label>
      <select id="creator-accent" name="accent">${renderOptions(Object.fromEntries(
        Object.entries(TRAINER_ACCENTS).map(([id, item]) => [id, item.label])
      ), trainer.accent)}</select></div>
      <div><label for="creator-title">Guild title</label>
      <select id="creator-title" name="title">${renderOptions(GUILD_TITLES, trainer.title)}</select></div>
    </div>`;
}

function rivalFields(rival) {
  return `
    <label for="creator-rival-name">Rival name</label>
    <input id="creator-rival-name" name="rivalName" maxlength="24" value="${esc(rival.name)}" autocomplete="off" required>
    <div class="creator-name-chips" role="group" aria-label="Suggested rival names">
      ${RIVAL_NAMES.map(name => button(`rivalname:${name}`, name, 'chip')).join('')}
    </div>
    <fieldset class="creator-fieldset">
      <legend>Rival archetype</legend>
      <div class="creator-rival-options">
        ${Object.entries(RIVAL_TYPES).map(([id, item]) => `
          <label class="creator-choice">
            <input type="radio" name="archetype" value="${id}" ${rival.archetype === id ? 'checked' : ''}>
            <span><strong>${item.label}</strong><small>${item.description}</small></span>
          </label>`).join('')}
      </div>
    </fieldset>`;
}

function starterFields(selected, nickname = '') {
  return `<fieldset class="creator-fieldset">
    <legend class="sr-only">Starter Liftling</legend>
    <div class="creator-starters">
      ${STARTERS.map(({ speciesId, role, flavor }, idx) => {
        const species = SPECIES[speciesId];
        const theme = TYPE_META[species.types[0]];
        const stats = species.baseStats;
        return `<label class="creator-choice starter-choice" style="--starter-tint:${theme.bg}">
          <input type="radio" name="pet" value="${idx}" ${selected === idx ? 'checked' : ''} required>
          <img src="${esc(species.sprite)}" alt="" draggable="false">
          <span class="starter-profile"><strong>${species.name}</strong><small>${role}</small>
          <span>${flavor}</span>
          <span class="starter-stats" aria-label="Base stats">HP ${stats.hp} · ATK ${stats.atk} · DEF ${stats.def} · SPD ${stats.spe}</span></span>
        </label>`;
      }).join('')}
    </div>
  </fieldset><label for="partner-nickname">Partner nickname</label>
    <input id="partner-nickname" name="nickname" maxlength="18" value="${esc(nickname)}" placeholder="Optional nickname (defaults to species name)">`;
}

export function renderIntro({ step, line, trainer, rival, pet, nickname, existingStarter, starterOnly = false }) {
  const title = { welcome: 'Welcome to Grove Camp', trainer: 'Create your Trainer', rival: 'Create your Rival', starter: 'Choose your starter' }[step];
  const stage = { trainer: 1, rival: 2, starter: 3 }[step];
  const submit = step === 'rival' && existingStarter != null || step === 'starter' ? 'Enter Grove Camp' : 'Continue';
  return `<main class="creator-shell" aria-labelledby="creator-heading">
    <section class="panel creator-panel ${step === 'welcome' ? 'creator-welcome' : ''}">
      <div class="creator-heading">
        ${step !== 'welcome' && !starterOnly ? tool('introback', 'Back', 'back') : ''}
        <div>
          ${step === 'welcome' ? '<span class="creator-kicker">The Liftlings Guild</span>'
    : !starterOnly ? `<span class="creator-kicker">Guild enrollment · ${stage} of ${existingStarter == null ? 3 : 2}</span>` : ''}
          <h1 id="creator-heading" tabindex="-1">${title}</h1>
        </div>
      </div>
      ${step === 'welcome' ? `
        <div class="creator-dialogue">
          ${renderTrainerAvatar({ style: 'band', accent: 'plum' })}
          <div><span class="dlg-nameplate">${PROFESSOR}</span>
          <p id="intro-dialogue-line" data-intro-line>${esc(INTRO_LINES[line])}</p></div>
        </div>
        <div class="actions wrap creator-controls">
          <span class="small-note" aria-label="Line ${line + 1} of ${INTRO_LINES.length}">${line + 1}/${INTRO_LINES.length}</span>
          ${button('introskip', 'Skip intro', 'btn sm')}
          <button type="button" class="btn gold sm" data-act="intronext" aria-describedby="intro-dialogue-line">
            ${line === INTRO_LINES.length - 1 ? 'Create Trainer' : 'Continue ▸'}
          </button>
        </div>` : `
        <form class="creator-form" data-creator-form="${step}">
          ${step === 'trainer' ? trainerFields(trainer) : step === 'rival' ? rivalFields(rival) : starterFields(pet, nickname)}
          <p class="warn" data-creator-error role="alert" hidden></p>
          <button type="submit" class="btn gold wide">${submit}</button>
        </form>`}
    </section>
  </main>`;
}

export function renderCustomization(db) {
  return `<form class="creator-form" data-creator-form="customize">
    <section class="card"><h3>Trainer</h3>${trainerFields(db.trainer, { includeName: false })}</section>
    <section class="card"><h3>Rival</h3>${rivalFields(db.rival)}</section>
    <p class="warn" data-creator-error role="alert" hidden></p>
    <button type="submit" class="btn gold wide">Save Style &amp; Rival</button>
  </form>`;
}

function speaker(key, rival) {
  return key === 'rival' ? rival.name : key === 'captain' ? 'Captain Ilex' : PROFESSOR;
}

function scene(name, text) {
  return `<blockquote class="story-dialogue"><strong>${esc(name)}</strong><p>${esc(text)}</p></blockquote>`;
}

export function renderQuest(db, campaign = getCampaign(db)) {
  if (!campaign.chapter) return button('campaign', 'Guild Champion · Story Log', 'quest-banner');
  return button('campaign', `<span><strong>Current Quest · ${esc(campaign.chapter.title)}</strong>
    <small>${esc(campaign.ready ? campaign.chapter.milestone : campaign.paths[0].label)}</small></span><span aria-hidden="true">▸</span>`, 'quest-banner');
}

export function renderCampaign(db) {
  const { chapter, number, ready, paths, earned, xp, stamps } = getCampaign(db);
  return `
    <section class="card story-chapter">
      ${chapter ? `
        <div class="creator-kicker">Chapter ${number} of ${CHAPTERS.length}</div>
        <h3>${esc(chapter.title)}</h3>
        ${scene(speaker(chapter.openingSpeaker, db.rival), chapter.opening)}
        <div class="story-objectives">
          ${paths.map((path, idx) => `
            ${idx ? '<span class="small-note">or</span>' : ''}
            <div class="story-objective">
              <label for="story-path-${idx}">${esc(path.label)}</label>
              <span class="bit">${Math.min(path.goal, path.value)}/${path.goal}</span>
              <progress id="story-path-${idx}" value="${Math.min(path.goal, path.value)}" max="${path.goal}"></progress>
            </div>`).join('')}
        </div>
        <div class="story-milestone">
          <span class="creator-kicker">${ready ? 'Milestone ready' : 'Next milestone'}</span>
          <p>${esc(chapter.milestone)}</p>
          ${ready ? button(`encounter:${chapter.id}`, 'Meet at the milestone', 'btn gold wide') : ''}
        </div>` : `
        <span class="creator-kicker">Campaign complete</span>
        <h3>Guild Champion</h3>
        <p>Champion’s Lantern is lit at Grove Camp.</p>`}
    </section>
    <section class="card story-badges">
      <h3>Story Badges <span class="pill">${earned.length}/${CHAPTERS.length}</span></h3>
      ${earned.length ? `<ul>${earned.map(item => `<li class="pill match">◆ ${esc(item.badge)}</li>`).join('')}</ul>`
    : '<p class="small-note">Earn a badge at each chapter milestone.</p>'}
      <p class="small-note">${xp} Guild XP · ${stamps} Guild ${stamps === 1 ? 'Stamp' : 'Stamps'}</p>
    </section>
    <details class="card story-log">
      <summary>Story Log</summary>
      ${[...earned, ...(chapter ? [chapter] : [])].map(item => `<details>
        <summary>${esc(item.title)}</summary>
        ${scene(speaker(item.openingSpeaker, db.rival), item.opening)}
        ${db.story.claimed[item.id] || item === chapter && ready
    ? button(`encounter:${item.id}`, 'Re-read milestone', 'btn sm wide') : ''}
      </details>`).join('')}
    </details>`;
}

export function renderEncounter(db, chapter, received = false) {
  const rival = RIVAL_TYPES[db.rival.archetype];
  const stats = getEncounterStats(db, chapter);
  const earned = Boolean(db.story.claimed[chapter.id]);
  return `
    <section class="card story-chapter">
      ${received ? '<span class="creator-kicker" role="status">Chapter complete</span>' : ''}
      <h3>${esc(chapter.milestone)}</h3>
      ${scene(speaker(chapter.encounterSpeaker, db.rival), chapter.encounter)}
      ${chapter.id === 'steady-trail' ? scene(db.rival.name, rival.lesson) : ''}
    </section>
    <section class="card story-comparison">
      <h3>Training journals</h3>
      <p class="small-note">${stats.days ? 'Your last 7-day training block' : 'Your logged visits'} and ${esc(db.rival.name)}’s chapter benchmark.</p>
      <table>
        <thead><tr><th scope="col">Training</th><th scope="col">You</th><th scope="col">${esc(db.rival.name)}</th></tr></thead>
        <tbody>
          <tr><th scope="row">Visits</th><td>${stats.visits}</td><td>${stats.rivalVisits}</td></tr>
          <tr><th scope="row">Working sets</th><td>${stats.sets}</td><td>${stats.rivalSets}</td></tr>
        </tbody>
      </table>
    </section>
    <section class="card story-rewards">
      <h3>${earned ? 'Badge earned' : 'Chapter rewards'}</h3>
      <p><strong>◆ ${esc(chapter.badge)}</strong> · +${chapter.xp} Guild XP · +${chapter.stamps} Guild ${chapter.stamps === 1 ? 'Stamp' : 'Stamps'}</p>
    </section>
    ${earned ? button('campaign', 'Return to Story Campaign', 'btn gold wide')
    : button(`claimchapter:${chapter.id}`, 'Claim chapter rewards', 'btn gold wide')}`;
}
