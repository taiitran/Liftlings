import {
  MOVES,
  STATUS_META,
  TYPE_META,
  getEffectivenessLabel,
  getSpeciesSpriteSrc,
  getTypeMultiplier
} from '../data/creatures.js';
import { getActiveUnit, getBefriendChance } from '../battle/engine.js';
import { button, esc } from './kit.js';

export function renderTypePill(type) {
  const m = TYPE_META[type] || TYPE_META.Leaf;
  return `<span class="type-pill" style="background:${m.bg};border-color:${m.border};color:${m.ink}">${esc(m.label)}</span>`;
}

export function renderStatusPill(statusId) {
  if (!statusId || !STATUS_META[statusId]) return '';
  const m = STATUS_META[statusId];
  return `<span class="status-pill" style="background:${m.bg};border-color:${m.color};color:${m.color}">${esc(m.label)}</span>`;
}

function hpBarClass(ratio) {
  if (ratio <= 0.25) return 'low';
  if (ratio <= 0.55) return 'mid';
  return 'high';
}

function renderCombatantHud(unit, isEnemy = false) {
  if (!unit) return '';
  const ratio = Math.max(0, Math.min(1, unit.hp / Math.max(1, unit.maxHp)));
  const pct = Math.round(ratio * 100);
  const stageBadges = [];
  const labels = { atk: 'ATK', def: 'DEF', spa: 'SPA', spdDef: 'SPD-D', spe: 'SPD' };
  for (const [k, v] of Object.entries(unit.stages || {})) {
    if (v) stageBadges.push(`<span class="stage-chip ${v > 0 ? 'up' : 'down'}">${labels[k]} ${v > 0 ? '+' + v : v}</span>`);
  }
  return `
    <div class="btl-hud ${isEnemy ? 'enemy' : 'player'}">
      <div class="line wrap">
        <strong>${esc(unit.name)}</strong>
        <span class="bit">Lv.${unit.level}</span>
      </div>
      <div class="btl-pills">
        ${unit.types.map(renderTypePill).join('')}
        ${renderStatusPill(unit.status)}
        ${stageBadges.join('')}
      </div>
      <div class="btl-hp-wrap">
        <div class="btl-hp-track"><i class="${hpBarClass(ratio)}" style="width:${pct}%"></i></div>
        <span class="btl-hp-text">${unit.hp}/${unit.maxHp} HP</span>
      </div>
    </div>
  `;
}

function renderTeamDots(team, activeIdx) {
  return `<div class="btl-dots" aria-label="Squad remaining">${team.map((u, i) =>
    `<span class="btl-dot ${u.fainted ? 'ko' : ''} ${i === activeIdx ? 'active' : ''}" title="${esc(u.name)}"></span>`
  ).join('')}</div>`;
}

export function renderBattleModal(state, db, { subMenu = 'root', lastRewards = null } = {}) {
  const playerUnit = getActiveUnit(state, 'player');
  const enemyUnit = getActiveUnit(state, 'enemy');
  const inv = db.inventory || { cloverDew: 0, warmTea: 0, groveTreat: 0 };
  const capText = Number.isFinite(state.healItemCap)
    ? `${state.healItemsUsed}/${state.healItemCap} heals`
    : 'No heal cap';

  const recentLogs = (state.log || []).slice(-4);
  const arenaHtml = `
    <div class="btl-top line wrap">
      <div>
        <span class="bit">${esc(state.title)}</span>
        <span class="small-note" style="display:block">${esc(state.subtitle)}</span>
      </div>
      <div class="btl-team-info">
        ${renderTeamDots(state.enemyTeam, state.enemyActiveIdx)}
      </div>
    </div>

    <div class="btl-stage">
      <div class="btl-row foe-row">
        ${renderCombatantHud(enemyUnit, true)}
        <div class="btl-sprite foe-sprite ${enemyUnit?.fainted ? 'fainted' : ''}">
          <img src="${esc(getSpeciesSpriteSrc(enemyUnit?.speciesId))}" alt="${esc(enemyUnit?.name || 'Foe')}" draggable="false">
        </div>
      </div>

      <div class="btl-row player-row">
        <div class="btl-sprite player-sprite ${playerUnit?.fainted ? 'fainted' : ''}">
          <img src="${esc(getSpeciesSpriteSrc(playerUnit?.speciesId))}" alt="${esc(playerUnit?.name || 'Partner')}" draggable="false">
        </div>
        ${renderCombatantHud(playerUnit, false)}
      </div>
    </div>

    <div class="btl-log" role="log" aria-live="polite">
      ${recentLogs.map((line, idx) =>
        `<p class="${idx === recentLogs.length - 1 ? 'latest' : ''}">${esc(line)}</p>`
      ).join('')}
    </div>
  `;

  // End states
  if (state.status !== 'active') {
    let heading = 'Battle complete';
    let body = '';
    if (state.status === 'won') {
      heading = state.mode === 'dojo' ? 'Dojo Victory!' : state.mode === 'arena' ? 'Arena Victory!' : 'Victory!';
      const rewardPills = [];
      if (lastRewards?.hearts) rewardPills.push(`<span class="pill accent">+${lastRewards.hearts} Heart${lastRewards.hearts > 1 ? 's' : ''}</span>`);
      if (lastRewards?.sticker) rewardPills.push(`<span class="pill match">New Sticker!</span>`);
      if (lastRewards?.manual) rewardPills.push(`<span class="pill match">Manual Unlocked!</span>`);
      body = `
        <p>${state.mode === 'arena'
          ? 'Awesome rest-day sparring! Zero workout XP granted — enjoy your Hearts & collectibles.'
          : 'Great tactics! Remember: workout XP only comes from real-world sessions.'}</p>
        ${rewardPills.length ? `<div class="meta-row" style="justify-content:center;margin:8px 0">${rewardPills.join('')}</div>` : ''}
      `;
    } else if (state.status === 'befriended') {
      heading = 'New Friend Joined!';
      body = `<p><strong>${esc(enemyUnit?.name || 'Wild Liftling')}</strong> accepted your Grove Treat and joined your Roster!</p>
        <p class="small-note">Open Party / Squad to inspect its moves or set it as your Lead Partner.</p>`;
    } else if (state.status === 'lost') {
      heading = 'Tuckered Out!';
      body = `<p>Your entire squad heals back up immediately. No XP, Badges, or Workout B seals are ever lost — tweak your moves at the Move Bench and rematch anytime!</p>`;
    } else {
      heading = 'Stepped Back Safely';
      body = `<p>Zero penalty for retreating. Come back whenever you're ready!</p>`;
    }

    return `
      ${arenaHtml}
      <section class="card ${state.status === 'lost' ? '' : 'ok-card'}" style="text-align:center">
        <h3>${esc(heading)}</h3>
        ${body}
        <div class="actions wrap" style="justify-content:center">
          ${state.status === 'befriended' ? button('party', 'Open Party', 'btn gold') : ''}
          ${state.status === 'lost' ? button('party', 'Open Move Bench', 'btn gold') : ''}
          ${state.mode === 'arena' ? button('arena', 'Battle Again', 'btn') : ''}
          ${button('home', 'Back to camp', state.status === 'won' ? 'btn gold' : 'btn')}
        </div>
      </section>
    `;
  }

  // Forced switch on KO
  const effectiveMenu = state.needsForcedSwitch ? 'party' : subMenu;

  if (effectiveMenu === 'fight') {
    const moveButtons = (playerUnit?.moves || []).map(moveId => {
      const m = MOVES[moveId];
      if (!m) return '';
      const pp = playerUnit.pp[moveId] ?? 0;
      const mult = m.category === 'Status' ? 1 : getTypeMultiplier(m.type, enemyUnit?.types || []);
      const effLabel = m.category === 'Status' ? 'Status' : getEffectivenessLabel(mult);
      const effClass = m.category === 'Status' ? 'status' : mult >= 2 ? 'super' : mult <= 0.5 ? 'resist' : 'neutral';
      const meta = TYPE_META[m.type] || TYPE_META.Leaf;
      return `
        <button type="button" class="btl-move-btn" style="border-color:${meta.border}" data-act="btlmove:${esc(moveId)}" ${pp <= 0 ? 'disabled' : ''}>
          <div class="line">
            <strong>${esc(m.name)}</strong>
            <span class="btl-pp">${pp}/${m.pp}</span>
          </div>
          <div class="btl-move-meta">
            ${renderTypePill(m.type)}
            <span class="cat-pill">${esc(m.category)}</span>
            <span class="eff-pill ${effClass}">${esc(effLabel)}</span>
          </div>
        </button>
      `;
    }).join('');
    return `
      ${arenaHtml}
      <div class="btl-moves">${moveButtons}</div>
      ${button('btlmenu:root', '← Back', 'btn sm wide')}
    `;
  }

  if (effectiveMenu === 'party') {
    return `
      ${arenaHtml}
      <p class="small-note">${state.needsForcedSwitch ? 'Your active Liftling is tuckered out — send in a healthy partner!' : 'Swap to another Liftling (uses your turn):'}</p>
      <div class="btl-party-list">
        ${state.playerTeam.map((u, idx) => {
          const isCur = idx === state.playerActiveIdx;
          const disabled = u.fainted || isCur;
          return `
            <button type="button" class="btl-switch-btn ${isCur ? 'current' : ''} ${u.fainted ? 'ko' : ''}" data-act="btlswitch:${idx}" ${disabled ? 'disabled' : ''}>
              <img src="${esc(getSpeciesSpriteSrc(u.speciesId))}" alt="${esc(u.name)}" draggable="false">
              <div style="flex:1;min-width:0;text-align:left">
                <div class="line"><strong>${esc(u.name)}</strong><span class="bit">Lv.${u.level}</span></div>
                <div class="btl-pills">${u.types.map(renderTypePill).join('')}${renderStatusPill(u.status)}</div>
                <span class="small-note">${u.fainted ? 'KO' : `${u.hp}/${u.maxHp} HP`}${isCur ? ' · Active' : ''}</span>
              </div>
            </button>
          `;
        }).join('')}
      </div>
      ${state.needsForcedSwitch ? '' : button('btlmenu:root', '← Back', 'btn sm wide')}
    `;
  }

  if (effectiveMenu === 'pack') {
    const healCapped = state.healItemsUsed >= state.healItemCap;
    const treatPct = enemyUnit ? Math.round(getBefriendChance(enemyUnit) * 100) : 0;
    return `
      ${arenaHtml}
      <div class="line wrap"><span class="small-note">Battle Pack</span><span class="pill">${esc(capText)}</span></div>
      <div class="btl-pack-grid">
        <button type="button" class="btl-item-btn" data-act="btlitem:cloverDew" ${(inv.cloverDew <= 0 || healCapped) ? 'disabled' : ''}>
          <strong>Clover Dew ×${inv.cloverDew}</strong>
          <span class="small-note">+35% Max HP</span>
        </button>
        <button type="button" class="btl-item-btn" data-act="btlitem:warmTea" ${(inv.warmTea <= 0 || healCapped) ? 'disabled' : ''}>
          <strong>Warm Tea ×${inv.warmTea}</strong>
          <span class="small-note">Cures status</span>
        </button>
        <button type="button" class="btl-item-btn ${state.allowBefriend ? 'treat-btn' : ''}" data-act="btlitem:groveTreat" ${(!state.allowBefriend || inv.groveTreat <= 0) ? 'disabled' : ''}>
          <strong>Grove Treat ×${inv.groveTreat}</strong>
          <span class="small-note">${state.allowBefriend ? `Befriend (~${treatPct}% odds)` : 'Wild only'}</span>
        </button>
      </div>
      ${button('btlmenu:root', '← Back', 'btn sm wide')}
    `;
  }

  // Root 4-button action menu
  return `
    ${arenaHtml}
    <div class="line wrap"><span class="small-note">Your squad:</span>${renderTeamDots(state.playerTeam, state.playerActiveIdx)}</div>
    <div class="btl-actions">
      ${button('btlmenu:fight', 'Fight', 'btn gold')}
      ${button('btlmenu:party', 'Party', 'btn')}
      ${button('btlmenu:pack', 'Pack', 'btn')}
      ${button('btlretreat', 'Retreat', 'btn')}
    </div>
  `;
}
