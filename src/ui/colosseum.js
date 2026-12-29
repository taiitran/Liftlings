// Phase 6F: PokéRogue-styled Versus Colosseum Lobby & Between-Round Reward Picker.
// Renders real Mana Seed Trainer/NPC portraits via renderTrainerAvatar/npcAvatar
// (hydrated by startPortraits(), ZERO ctx.getImageData()).

import {
  GAUNTLET_REWARDS,
  GAUNTLET_TOTAL_ROUNDS,
  getGauntletLadderPreview,
  pickGauntletBoss
} from '../data/colosseum.js';
import { getSpecies, getSpeciesSpriteSrc } from '../data/creatures.js';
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

function renderSquadSprites(squad = []) {
  return `<div class="col-squad-strip" aria-label="Squad preview">${(squad || []).map(item => {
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

export function renderColosseumLobby(db = {}, {
  activeTab = 'gauntlet',
  challengers = [],
  versusSource = 'fallback',
  liveCount = 0,
  loadingVersus = false,
  activeRun = null,
  playerLevel = 1
} = {}) {
  const stats = db.colosseum || { bestStreak: 0, colosseumWins: 0, gauntletClears: 0, versusWins: 0, trophyEarned: false };
  const trophy = db.badges?.colosseum?.['gauntlet-trophy'] || null;
  const ladder = getGauntletLadderPreview(db);
  const boss = pickGauntletBoss(db);
  const hasResumeRun = activeRun && !activeRun.cleared && !activeRun.failed && activeRun.round >= 1 && activeRun.round <= GAUNTLET_TOTAL_ROUNDS;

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
        <span class="col-pill ${versusSource === 'plaza' || versusSource === 'mixed' ? 'is-live' : ''}">${esc(sourceLabel)}</span>
        <button type="button" class="col-btn sm" data-col="refresh-versus" ${loadingVersus ? 'disabled' : ''}>↻ Refresh</button>
      </div>
      <div class="col-challenger-grid">
        ${(challengers || []).map(c => `
          <article class="col-chal-card ${c.source === 'plaza' ? 'is-plaza' : ''}">
            <div class="col-chal-head">
              <div class="col-portrait-box">${renderPortraitForEntry(c, db)}</div>
              <div class="col-chal-meta">
                <div class="col-chal-title-row">
                  <strong>${esc(c.trainerName)}</strong>
                  <span class="col-tier-pill ${esc(String(c.tier || '').toLowerCase().replace(/[^a-z]/g, ''))}">${esc(c.tier)}</span>
                </div>
                <small>${esc(c.trainerRank)} · ${c.source === 'plaza' ? 'Plaza' : 'Guild'}</small>
              </div>
            </div>
            ${renderSquadSprites(c.squad)}
            <div class="col-chal-foot">
              <span class="col-chal-stat">${c.squad.length}v${c.squad.length} · Badges ${c.badgeCount ?? 0}</span>
              <button type="button" class="col-btn gold sm" data-col="challenge:${esc(c.id)}">Challenge →</button>
            </div>
          </article>
        `).join('')}
      </div>
      <p class="col-note">Async squad battles use zero live waiting and never share workout logs or weights. Win for ♥ +1 Heart &amp; Plaza Duelist Sticker!</p>
    </div>
  `;

  return `
    <div class="col-shell" role="dialog" aria-modal="true" aria-label="Versus Colosseum Lobby">
      <header class="col-header">
        <div class="col-title-block">
          <div class="col-kicker">PHASE 6F · ARENA LADDER &amp; ASYNC VERSUS</div>
          <h2>Versus Colosseum</h2>
        </div>
        <div class="col-stats-row">
          <span class="col-stat-chip">Streak <b>${stats.bestStreak || 0}/${GAUNTLET_TOTAL_ROUNDS}</b></span>
          <span class="col-stat-chip">Wins <b>${stats.colosseumWins || 0}</b></span>
          <span class="col-stat-chip ${trophy ? 'is-trophy' : ''}">${trophy ? `★ ${esc(trophy.tier.toUpperCase())}` : '☆ Trophy'}</span>
          <button type="button" class="col-close-btn" data-col="close" aria-label="Close Colosseum">✕</button>
        </div>
      </header>

      <div class="col-tabs" role="tablist" aria-label="Colosseum modes">
        <button type="button" role="tab" aria-selected="${activeTab === 'gauntlet'}" class="col-tab ${activeTab === 'gauntlet' ? 'is-active' : ''}" data-col="tab:gauntlet">
          ⚔ Gauntlet (5-Round Ladder)
        </button>
        <button type="button" role="tab" aria-selected="${activeTab === 'versus'}" class="col-tab ${activeTab === 'versus' ? 'is-active' : ''}" data-col="tab:versus">
          ★ Async Plaza Versus
        </button>
      </div>

      <div class="col-body">
        ${activeTab === 'versus' ? versusHtml : gauntletHtml}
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
