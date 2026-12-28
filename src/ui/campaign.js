import { wardrobe } from '../state/wardrobe.js';
import { editor, tabs } from './wardrobe.js';
import {
  CHAPTERS, GUILD_TITLES, INTRO_LINES, PROFESSOR, RIVAL_NAMES, RIVAL_TYPES, STARTERS
} from '../data/campaign.js';
import { SPECIES, TYPE_META } from '../data/creatures.js';
import { getCampaign, getEncounterStats } from '../state/campaign.js';
import { button, esc, npcAvatar, tool } from './kit.js';

function renderOptions(options, selected) {
  return Object.entries(options).map(([id, label]) =>
    `<option value="${id}"${id === selected ? ' selected' : ''}>${esc(label)}</option>`).join('');
}

function trainerFields(trainer, { includeName = true, locks } = {}) {
  return editor(trainer, `
    ${includeName ? `<label for="creator-trainer-name">Trainer name</label>
    <input id="creator-trainer-name" name="trainerName" maxlength="24" value="${esc(trainer.name)}" autocomplete="off" required>` : ''}
    <div><label for="creator-title">Guild title</label>
    <div class="identity-choice"><select id="creator-title" name="title">${renderOptions(GUILD_TITLES, trainer.title)}</select>
      <span aria-hidden="true">${esc(GUILD_TITLES[trainer.title])}</span></div></div>`, locks);
}

function rivalFields(rival) {
  return editor(rival, `
    <label for="creator-rival-name">Rival name</label>
    <input id="creator-rival-name" name="rivalName" maxlength="24" value="${esc(rival.name)}" autocomplete="off" required>
    <div class="creator-name-chips" role="group" aria-label="Suggested rival names">
      ${RIVAL_NAMES.map(name => button(`rivalname:${name}`, name, 'chip')).join('')}
    </div>
    <label for="rival-archetype">Archetype</label>
    <div class="identity-choice"><select name="archetype" id="rival-archetype">${renderOptions(Object.fromEntries(
      Object.entries(RIVAL_TYPES).map(([id, type]) => [id, type.label])), rival.archetype)}</select><span aria-hidden="true">${esc(RIVAL_TYPES[rival.archetype].label)}</span></div>`);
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
          ${npcAvatar('professor')}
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
    ${tabs({ trainer: 'Trainer', rival: 'Rival' }, 'trainer')}
    <button type="submit" class="btn gold" aria-label="Save Appearance and Rival">Save</button>
    <section data-pane="trainer">${trainerFields(db.trainer, { includeName: false, locks: wardrobe(db).locks })}</section>
    <section data-pane="rival" hidden>${rivalFields(db.rival)}</section>
    <p class="warn" data-creator-error role="alert" hidden></p>
  </form>`;
}

function speaker(key, rival) {
  return key === 'rival' ? rival.name : key === 'captain' ? 'Captain Ilex' : PROFESSOR;
}

function scene(role, rival, text) {
  return `<blockquote class="story-dialogue">${npcAvatar(role, rival)}
    <div><strong>${esc(speaker(role, rival))}</strong><p>${esc(text)}</p></div></blockquote>`;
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
        ${scene(chapter.openingSpeaker, db.rival, chapter.opening)}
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
      <p class="small-note">${xp} Guild XP · ${stamps} Guild ${stamps === 1 ? 'Stamp' : 'Stamps'} earned</p>
    </section>
    <details class="card story-log">
      <summary>Story Log</summary>
      ${[...earned, ...(chapter ? [chapter] : [])].map(item => `<details>
        <summary>${esc(item.title)}</summary>
        ${scene(item.openingSpeaker, db.rival, item.opening)}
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
      ${scene(chapter.encounterSpeaker, db.rival, chapter.encounter)}
      ${chapter.id === 'steady-trail' ? scene('rival', db.rival, rival.lesson) : ''}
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
