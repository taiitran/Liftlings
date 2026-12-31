import {
  decodeFitathlonRules, encodeFitathlonRules, FITATHLON_EVENTS, FITATHLON_FORMATS, FITATHLON_HOURS,
  FITATHLON_WINDOWS, fitathlonEnded, fitathlonParticipant, fitathlonStartReason, normalizeFitathlonRules, scoreFitathlon
} from '../training/fitathlon.js';
import { POWER_FORMATS, POWER_LIFTS, VOLUME_EQUIPMENT } from '../training/fitathlonCourses.js';
import { DOTS_DIVISIONS } from '../training/weighIn.js';
import { filterChatMessage } from '../net/chatFilter.js';
import { SPECIES, TYPE_META } from '../data/creatures.js';
import { drawGoldCrown, renderGoldCrown } from '../world/goldCrown.js';
import { formatVolume, localDateKey } from '../training/workoutLog.js';
import {
  currentCrownStreak, FITATHLON_TROPHIES, fitathlonHallLeader, fitathlonShopStatus, fitathlonShopStock
} from '../state/fitathlon.js';
import { GEAR } from '../data/wardrobe.js';
import { renderTrainerAvatar, partnerImage, esc } from './kit.js';

const TITLES = { hub: 'Fitathlon Hub', shop: 'Daily Rotating Prize Shop', trophies: 'Trophy Case' };
const TABS = { active: 'Lobby', rules: 'Create Lobby', history: 'Join & History' };
const EVENTS_SHORT = { power: 'Power', volume: 'Volume', stamina: 'Cardio' };
const LEAGUES = { open: 'Open Weight', dots: 'DOTS-Scaled' };
const MODES = { ffa: 'Free-for-All', teams: 'Team vs. Team' };
const number = value => value.toLocaleString(undefined, { maximumFractionDigits: 1 });
const button = (action, label, { primary = false, disabled = false } = {}) =>
  `<button type="button" data-ft="${esc(action)}"${primary ? ' class="ft-primary"' : ''}${disabled ? ' disabled' : ''}>${esc(label)}</button>`;

function formatName(rules) {
  if (rules.format !== 'group') return FITATHLON_FORMATS[rules.format];
  return rules.mode === 'teams' ? `${rules.size / 2}v${rules.size / 2}` : `${rules.size} players`;
}

function summary(rules) {
  const events = rules.events.length === 3 ? 'Tri-Event Cup' : FITATHLON_EVENTS[rules.events[0]] || 'Retired course';
  const volume = rules.events.includes('volume') ? [LEAGUES[rules.scoring], VOLUME_EQUIPMENT[rules.volumeEquipment]] : [];
  const power = rules.events.includes('power') ? [POWER_FORMATS[rules.powerFormat],
    rules.powerFormat === 'single' ? POWER_LIFTS[rules.singleLift].name : ''] : [];
  return [events, formatName(rules), MODES[rules.mode], FITATHLON_WINDOWS[rules.window], ...power, ...volume].filter(Boolean).join(' · ');
}

export function fitathlonCountdown(endsAt, now = Date.now()) {
  const seconds = Math.max(0, Math.ceil((endsAt - now) / 1000));
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(unit => String(unit).padStart(2, '0')).join(':');
}

export function renderFitathlonInspector(player, now = Date.now()) {
  return `<section class="ft-inspector">
    <div class="ft-line"><h3>Trainer Card</h3>${button('back-inspector', 'Back to lobby')}</div>
    <div class="ft-profile">${renderTrainerAvatar(player)} <h4>${esc(player.name)}</h4>
      ${player.crownUntil > now ? renderGoldCrown().replace(' hidden', '').replace('data-daily-crown', 'data-ft-crown') : ''}</div>
    <dl class="ft-stat-grid">${Object.entries({
      'Fitathlon wins': player.wins, 'Crown streak': player.streak, 'Certificates': `${player.certificates}/8`,
      'DOTS division': DOTS_DIVISIONS[player.dotsDivision]
    }).map(([label, value]) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>
    <h3>Story Mode Party</h3>
    ${player.party.length ? `<ul class="ft-party">${player.party.map(pet => {
      const species = SPECIES[pet.speciesId];
      const name = pet.name || species.name;
      return `<li>${partnerImage(pet, name)}<div><strong>${esc(name)}</strong>
        <p>Lv. ${pet.level} · ${species.types.map(type => esc(TYPE_META[type]?.label || type)).join(' / ')}</p></div></li>`;
    }).join('')}</ul>` : '<p>No Liftlings in the party yet.</p>'}
  </section>`;
}

function renderChat(lobby, messageInput) {
  const players = new Map(lobby.participants.map(player => [player.id, player]));
  return `<section class="ft-chat"><h3>Lobby Chat</h3>
    <ol class="ft-chat-log" aria-label="Lobby messages">${lobby.messages.map(message => {
      const player = players.get(message.senderId);
      return message.system ? `<li class="ft-chat-system">${esc(message.text)}</li>`
        : `<li>${player ? renderTrainerAvatar(player) : ''}<div><strong>${esc(player?.name || 'Trainer')}</strong>
          <p>${esc(message.text)}</p></div></li>`;
     }).join('')}</ol>
    <form data-ft-form="chat"><label class="sr-only" for="ft-chat-message">Chat message</label>
      <input id="ft-chat-message" name="message" value="${esc(messageInput)}" maxlength="240" required autocomplete="off"
        placeholder="Message the lobby">
      <button type="submit">Send</button>
    </form>
  </section>`;
}

function participantCard(player, lobby) {
  const waiting = lobby.status === 'waiting';
  const detail = waiting ? (player.ready ? 'Ready' : 'Getting ready') : (player.lockedAt ? 'Session locked' : '');
  return `<button type="button" class="ft-player" data-ft="inspect:${player.id}">
    ${renderTrainerAvatar(player)}<span><strong>${esc(player.name)}${player.id === lobby.selfId ? ' (you)' : ''}</strong>
    ${player.id === lobby.leaderId ? '<small class="ft-leader">Lobby Leader</small>' : ''}
    <small>${player.contributing ? 'Workout logged' : 'No workout logged'}${detail ? ' · ' + detail : ''}</small></span>
  </button>`;
}

function renderStandings(db, now, { filter, messageInput, connection, allowDev, confirmingLeave, confirmingStart }) {
  const { activeLobby } = db.fitathlon;
  if (!activeLobby) return `<section class="ft-empty">
    <h3>No active lobby</h3><p>Choose a course, scoring window, and match format to start.</p>
    ${button('tab:rules', 'Create New Lobby', { primary: true })} ${button('tab:history', 'Join by Code')}
  </section>`;
  const waiting = activeLobby.status === 'waiting';
  const lobby = waiting && !activeLobby.remote ? {
    ...activeLobby, participants: activeLobby.participants.map(player => player.id === activeLobby.selfId
      ? { ...player, ...fitathlonParticipant(db, player.id) } : player)
  } : activeLobby;
  const { rules } = lobby;
  const scores = scoreFitathlon(db, lobby, now);
  const self = scores.players.find(player => player.id === lobby.selfId);
  const tri = rules.events.length === 3;
  const course = tri && filter !== 'overall' ? filter : null;
  const standings = course ? [...scores.standings].sort((a, b) => b.values[course] - a.values[course]) : scores.standings;
  const blocked = waiting ? fitathlonStartReason(lobby, true, allowDev) : '';
  const unready = lobby.participants.some(player => !player.ready);
  const lobbyCode = lobby.remote ? `<div class="ft-actions"><span>Lobby Code <strong class="ft-code">${esc(lobby.code)}</strong></span> ${button('copy-lobby', 'Copy lobby code')}</div>` : '';
  const connectionNote = !connection.client ? connection.reason : !lobby.remote ? 'Create a new lobby while signed in to share a lobby code.' : '';
  return `<div class="ft-line ft-lobby-info">
    <div><h3>${waiting ? 'Waiting Room' : 'Active Lobby'}</h3>
      <p>${esc(summary(rules))}</p>
      ${lobbyCode}</div>
    <div class="ft-actions">${button('copy', 'Copy ruleset code')}
      ${lobby.isPlayerLeader ? button('edit', 'Edit rules', { disabled: !waiting }) : '<p>Only the Lobby Leader can edit rules.</p>'}
    </div>
  </div>
  ${!waiting ? `<div class="ft-line ft-countdown"><span>${FITATHLON_WINDOWS[rules.window]} time remaining</span>
    <strong data-ft-countdown>${fitathlonCountdown(lobby.endsAt, now)}</strong></div>` : ''}
  ${tri && !waiting ? `<div class="ft-segmented" role="group" aria-label="Leaderboard course">
    ${Object.entries({ overall: 'Overall', ...EVENTS_SHORT }).map(([id, label]) =>
      `<button type="button" data-ft="filter:${id}" aria-pressed="${filter === id}">${label}</button>`).join('')}</div>` : ''}
  <ol class="ft-standings" aria-label="Live standings">${standings.map(row => {
    const value = course ? row.values[course] : row.score;
    const rank = course ? 1 + standings.filter(other => other.values[course] > value).length : row.rank;
    const tied = course ? standings.some(other => other.id !== row.id && other.values[course] === value) : row.tied;
    return `<li class="ft-standing${row.id === scores.self.id ? ' ft-self' : ''}">
      <span class="ft-place">${waiting ? '' : (tied ? '=' : '') + rank}</span>
      <div class="ft-contestant">${row.members.length > 1 ? `<h4>Team ${esc(row.name)}</h4>` : ''}<ul>
        ${row.members.map(member => `<li>${participantCard(member, lobby)}</li>`).join('')}</ul></div>
      <div class="ft-score"><strong>${number(value)} pts</strong>${tri && !waiting && !course ?
        `<small>${rules.events.map(event => `${EVENTS_SHORT[event]} ${row.eventPoints[event]}`).join(' · ')}
          ${row.bonus ? ` · +${row.bonus} All-Rounder` : ''}</small>` : ''}</div>
    </li>`;
  }).join('')}</ol>
  <div class="ft-line ft-lobby-actions">
    <div>${connectionNote ? `<p>${esc(connectionNote)}</p>` : ''}
      ${waiting && lobby.isPlayerLeader ? `<p>${esc(blocked || (unready ? 'Confirm everyone is in to start before all players are ready.' : 'Everyone is ready.'))}</p>` : ''}</div>
    <div class="ft-actions">${button('leave', confirmingLeave ? 'Confirm leave lobby' : 'Leave lobby')}
      ${waiting ? `<button type="button" data-ft="ready" aria-pressed="${self.ready}">${self.ready ? 'Ready ✓' : 'Ready'}</button>` : button('workout', 'Log workout', {
        disabled: Boolean(self.lockedAt) || now >= lobby.endsAt || lobby.status === 'finished'
      })}
      ${waiting && lobby.isPlayerLeader ? button('start', confirmingStart ? 'Confirm Start Match' : 'Start Match', { primary: true, disabled: Boolean(blocked) }) : ''}
      ${!waiting && lobby.rules.window === 'session' ? button('lock', self.lockedAt ? 'Session Locked' : 'Lock In Session', {
        primary: true, disabled: Boolean(self.lockedAt) || now >= lobby.endsAt || lobby.status === 'finished'
      }) : ''}</div>
  </div>${renderChat(lobby, messageInput)}`;
}

function options(values, selected) {
  return Object.entries(values).map(([value, name]) => `<option value="${esc(value)}"${String(selected) === value ? ' selected' : ''}>${esc(name)}</option>`).join('');
}

function renderRules(draft, active, editing) {
  if (active && !editing) return '<p>Leave your current lobby before creating another.</p>' + button('tab:active', 'Back to lobby');
  const { format, mode, size, window, scoring, events, powerFormat, singleLift, volumeEquipment } = draft;
  const tri = events.length === 3;
  const sizes = Object.fromEntries((mode === 'teams' ? [4, 6, 8] : [2, 3, 4, 5, 6, 7, 8]).map(seats =>
    [seats, mode === 'teams' ? `${seats / 2}v${seats / 2}` : `${seats} players`]));
  return `<form data-ft-form="rules" class="ft-form">
    <div class="ft-fields">
      <label>Format<select name="format">${options(FITATHLON_FORMATS, format)}</select></label>
      <label>Match type<select name="mode">${options(format === 'duel' ? { ffa: MODES.ffa } : MODES, mode)}</select></label>
      ${format === 'group' ? `<label>Group size<select name="size">${options(sizes, size)}</select></label>` : ''}
      <label>Time window<select name="window">${options(Object.fromEntries(Object.entries(FITATHLON_WINDOWS).map(
        ([id, label]) => [id, `${label} (${FITATHLON_HOURS[id]} hours)`])), window)}</select></label>
    </div>
    <fieldset><legend>Courses</legend>
      <div class="ft-segmented" role="group" aria-label="Event format">
        <button type="button" data-ft="count:single" aria-pressed="${!tri}">Single Event</button>
        <button type="button" data-ft="count:tri" aria-pressed="${tri}">Tri-Event Cup</button>
      </div>
      ${tri ? '<p>Power, Volume, and Cardio. Placement points are 100 / 80 / 65 / 50 / 40 / 30 / 20 / 10. Log all three for 25 bonus points.</p>'
        : `<div class="ft-courses">${Object.entries(FITATHLON_EVENTS).map(([id, name]) => `<label>
          <input type="radio" name="events" value="${id}"${events.includes(id) ? ' checked' : ''}><span>${esc(name)}</span>
        </label>`).join('')}</div>`}
      <div class="ft-fields">
        ${events.includes('power') ? `<label>Power Format<select name="powerFormat">${options(POWER_FORMATS, powerFormat)}</select></label>
          ${powerFormat === 'single' ? `<label>Preset lift<select name="singleLift">${options(Object.fromEntries(Object.entries(POWER_LIFTS)
            .map(([id, lift]) => [id, lift.name])), singleLift)}</select></label>` : ''}` : ''}
        ${events.includes('volume') ? `<label>Volume Equipment<select name="volumeEquipment">${options(VOLUME_EQUIPMENT, volumeEquipment)}</select></label>
          <label>Volume Scoring<select name="scoring">${options(LEAGUES, scoring)}</select></label>` : ''}
      </div>
    </fieldset>
    ${events.includes('power') ? '<p>Power uses each trainer’s DOTS weigh-in and the best eligible set for each selected lift.</p>' : ''}
    <div class="ft-actions">
      ${editing ? button('cancel-edit', 'Cancel') : ''} ${button('copy-draft', 'Copy ruleset code')}
      <button type="submit" class="ft-primary">${editing ? 'Save rules' : 'Create lobby'}</button>
    </div>
  </form>`;
}

function renderHistory(fitathlon, codeInput, connection) {
  const history = [...fitathlon.matchHistory].reverse();
  return `<form data-ft-form="join" class="ft-form ft-join">
    <div class="ft-line"><label>Lobby code<input name="code" value="${esc(codeInput)}" placeholder="FT-…" required maxlength="20" autocomplete="off" spellcheck="false"></label>
      <button type="submit" class="ft-primary"${fitathlon.activeLobby || !connection.client ? ' disabled' : ''}>Join by Code</button>
    </div>
    <p>${esc(fitathlon.activeLobby ? 'Leave your current lobby before joining another.' : connection.reason || 'Enter the Lobby Code shared by the Lobby Leader. A ruleset code can be pasted to import its settings.')}</p>
  </form>
  <h3>Match history</h3>
  ${history.length ? `<ol class="ft-history">${history.map(match => `<li>
    <div><strong>${match.qa ? 'QA winning day' : esc(summary(decodeFitathlonRules(match.code)))}</strong>
      <small>${esc(match.date)} · ${match.tied ? 'Tied at ' : 'Place '}${match.rank}${match.winner ? ' · Winner: ' + esc(match.winner) : ''}</small></div>
    <strong>+${number(match.points)} FP</strong>
  </li>`).join('')}</ol>` : '<p>No settled matches yet.</p>'}`;
}

function renderPrizeShop(db, now) {
  const count = new Date(now).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
  const stock = fitathlonShopStock(now);
  const featured = stock.pop();
  return `<div class="ft-line"><h3>${esc(count)}’s stock</h3><p>New stock at local midnight</p></div>
    <div class="ft-prizes">${[featured, ...stock].map(item => {
      const status = fitathlonShopStatus(db.fitathlon, item, now);
      const gear = item.gear;
      const slot = GEAR[gear]?.slot;
      const avatar = gear ? renderTrainerAvatar({ ...db.trainer, appearance: { ...db.trainer.appearance,
        equipped: { ...db.trainer.appearance.equipped, [slot]: gear } } }) : '';
      return `<article class="ft-prize${item.featured ? ' ft-featured' : ''}">
        ${avatar}<div class="ft-prize-copy">${item.featured ? '<small>Featured · Wardrobe</small>' : ''}
        <h4>${esc(item.name)}</h4><p>${esc(item.description || 'Permanent Wardrobe unlock.')}</p></div>
        ${button('buy:' + item.id, status || `Buy · ${item.cost} FP`, { disabled: Boolean(status), primary: item.featured })}
      </article>`;
    }).join('')}</div>`;
}

function renderTrophyCase(db, profiles, now) {
  const { fitathlon, colosseum } = db;
  const { records } = fitathlon;
  const leader = fitathlonHallLeader(db, profiles, now);
  const time = leader && new Date(leader.until).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  const versus = Object.values(db.versusRecords).reduce((result, record) =>
    ({ wins: result.wins + record.wins, losses: result.losses + record.losses }), { wins: 0, losses: 0 });
  const stats = (entries) => `<dl class="ft-stat-grid">${entries.map(([label, value]) =>
    `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>`;
  return `<section class="ft-champion"><h3>Hall of Champions</h3>
    ${leader ? `<strong>${esc(leader.name)}</strong><p>Crown of the Day expires ${esc(time)}</p>` : '<p>No reigning daily champion.</p>'}
    ${stats([['Current Crown Streak', currentCrownStreak(fitathlon, now)], ['Longest Crown Streak', fitathlon.bestCrownStreak], ['Fitathlon wins', fitathlon.wins]])}
  </section>
  <h3>Fitathlon trophies</h3>
  <ul class="ft-trophy-grid">${Object.entries(FITATHLON_TROPHIES).map(([id, [name, desc]]) => {
    const earned = fitathlon.trophies.includes(id);
    return `<li class="${earned ? 'ft-earned' : ''}"><small>${earned ? 'Earned' : 'Locked'}</small>
      <strong>${esc(name)}</strong><p>${esc(desc)}</p></li>`;
  }).join('')}</ul>
  <h3>Personal records</h3>
  ${stats([['Single-day volume', formatVolume(records.bestDayVolume)], ['Heaviest lift', number(records.bestLiftWeight) + ' lb'],
    ['Single-day cardio', number(records.bestDayCardio) + ' min'], ['Single-day sets', number(records.bestDaySets)]])}
  <h3>Colosseum &amp; Versus</h3>
  ${stats([['Colosseum wins', colosseum.colosseumWins], ['Versus wins / losses', `${Math.max(versus.wins, colosseum.versusWins)} / ${versus.losses}`],
    ['Gauntlet clears', colosseum.gauntletClears], ['Best Gauntlet streak', colosseum.bestStreak + '/5']])}
  ${colosseum.trophyEarned ? '<p>Gauntlet trophy earned.</p>' : ''}`;
}

export function createFitathlonUi({ store, loadProfiles, lobbySync, isDev, openWorkout, onOpen, onClose }) {
  const root = document.createElement('dialog');
  root.id = 'fitathlon-overlay';
  root.setAttribute('aria-labelledby', 'fitathlon-title');
  document.body.appendChild(root);
  let screen = 'hub';
  let tab = 'active';
  let draft;
  let codeInput = '';
  let messageInput = '';
  let filter = 'overall';
  let inspector = null;
  let profiles = [];
  let generation = 0;
  let feedback = '';
  let errorFeedback = false;
  let editing = false;
  let confirmingLeave = false;
  let confirmingStart = false;
  let busy = false;
  let lastLobby;
  let lastLogs;
  let lastPoll = 0;

  function render({ resetScroll = false, focus = null } = {}) {
    const now = Date.now();
    const db = store.getDb();
    const lobby = db.fitathlon.activeLobby;
    lastLobby = lobby;
    lastLogs = db.workoutLogs;
    const before = root.querySelector('.ft-body')?.scrollTop || 0;
    const oldChat = root.querySelector('.ft-chat-log');
    const scrollChat = oldChat && oldChat.scrollHeight - oldChat.clientHeight - oldChat.scrollTop > 10 ? oldChat.scrollTop : null;
    const active = document.activeElement;
    const action = active?.dataset.ft;
    const field = active?.name;
    const value = active?.value;
    const start = active?.selectionStart;
    const end = active?.selectionEnd;
    const player = lobby?.participants.find(member => member.id === inspector);
    const connection = lobbySync.getConnection();
    const body = player ? renderFitathlonInspector(player, now)
      : screen === 'shop' ? renderPrizeShop(db, now) : screen === 'trophies' ? renderTrophyCase(db, profiles, now)
      : tab === 'rules' ? renderRules(draft, lobby, editing && lobby?.status === 'waiting' && lobby.isPlayerLeader)
      : tab === 'history' ? renderHistory(db.fitathlon, codeInput, connection)
      : renderStandings(db, now, { filter, messageInput, connection, allowDev: isDev(), confirmingLeave, confirmingStart });
    root.innerHTML = `<header class="ft-header">
        <h2 id="fitathlon-title">${player ? 'Player Inspector' : TITLES[screen]}</h2><span class="ft-balance">${number(db.fitathlon.points)} FP</span>
        <button type="button" data-ft="close" aria-label="Close ${player ? 'Player Inspector' : TITLES[screen]}">×</button>
      </header>
      ${screen === 'hub' && !player ? `<nav class="ft-tabs" aria-label="Fitathlon views">${Object.entries(TABS).map(([id, name]) =>
        `<button type="button" data-ft="tab:${id}" aria-pressed="${id === tab}">${name}</button>`).join('')}</nav>` : ''}
      <div class="ft-body">${body}</div>
      <p class="ft-status${errorFeedback ? ' ft-error' : ''}" role="status">${esc(feedback)}</p>`;
    root.querySelector('.ft-body').scrollTop = resetScroll ? 0 : before;
    const chat = root.querySelector('.ft-chat-log');
    if (chat) chat.scrollTop = scrollChat ?? chat.scrollHeight;
    const crown = root.querySelector('[data-ft-crown]');
    if (crown) drawGoldCrown(crown.getContext('2d'), 0, 0);
    const target = focus ? root.querySelector(focus)
      : [...root.querySelectorAll('button, select, input')].find(el => action ? el.dataset.ft === action
        : field && el.name === field && (el.type !== 'radio' || el.value === value));
    (target?.disabled ? root.querySelector('[data-ft="close"]') : target)?.focus({ preventScroll: true });
    if (target?.name === field && typeof start === 'number') target.setSelectionRange(start, end);
  }

  async function refreshProfiles() {
    const request = ++generation;
    const live = await loadProfiles();
    if (!root.open || request !== generation) return;
    profiles = live;
    if (screen === 'trophies') render();
  }

  function open(next = 'hub') {
    screen = next;
    tab = 'active';
    draft = store.getDb().fitathlon.activeLobby?.rules || normalizeFitathlonRules();
    codeInput = '';
    messageInput = '';
    filter = 'overall';
    inspector = null;
    feedback = '';
    editing = confirmingLeave = confirmingStart = false;
    onOpen?.();
    render({ resetScroll: true });
    if (!root.open) root.showModal();
    root.querySelector('[data-ft="close"]').focus();
    if (next === 'trophies') refreshProfiles();
  }

  function close({ resume = true } = {}) {
    if (!root.open) return;
    root.close();
    generation++;
    if (resume) onClose?.();
  }

  function showStatus(message, error = false) {
    feedback = message;
    errorFeedback = error;
    const status = root.querySelector('.ft-status');
    status.textContent = message;
    status.classList.toggle('ft-error', error);
  }

  async function copy(code, label) {
    try {
      await navigator.clipboard.writeText(code);
      if (root.open) showStatus('Copied ' + code);
    } catch {
      if (root.open) showStatus(label + ' ' + code);
    }
  }

  function update() {
    if (root.open && (screen !== 'hub' || tab === 'active')) render();
  }

  async function tick() {
    const now = Date.now();
    if (root.open && screen === 'hub' && tab === 'active') {
      const db = store.getDb();
      if (db.fitathlon.activeLobby !== lastLobby || db.workoutLogs !== lastLogs) render();
      const timer = root.querySelector('[data-ft-countdown]');
      if (timer && lastLobby) timer.textContent = fitathlonCountdown(lastLobby.endsAt, now);
    }
    const active = store.getDb().fitathlon.activeLobby;
    if (!active || busy) return;
    if (active.remote && active.status !== 'finished' && now - lastPoll >= 2500) {
      lastPoll = now;
      const { ok, reason } = await lobbySync.act('read');
      if (!ok && root.open && screen === 'hub' && tab === 'active' && root.querySelector('.ft-status').textContent === '') showStatus(reason, true);
    }
    const lobby = store.getDb().fitathlon.activeLobby;
    if (!fitathlonEnded(lobby, now) || (lobby.remote && lobby.status !== 'finished')) return;
    const result = store.finishFitathlon(now);
    if (result.ok && root.open && screen === 'hub') {
      const { match } = result;
      feedback = match.rank === 1 && !match.tied && match.points ? `Champion! Crown of the Day and ${match.points} FP awarded.`
        : `Match settled. ${match.points} podium FP earned.`;
      errorFeedback = false;
      tab = 'history';
      inspector = null;
      render({ resetScroll: true, focus: '[data-ft="tab:history"]' });
    }
  }

  async function lobbyAction(action, options = {}) {
    if (busy) return;
    busy = true;
    const lobby = store.getDb().fitathlon.activeLobby;
    const remote = action === 'join' || lobby?.remote || action === 'create' && Boolean(lobbySync.getConnection().client);
    let result;
    try {
      result = remote ? await lobbySync.act(action, options) : {
        create: () => store.startFitathlon(options.rules),
        leave: () => store.leaveFitathlon(),
        edit: () => store.editFitathlon(options.rules),
        ready: () => store.readyFitathlon(),
        start: () => store.beginFitathlonMatch({ confirm: options.confirm, allowDev: isDev() }),
        lock: () => store.lockFitathlonSession(),
        chat: () => store.sendFitathlonChat(options.message)
      }[action]();
    } finally {
      busy = false;
    }
    if (result === false || result?.ok === false) {
      showStatus(result?.reason || 'Could not apply this lobby change.', true);
      return;
    }
    if (action === 'chat') messageInput = '';
    if (['create', 'join', 'edit', 'leave'].includes(action)) {
      editing = false;
      tab = 'active';
    }
    confirmingLeave = confirmingStart = false;
    showStatus('');
    render({ resetScroll: ['create', 'join', 'edit', 'leave', 'start'].includes(action) });
    if (action === 'lock') tick();
  }

  root.addEventListener('cancel', event => {
    event.preventDefault();
    if (inspector) { inspector = null; render(); }
    else close();
  });
  root.addEventListener('click', event => {
    const act = event.target.closest('[data-ft]')?.dataset.ft;
    if (!act) return;
    const [command, arg] = act.split(':');
    const lobby = store.getDb().fitathlon.activeLobby;
    if (command === 'close') {
      if (inspector) { inspector = null; render(); } else close();
    } else if (command === 'tab') {
      tab = arg;
      confirmingLeave = confirmingStart = false;
      showStatus('');
      render({ resetScroll: true, focus: `[data-ft="tab:${arg}"]` });
    } else if (command === 'edit' && lobby?.status === 'waiting' && lobby.isPlayerLeader) {
      editing = true;
      draft = lobby.rules;
      tab = 'rules';
      render({ resetScroll: true });
    } else if (command === 'cancel-edit') {
      editing = false;
      tab = 'active';
      render({ resetScroll: true });
    } else if (command === 'leave') {
      if (scoreFitathlon(store.getDb())?.contributing && !confirmingLeave) {
        confirmingLeave = true;
        root.querySelector('[data-ft="leave"]').textContent = 'Confirm leave lobby';
        showStatus('Leave this lobby before the result is recorded?');
      } else {
        lobbyAction('leave');
      }
    } else if (command === 'copy' || command === 'copy-draft') {
      copy(encodeFitathlonRules(command === 'copy' ? lobby.rules : draft), 'Ruleset code');
    } else if (command === 'copy-lobby') {
      copy(lobby.code, 'Lobby code');
    } else if (command === 'start') {
      const waitingForReady = lobby.participants.some(player => !player.ready);
      if (waitingForReady && !confirmingStart) {
        confirmingStart = true;
        root.querySelector('[data-ft="start"]').textContent = 'Confirm Start Match';
        showStatus('Confirm that everyone is in. Starting locks the rules and begins the countdown.');
      } else lobbyAction('start', { confirm: confirmingStart });
    } else if (command === 'ready' || command === 'lock') {
      lobbyAction(command);
    } else if (command === 'filter') {
      filter = arg;
      render();
    } else if (command === 'inspect' || command === 'back-inspector') {
      const previous = inspector;
      inspector = arg || null;
      render({ resetScroll: Boolean(arg), focus: arg ? '[data-ft="back-inspector"]' : `[data-ft="inspect:${previous}"]` });
    } else if (command === 'count') {
      draft = normalizeFitathlonRules({ ...draft, events: arg === 'tri' ? Object.keys(FITATHLON_EVENTS) : [draft.events[0]] });
      render();
    } else if (command === 'buy') {
      const result = store.purchaseFitathlonPrize(arg);
      showStatus(result.ok ? `Purchased ${result.item.name}.` : result.reason, !result.ok);
      const next = root.querySelector(`[data-ft="${act}"]`)?.closest('article')?.nextElementSibling?.querySelector('button:not(:disabled)');
      render({ focus: next ? `[data-ft="${next.dataset.ft}"]` : '[data-ft="close"]' });
    } else if (command === 'workout' && lobby?.status === 'active') {
      close({ resume: false });
      openWorkout({ ...lobby.rules, lobbyId: lobby.id });
    }
  });
  root.addEventListener('change', event => {
    if (event.target.form?.dataset.ftForm !== 'rules') return;
    const form = new FormData(event.target.form);
    draft = normalizeFitathlonRules({ ...draft, ...Object.fromEntries(form),
      events: form.has('events') ? form.getAll('events') : draft.events, size: Number(form.get('size') || draft.size) });
    showStatus('');
    render();
  });
  root.addEventListener('input', event => {
    if (event.target.name === 'code') codeInput = event.target.value;
    if (event.target.name === 'message') messageInput = event.target.value;
  });
  root.addEventListener('submit', event => {
    event.preventDefault();
    if (event.target.dataset.ftForm === 'rules') {
      lobbyAction(editing ? 'edit' : 'create', { rules: draft });
    } else if (event.target.dataset.ftForm === 'chat') {
      const filtered = filterChatMessage(messageInput);
      if (!filtered.ok) showStatus(filtered.reason, true);
      else lobbyAction('chat', { message: filtered.text });
    } else {
      const code = codeInput.trim().toUpperCase();
      const rules = decodeFitathlonRules(code);
      if (rules) {
        editing = false;
        draft = normalizeFitathlonRules(rules);
        tab = 'rules';
        render({ resetScroll: true });
      } else if (/^FT-[A-F0-9]{12}$/.test(code)) lobbyAction('join', { code });
      else showStatus('Enter a valid Lobby Code or ruleset code.', true);
    }
  });

  return { open, close, isOpen: () => root.open, element: () => root.open ? root : null, update, tick };
}
