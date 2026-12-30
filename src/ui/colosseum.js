// Phase 6F / 6F.2: Workout-Powered Versus Colosseum Lobby ("Tale of the Tape")
// & Between-Round Reward Picker.
// Renders real Mana Seed Trainer/NPC portraits via renderTrainerAvatar/npcAvatar
// (hydrated by startPortraits(), ZERO ctx.getImageData()).

import {
  GAUNTLET_REWARDS,
  GAUNTLET_TOTAL_ROUNDS,
  getGauntletLadderPreview,
  pickGauntletBoss
} from '../data/colosseum.js';
import { getSpecies, getSpeciesSpriteSrc } from '../data/creatures.js';
import { formatVolume } from '../training/workoutLog.js';
import {
  LEAGUE_MODES,
  compareTrainingPower,
  computePlayerTrainingPower,
  computeTrainingPower,
  normalizeLeagueMode
} from '../training/versusPower.js';
import { esc, npcAvatar, renderTrainerAvatar } from './kit.js';

function renderPortraitForEntry(entry, db) {
  if (!entry) return npcAvatar('master');
  if (entry.portrait === 'rival') {
    const rivalData = entry.appearance
      ? { archetype: entry.archetype || db?.rival?.archetype || 'sprinter', appearance: entry.appearance }
      : db?.rival;
    return npcAvatar('rival', rivalData);
  }
  if (entry.portrait === 'trainer' && entry.appearance) {
    return renderTrainerAvatar({
      style: 'cap',
      accent: 'fern',
      appearance: entry.appearance
    });
  }
  if (entry.portrait === 'captain') return npcAvatar('captain');
  return npcAvatar('master');
}

function renderPlayerPortrait(db) {
  return renderTrainerAvatar({
    style: db?.trainer?.style || 'cap',
    accent: db?.trainer?.accent || 'fern',
    appearance: db?.trainer?.appearance || null
  });
}

function renderSquadSprites(squad = []) {
  return `<div class="col-squad-strip" aria-label="Squad preview">${(squad || []).slice(0, 3).map(item => {
    const spId = typeof item === 'string' ? item : item.speciesId;
    const lv = typeof item === 'object' && item.level ? item.level : null;
    const sp = getSpecies(spId);
    const src = getSpeciesSpriteSrc(sp.id);
    return `<span class="col-sq-chip" title="${esc(sp.name)}${lv ? ` Lv.${lv}` : ''}">
      <img src="${esc(src)}" alt="${esc(sp.name)}" draggable="false">
      ${lv ? `<small>${lv}</small>` : ''}
    </span>`;
  }).join('')}</div>`;
}

function getPlayerSquadPreview(db = {}, playerLevel = 1) {
  const roster = Array.isArray(db?.roster) ? db.roster : [];
  const party = Array.isArray(db?.party) ? db.party.slice(0, 3) : [];
  const picked = party.map(uid => roster.find(r => r.uid === uid)).filter(Boolean);
  if (!picked.length && roster.length) picked.push(roster[0]);
  if (!picked.length) return [{ speciesId: 'mossby', level: playerLevel }];
  return picked.map(r => ({ speciesId: r.speciesId, level: playerLevel }));
}

function edgeBadge(edge, label) {
  const who = edge === 'player' ? 'YOU' : edge === 'enemy' ? 'FOE' : 'EVEN';
  const cls = edge === 'player' ? 'is-you' : edge === 'enemy' ? 'is-foe' : 'is-even';
  return `<span class="col-edge-pill ${cls}"><b>${esc(label)}</b> ${who}</span>`;
}

function renderTaleOfTheTape(db, challenger, { leagueMode = 'open', playerLevel = 1 } = {}) {
  if (!challenger) return '';
  const mode = normalizeLeagueMode(leagueMode);
  const playerPower = computePlayerTrainingPower(db, { leagueMode: mode });
  const enemyPower = computeTrainingPower(challenger.trainingSnapshot || {}, { leagueMode: mode });
  const cmp = compareTrainingPower(playerPower, enemyPower);
  const h2h = db?.versusRecords?.[challenger.id] || { wins: 0, losses: 0 };
  const playerSquad = getPlayerSquadPreview(db, playerLevel);
  const playerName = db?.trainerName || db?.trainer?.name || 'You';
  const modeMeta = LEAGUE_MODES.find(m => m.id === mode) || LEAGUE_MODES[0];

  const volMax = Math.max(1, playerPower.volume7d, enemyPower.volume7d);
  const wkMax = Math.max(1, playerPower.workouts7d, enemyPower.workouts7d);
  const pwrMax = Math.max(1, playerPower.powerRating, enemyPower.powerRating);

  const barRow = (label, leftVal, rightVal, leftPct, rightPct, edge) => `
    <div class="col-tape-row">
      <span class="col-tape-num ${edge === 'player' ? 'is-win' : ''}">${esc(leftVal)}</span>
      <div class="col-tape-mid">
        <div class="col-tape-label">${esc(label)}</div>
        <div class="col-tape-bars">
          <div class="col-tbar left"><i class="${edge === 'player' ? 'is-win' : ''}" style="width:${leftPct}%"></i></div>
          <div class="col-tbar right"><i class="${edge === 'enemy' ? 'is-foe' : ''}" style="width:${rightPct}%"></i></div>
        </div>
      </div>
      <span class="col-tape-num right ${edge === 'enemy' ? 'is-foe' : ''}">${esc(rightVal)}</span>
    </div>
  `;

  return `
    <section class="col-tape-card" aria-label="Tale of the Tape comparison">
      <div class="col-tape-top">
        <div class="col-tape-side">
          <div class="col-portrait-box is-you">${renderPlayerPortrait(db)}</div>
          <div class="col-tape-id">
            <strong>${esc(playerName)}</strong>
            <small>PWR ${playerPower.powerRating}${playerPower.prSurge ? ' · PR Surge' : ''}</small>
            ${renderSquadSprites(playerSquad)}
          </div>
        </div>

        <div class="col-tape-vs">
          <span class="col-tape-vs-badge">VS</span>
          <small class="col-tape-h2h">H2H <b>${h2h.wins}–${h2h.losses}</b></small>
          <span class="col-league-tag">${esc(modeMeta.short)}</span>
        </div>

        <div class="col-tape-side is-right">
          <div class="col-tape-id is-right">
            <strong>${esc(challenger.trainerName)}</strong>
            <small>PWR ${enemyPower.powerRating}${enemyPower.prSurge ? ' · PR Surge' : ''}</small>
            ${renderSquadSprites(challenger.squad)}
          </div>
          <div class="col-portrait-box is-foe">${renderPortraitForEntry(challenger, db)}</div>
        </div>
      </div>

      <div class="col-tape-metrics">
        ${barRow(
          'Workouts (7d)',
          String(playerPower.workouts7d),
          String(enemyPower.workouts7d),
          Math.round((playerPower.workouts7d / wkMax) * 100),
          Math.round((enemyPower.workouts7d / wkMax) * 100),
          playerPower.workouts7d > enemyPower.workouts7d ? 'player' : enemyPower.workouts7d > playerPower.workouts7d ? 'enemy' : 'even'
        )}
        ${barRow(
          'Volume (7d)',
          formatVolume(playerPower.volume7d),
          formatVolume(enemyPower.volume7d),
          Math.round((playerPower.volume7d / volMax) * 100),
          Math.round((enemyPower.volume7d / volMax) * 100),
          playerPower.volume7d > enemyPower.volume7d ? 'player' : enemyPower.volume7d > playerPower.volume7d ? 'enemy' : 'even'
        )}
        ${barRow(
          'Power Rating',
          String(playerPower.powerRating),
          String(enemyPower.powerRating),
          Math.round((playerPower.powerRating / pwrMax) * 100),
          Math.round((enemyPower.powerRating / pwrMax) * 100),
          cmp.overall
        )}
      </div>

      <div class="col-tape-foot">
        <div class="col-edge-row">
          ${edgeBadge(cmp.hp, 'HP')}
          ${edgeBadge(cmp.atk, 'ATK')}
          ${edgeBadge(cmp.spd, 'SPD')}
          ${playerPower.prSurge ? '<span class="col-edge-pill is-surge">★ PR Surge</span>' : ''}
        </div>
        <button type="button" class="col-btn gold" data-col="challenge:${esc(challenger.id)}">
          Fight ${esc(challenger.trainerName)} →
        </button>
      </div>
    </section>
  `;
}

export function renderColosseumLobby(db = {}, {
  activeTab = 'versus',
  challengers = [],
  selectedChallengerId = null,
  leagueMode = 'open',
  versusSource = 'fallback',
  liveCount = 0,
  loadingVersus = false,
  activeRun = null,
  playerLevel = 1
} = {}) {
  const mode = normalizeLeagueMode(leagueMode);
  const stats = db.colosseum || { bestStreak: 0, colosseumWins: 0, gauntletClears: 0, versusWins: 0, trophyEarned: false };
  const trophy = db.badges?.colosseum?.['gauntlet-trophy'] || null;
  const ladder = getGauntletLadderPreview(db);
  const boss = pickGauntletBoss(db);
  const hasResumeRun = activeRun && !activeRun.cleared && !activeRun.failed && activeRun.round >= 1 && activeRun.round <= GAUNTLET_TOTAL_ROUNDS;
  const playerPower = computePlayerTrainingPower(db, { leagueMode: mode });

  const selectedChallenger = (challengers || []).find(c => c.id === selectedChallengerId) || (challengers || [])[0] || null;

  const gauntletHtml = `
    <div class="col-gauntlet-view">
      <div class="col-boss-banner">
        <div class="col-portrait-box is-boss">${renderPortraitForEntry(boss, db)}</div>
        <div class="col-boss-copy">
          <div class="col-kicker">ROUND 5/5 BOSS</div>
          <h3>${esc(boss.name)}</h3>
          <p>${esc(boss.role)} · Scaled around Lv.${Math.max(1, playerLevel)}</p>
          ${renderSquadSprites(boss.baseSquad)}
        </div>
        <div class="col-boss-cta">
          <button type="button" class="col-btn gold" data-col="start-gauntlet">
            ${hasResumeRun ? 'New Run (R1)' : 'Start Gauntlet'}
          </button>
          ${hasResumeRun
            ? `<button type="button" class="col-btn" data-col="resume-gauntlet">Resume R${activeRun.round}/${GAUNTLET_TOTAL_ROUNDS}</button>`
            : ''}
        </div>
      </div>

      <div class="col-ladder" aria-label="5-round Gauntlet ladder">
        ${ladder.map(r => {
          const isCleared = hasResumeRun && r.round < activeRun.round;
          const isCurrent = hasResumeRun && r.round === activeRun.round;
          return `
            <div class="col-rung ${r.isBoss ? 'is-boss' : ''} ${isCleared ? 'is-done' : ''} ${isCurrent ? 'is-now' : ''}">
              <div class="col-rung-top">
                <span class="col-rung-num">${r.isBoss ? 'BOSS' : `R${r.round}`}</span>
                <span class="col-rung-tier">${esc(r.tier)}</span>
              </div>
              <div class="col-rung-name">${esc(r.name)}</div>
              <div class="col-rung-meta">${r.baseSquad.length} Liftlings · ${esc(r.biome)}</div>
            </div>
          `;
        }).join('')}
      </div>

      <p class="col-note">Win rounds 1–4 to pick roguelike prep boosts (+40% HP, +15% ATK/SPA, or Bonus Items). Full clear awards ♥ +3 Hearts, a Sticker &amp; upgrading Colosseum Trophy — never workout XP.</p>
    </div>
  `;

  const weeklyHtml = `
    <div class="col-weekly-preview">
      <div class="col-kicker">COMING NEXT · PHASE 6G</div>
      <h3>Weekly 7-Day Clash</h3>
      <p>Bracketed 7-day matchups where friends lock in a full training week and settle the score every Sunday inside Grove Plaza. Keep logging workouts now to build your baseline snapshot!</p>
      <div class="col-weekly-chips">
        <span class="col-stat-chip">Your 7d Workouts <b>${playerPower.workouts7d}</b></span>
        <span class="col-stat-chip">Your 7d Volume <b>${esc(formatVolume(playerPower.volume7d))}</b></span>
        <span class="col-stat-chip ${playerPower.prSurge ? 'is-trophy' : ''}">Current PWR <b>${playerPower.powerRating}</b></span>
      </div>
      <button type="button" class="col-btn gold sm" data-col="open-logger">+ Log a Workout Today</button>
    </div>
  `;

  const sourceLabel = loadingVersus
    ? 'Loading Plaza squads…'
    : versusSource === 'plaza'
      ? `Live Plaza · ${liveCount} Trainer${liveCount === 1 ? '' : 's'}`
      : versusSource === 'mixed'
        ? `Live Plaza (${liveCount}) + Guild Challengers`
        : 'Guild Challengers · Offline / Solo Ready';

  const versusHtml = `
    <div class="col-versus-view">
      <div class="col-versus-bar">
        <div class="col-league-toggle" role="group" aria-label="League Mode">
          ${LEAGUE_MODES.map(m => `
            <button type="button" class="col-league-btn ${mode === m.id ? 'is-active' : ''}" data-col="league:${esc(m.id)}" title="${esc(m.desc)}">
              ${esc(m.label)}
            </button>
          `).join('')}
        </div>
        <div class="col-versus-tools">
          <span class="col-pill ${versusSource === 'plaza' || versusSource === 'mixed' ? 'is-live' : ''}">${esc(sourceLabel)}</span>
          <button type="button" class="col-btn sm" data-col="refresh-versus" ${loadingVersus ? 'disabled' : ''}>↻ Refresh</button>
        </div>
      </div>

      ${renderTaleOfTheTape(db, selectedChallenger, { leagueMode: mode, playerLevel })}

      <div class="col-challenger-grid" aria-label="Select an opponent">
        ${(challengers || []).map(c => {
          const ep = computeTrainingPower(c.trainingSnapshot || {}, { leagueMode: mode });
          const isSel = selectedChallenger && c.id === selectedChallenger.id;
          const h2h = db?.versusRecords?.[c.id] || { wins: 0, losses: 0 };
          return `
            <article class="col-chal-card ${c.source === 'plaza' ? 'is-plaza' : ''} ${isSel ? 'is-selected' : ''}" data-col="select:${esc(c.id)}" role="button" tabindex="0" aria-pressed="${isSel}">
              <div class="col-chal-head">
                <div class="col-portrait-box">${renderPortraitForEntry(c, db)}</div>
                <div class="col-chal-meta">
                  <div class="col-chal-title-row">
                    <strong>${esc(c.trainerName)}</strong>
                    <span class="col-tier-pill ${esc(String(c.tier || '').toLowerCase().replace(/[^a-z]/g, ''))}">${esc(c.profileTag || c.tier)}</span>
                  </div>
                  <small>${ep.workouts7d}w · ${esc(formatVolume(ep.volume7d))} · PWR ${ep.powerRating}</small>
                </div>
              </div>
              <div class="col-chal-foot">
                <span class="col-chal-stat">${c.source === 'plaza' ? 'Plaza' : 'Guild'} · H2H ${h2h.wins}–${h2h.losses}</span>
                <button type="button" class="col-btn gold sm" data-col="challenge:${esc(c.id)}">Fight →</button>
              </div>
            </article>
          `;
        }).join('')}
      </div>
      <p class="col-note">Real-world workouts logged in the last 7 days power your squad in Versus. Raw exercise logs never leave your device — only your 7-day snapshot syncs to Plaza.</p>
    </div>
  `;

  return `
    <div class="col-shell" role="dialog" aria-modal="true" aria-label="Versus Colosseum Lobby">
      <header class="col-header">
        <div class="col-title-block">
          <div class="col-kicker">WORKOUT-POWERED ASYNC PVP &amp; LADDER</div>
          <h2>Versus Colosseum</h2>
        </div>
        <div class="col-stats-row">
          <button type="button" class="col-btn gold sm" data-col="open-logger">+ Log Workout</button>
          <span class="col-stat-chip">7d <b>${playerPower.workouts7d}w · ${esc(formatVolume(playerPower.volume7d))}</b></span>
          <span class="col-stat-chip">Wins <b>${stats.colosseumWins || 0}</b></span>
          <span class="col-stat-chip ${trophy ? 'is-trophy' : ''}">${trophy ? `★ ${esc(trophy.tier.toUpperCase())}` : '☆ Trophy'}</span>
          <button type="button" class="col-close-btn" data-col="close" aria-label="Close Colosseum">✕</button>
        </div>
      </header>

      <div class="col-tabs is-three" role="tablist" aria-label="Colosseum modes">
        <button type="button" role="tab" aria-selected="${activeTab === 'versus'}" class="col-tab ${activeTab === 'versus' ? 'is-active' : ''}" data-col="tab:versus">
          ⚔ Versus Players
        </button>
        <button type="button" role="tab" aria-selected="${activeTab === 'gauntlet'}" class="col-tab ${activeTab === 'gauntlet' ? 'is-active' : ''}" data-col="tab:gauntlet">
          ▲ Gauntlet (5-Round)
        </button>
        <button type="button" role="tab" aria-selected="${activeTab === 'weekly'}" class="col-tab is-soon ${activeTab === 'weekly' ? 'is-active' : ''}" data-col="tab:weekly">
          ◷ Weekly Clash · Soon
        </button>
      </div>

      <div class="col-body">
        ${activeTab === 'gauntlet' ? gauntletHtml : activeTab === 'weekly' ? weeklyHtml : versusHtml}
      </div>
    </div>
  `;
}

export function renderGauntletIntermission(runState) {
  const clearedRound = Math.max(1, (runState?.round || 2) - 1);
  const nextRound = Math.min(GAUNTLET_TOTAL_ROUNDS, runState?.round || 2);
  const squad = runState?.squad || [];
  const boostPct = runState?.attackBoostPct || 0;

  return `
    <div class="col-shell is-intermission" role="dialog" aria-modal="true" aria-label="Choose a Gauntlet reward">
      <header class="col-header">
        <div class="col-title-block">
          <div class="col-kicker">ROUND ${clearedRound}/${GAUNTLET_TOTAL_ROUNDS} CLEARED</div>
          <h2>Choose Your Prep Boost</h2>
        </div>
        <div class="col-stats-row">
          ${boostPct > 0 ? `<span class="col-stat-chip is-trophy">ATK +${boostPct}%</span>` : ''}
          <span class="col-stat-chip">Next: <b>${nextRound === GAUNTLET_TOTAL_ROUNDS ? 'Boss 5/5' : `R${nextRound}/5`}</b></span>
        </div>
      </header>

      <div class="col-squad-health" aria-label="Current squad HP">
        ${squad.map(u => {
          const pct = Math.round(Math.max(0, Math.min(1, u.hp / Math.max(1, u.maxHp))) * 100);
          return `
            <div class="col-hp-card ${u.fainted || u.hp <= 0 ? 'is-ko' : ''}">
              <img src="${esc(getSpeciesSpriteSrc(u.speciesId))}" alt="${esc(u.name)}" draggable="false">
              <div>
                <strong>${esc(u.name)}</strong>
                <div class="col-hp-bar"><i style="width:${pct}%"></i></div>
                <small>${u.fainted || u.hp <= 0 ? 'KO' : `${u.hp}/${u.maxHp} HP`}</small>
              </div>
            </div>
          `;
        }).join('')}
      </div>

      <div class="col-reward-grid">
        ${GAUNTLET_REWARDS.map(rw => `
          <button type="button" class="col-reward-card accent-${esc(rw.accent)}" data-col="reward:${esc(rw.id)}">
            <span class="col-reward-badge">${esc(rw.badge)}</span>
            <strong>${esc(rw.name)}</strong>
            <small>${esc(rw.desc)}</small>
            <span class="col-reward-go">Pick &amp; Start ${nextRound === GAUNTLET_TOTAL_ROUNDS ? 'Boss →' : `R${nextRound} →`}</span>
          </button>
        `).join('')}
      </div>

      <div class="col-intermission-foot">
        <button type="button" class="col-btn sm" data-col="exit-run">Pause to Lobby</button>
      </div>
    </div>
  `;
}
