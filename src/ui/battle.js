import {
  MOVES,
  STATUS_META,
  TYPE_META,
  getEffectivenessLabel,
  getTypeMultiplier
} from '../data/creatures.js';
import { getActiveUnit, getBefriendChance, resolveTurn } from '../battle/engine.js';
import {
  STAGE_H,
  STAGE_W,
  hpZoneColor,
  pickBattleBiome,
  renderBattleStageFrame,
  resolveBattleSpriteSrc
} from '../battle/stage.js';
import {
  PACK_ITEMS,
  ROOT_MENU_ITEMS,
  createBattleUIController,
  createFaintTracker,
  createTurnSequencer,
  mapBattleKeyToInput
} from '../battle/controller.js';
import { getLiftlingImage, onLiftlingLoad } from '../world/partnerArt.js';
import { getCount } from '../state/selectors.js';
import { button, esc } from './kit.js';

export function renderTypePill(type) {
  const m = TYPE_META[type] || TYPE_META.Leaf;
  return `<span class="prb-type-badge" style="background:${m.chip};border-color:${m.border};color:#ffffff">${esc(m.label)}</span>`;
}

export function renderStatusPill(statusId) {
  if (!statusId || !STATUS_META[statusId]) return '';
  const m = STATUS_META[statusId];
  return `<span class="prb-status-badge" style="background:${m.bg};border-color:${m.color};color:${m.color}">${esc(m.label)}</span>`;
}

function renderStageChips(unit) {
  const labels = { atk: 'ATK', def: 'DEF', spa: 'SPA', spdDef: 'SPD-D', spe: 'SPD' };
  const chips = [];
  for (const [k, v] of Object.entries(unit?.stages || {})) {
    if (v) chips.push(`<span class="prb-stage-chip ${v > 0 ? 'up' : 'down'}">${labels[k]}${v > 0 ? '+' + v : v}</span>`);
  }
  return chips.join('');
}

function renderPokeballDots(team = [], activeIdx = 0, side = 'enemy') {
  if (!Array.isArray(team) || !team.length) return '';
  return `<div class="prb-dots ${side === 'player' ? 'is-player' : 'is-enemy'}" aria-label="${side === 'player' ? 'Your' : 'Opponent'} squad remaining">${team.map((u, i) =>
    `<span class="prb-dot ${u.fainted ? 'ko' : 'alive'} ${i === activeIdx ? 'active' : ''}" title="${esc(u.name)}${u.fainted ? ' (KO)' : ''}"></span>`
  ).join('')}</div>`;
}

function renderNameplate(unit, { side = 'enemy', displayHp = null, isTrial = false, xpRatio = 0, team = [], activeIdx = 0 } = {}) {
  if (!unit) return '';
  const maxHp = Math.max(1, unit.maxHp || 1);
  const hpNow = displayHp != null ? Math.max(0, Math.min(maxHp, displayHp)) : Math.max(0, Math.min(maxHp, unit.hp || 0));
  const ratio = hpNow / maxHp;
  const pct = (ratio * 100).toFixed(1);
  const zone = hpZoneColor(ratio);
  const isEnemy = side === 'enemy';
  const typesHtml = (unit.types || []).map(renderTypePill).join('');
  const statusHtml = `${renderStatusPill(unit.status)}${renderStageChips(unit)}`;

  return `
    <div class="prb-plate ${isEnemy ? 'is-enemy' : 'is-player'}" data-plate="${side}">
      ${!isEnemy ? `<div class="prb-type-dock left">${typesHtml}</div>` : ''}
      <div class="prb-plate-body">
        <div class="prb-plate-row">
          <span class="prb-unit-name">${esc(unit.name)}</span>
          <span class="prb-unit-lv">Lv.${unit.level}</span>
        </div>
        <div class="prb-hp-row">
          <span class="prb-hp-label">HP</span>
          <div class="prb-hp-track">
            <i class="prb-hp-fill ${zone}" style="width:${pct}%"></i>
          </div>
          ${!isEnemy ? `<span class="prb-hp-num">${Math.ceil(hpNow)}/${maxHp}</span>` : ''}
        </div>
        ${statusHtml ? `<div class="prb-plate-statuses">${statusHtml}</div>` : ''}
        ${isEnemy
          ? `<div class="prb-plate-sub">${renderPokeballDots(team, activeIdx, 'enemy')}${unit.trainingPower?.workouts7d > 0 ? `<span class="prb-train-tag">PWR ${unit.trainingPower.powerRating}</span>` : ''}</div>`
          : `<div class="prb-plate-sub player-sub">${renderPokeballDots(team, activeIdx, 'player')}${unit.trainingPower?.workouts7d > 0 ? `<span class="prb-train-tag is-player">${unit.trainingPower.prSurge ? 'PR Surge' : `HP+${unit.trainingPower.hpBonusPct}% ATK+${unit.trainingPower.atkBonusPct}%`}</span>` : isTrial ? '<span class="prb-trial-tag">No XP · Trial</span>' : ''}</div>
            <div class="prb-exp-row">
              <span class="prb-exp-label">${isTrial ? 'TRIAL' : 'EXP'}</span>
              <div class="prb-exp-track">
                <i class="prb-exp-fill ${isTrial ? 'trial' : ''}" style="width:${isTrial ? 100 : Math.max(6, Math.round(xpRatio * 100))}%"></i>
              </div>
            </div>`}
      </div>
      ${isEnemy ? `<div class="prb-type-dock right">${typesHtml}</div>` : ''}
    </div>
  `;
}

function getMoveEffectiveness(move, enemyUnit) {
  if (!move || move.category === 'Status') return { label: 'Status', cls: 'status' };
  const mult = getTypeMultiplier(move.type, enemyUnit?.types || []);
  const label = getEffectivenessLabel(mult);
  const cls = mult >= 2 ? 'super' : mult <= 0.5 ? 'resist' : 'neutral';
  return { label, cls, mult };
}

function renderRootCommandBar({ msgText, awaitingAdvance, cursor, isCommand }) {
  return `
    <div class="prb-cmdbar ${isCommand ? '' : 'is-locked'}" data-mode="${isCommand ? 'root' : 'log'}">
      <button type="button" class="prb-msgbox" data-btl-tap="advance" aria-live="polite">
        <span class="prb-msgtext">${esc(msgText)}</span>
        ${awaitingAdvance ? '<span class="prb-next-arrow" aria-hidden="true">▾</span>' : ''}
      </button>
      ${isCommand ? `<div class="prb-menu-grid" role="menu" aria-label="Battle actions">
        ${ROOT_MENU_ITEMS.map((item, idx) => `
          <button
            type="button"
            role="menuitem"
            class="prb-menu-btn ${cursor === idx ? 'is-selected' : ''}"
            data-act="btlroot:${esc(item.id)}"
            data-cursor-idx="${idx}"
          ><span class="prb-cursor" aria-hidden="true">▸</span>${esc(item.label)}</button>
        `).join('')}
      </div>` : ''}
    </div>
  `;
}

function renderMoveBar(playerUnit, enemyUnit, cursor = 0) {
  const moves = (playerUnit?.moves || []).slice(0, 4);
  const activeMove = MOVES[moves[cursor] || moves[0]];
  const eff = getMoveEffectiveness(activeMove, enemyUnit);
  const activePp = activeMove ? (playerUnit.pp?.[activeMove.id] ?? 0) : 0;

  return `
    <div class="prb-cmdbar prb-moves-bar" data-mode="moves">
      <div class="prb-move-grid" role="menu" aria-label="Choose a move">
        ${moves.map((moveId, idx) => {
          const m = MOVES[moveId];
          if (!m) return '';
          const pp = playerUnit.pp?.[moveId] ?? 0;
          const mEff = getMoveEffectiveness(m, enemyUnit);
          const meta = TYPE_META[m.type] || TYPE_META.Leaf;
          const selected = idx === cursor;
          return `
            <button
              type="button"
              role="menuitem"
              class="prb-move-btn ${selected ? 'is-selected' : ''}"
              data-act="btlmove:${esc(moveId)}"
              data-cursor-idx="${idx}"
              style="--move-accent:${meta.chip}"
              ${pp <= 0 ? 'disabled' : ''}
            >
              <span class="prb-move-top">
                <span class="prb-cursor" aria-hidden="true">▸</span>
                <strong>${esc(m.name)}</strong>
              </span>
              <span class="prb-move-sub">
                ${renderTypePill(m.type)}
                <span class="prb-move-pwr">${m.power > 0 ? `PWR ${m.power}` : esc(m.category)}</span>
                <span class="prb-move-pp">${pp}/${m.pp}</span>
                <span class="prb-eff ${mEff.cls}">${esc(mEff.label)}</span>
              </span>
            </button>
          `;
        }).join('')}
      </div>
      <div class="prb-move-side">
        <div class="prb-move-info">
          <div class="prb-mi-line"><span>PP</span><strong>${activeMove ? `${activePp}/${activeMove.pp}` : '—'}</strong></div>
          <div class="prb-mi-line"><span>Type</span><strong>${activeMove ? esc(activeMove.type) : '—'}</strong></div>
          <div class="prb-mi-line"><span>Hit</span><strong class="prb-eff-inline ${eff.cls}">${esc(eff.label)}</strong></div>
        </div>
        <button type="button" class="prb-back-btn" data-act="btlmenu:root">← Back (B)</button>
      </div>
    </div>
  `;
}

function renderPartyOverlay(state, cursor = 0) {
  return `
    <div class="prb-suboverlay" role="dialog" aria-label="Switch Liftling">
      <div class="prb-subhead">
        <strong>${state.needsForcedSwitch ? 'Send in your next Liftling!' : 'Party — Swap Partner (uses turn)'}</strong>
        ${state.needsForcedSwitch ? '' : '<button type="button" class="prb-back-btn sm" data-act="btlmenu:root">← Back (B)</button>'}
      </div>
      <div class="prb-party-grid">
        ${state.playerTeam.map((u, idx) => {
          const isCur = idx === state.playerActiveIdx;
          const disabled = u.fainted || isCur;
          const ratio = Math.max(0, Math.min(1, u.hp / Math.max(1, u.maxHp)));
          const src = resolveBattleSpriteSrc(u.speciesId, 'enemy');
          return `
            <button
              type="button"
              class="prb-party-slot ${idx === cursor ? 'is-selected' : ''} ${isCur ? 'is-active' : ''} ${u.fainted ? 'is-ko' : ''}"
              data-act="btlswitch:${idx}"
              data-cursor-idx="${idx}"
              ${disabled ? 'disabled' : ''}
            >
              <img src="${esc(src)}" alt="${esc(u.name)}" draggable="false">
              <div class="prb-party-meta">
                <div class="prb-plate-row"><strong>${esc(u.name)}</strong><span class="prb-unit-lv">Lv.${u.level}</span></div>
                <div class="prb-hp-track"><i class="prb-hp-fill ${hpZoneColor(ratio)}" style="width:${Math.round(ratio * 100)}%"></i></div>
                <div class="prb-party-sub">
                  <span>${u.fainted ? 'KO' : `${u.hp}/${u.maxHp} HP`}${isCur ? ' · Active' : ''}</span>
                  ${u.types.map(renderTypePill).join('')}
                </div>
              </div>
            </button>
          `;
        }).join('')}
      </div>
    </div>
  `;
}

function renderPackOverlay(state, db, cursor = 0, guardMsg = '') {
  const inv = db?.inventory || { cloverDew: 0, warmTea: 0, groveTreat: 0 };
  const healCapped = state.healItemsUsed >= state.healItemCap;
  const enemyUnit = getActiveUnit(state, 'enemy');
  const treatPct = enemyUnit ? Math.round(getBefriendChance(enemyUnit) * 100) : 0;
  const capText = Number.isFinite(state.healItemCap)
    ? `${state.healItemsUsed}/${state.healItemCap} heals used`
    : 'No heal cap';

  const items = [
    {
      id: 'cloverDew',
      name: 'Clover Dew',
      count: inv.cloverDew || 0,
      desc: 'Restores 35% Max HP to your active Liftling.',
      disabled: (inv.cloverDew || 0) <= 0 || healCapped
    },
    {
      id: 'warmTea',
      name: 'Warm Tea',
      count: inv.warmTea || 0,
      desc: 'Cures status conditions with a cozy sip.',
      disabled: (inv.warmTea || 0) <= 0 || healCapped
    },
    {
      id: 'groveTreat',
      name: 'Grove Treat',
      count: inv.groveTreat || 0,
      desc: state.allowBefriend
        ? `Befriend wild foe (~${treatPct}% odds).`
        : "You can't befriend another Trainer's Liftling!",
      guarded: !state.allowBefriend && (inv.groveTreat || 0) > 0,
      disabled: (inv.groveTreat || 0) <= 0
    }
  ];

  return `
    <div class="prb-suboverlay" role="dialog" aria-label="Battle Pack">
      <div class="prb-subhead">
        <strong>Battle Pack <span class="prb-subpill">${esc(capText)}</span></strong>
        <button type="button" class="prb-back-btn sm" data-act="btlmenu:root">← Back (B)</button>
      </div>
      ${guardMsg ? `<div class="prb-guard-banner" role="alert">${esc(guardMsg)}</div>` : ''}
      <div class="prb-pack-list">
        ${items.map((it, idx) => `
          <button
            type="button"
            class="prb-pack-slot ${idx === cursor ? 'is-selected' : ''} ${it.guarded ? 'is-guarded' : ''}"
            data-act="btlitem:${esc(it.id)}"
            data-cursor-idx="${idx}"
            ${it.disabled ? 'disabled' : ''}
          >
            <span class="prb-cursor" aria-hidden="true">▸</span>
            <div class="prb-pack-text">
              <strong>${esc(it.name)}</strong>
              <small>${esc(it.desc)}</small>
            </div>
            <span class="prb-pack-qty">×${it.count}</span>
          </button>
        `).join('')}
      </div>
    </div>
  `;
}

function renderOutcomeBar(state, lastRewards) {
  const colKind = state.context?.colosseumKind || null;
  const isGauntlet = colKind === 'gauntlet';
  const isVersus = colKind === 'versus';
  const gRound = Number(state.context?.round || 1);
  const gTotal = Number(state.context?.totalRounds || 5);
  const hasNextGauntletRound = isGauntlet && state.status === 'won' && gRound < gTotal;

  let heading = 'Battle Complete';
  let sub = '';
  const rewardTags = [];
  if (state.status === 'won') {
    if (hasNextGauntletRound) {
      heading = `Round ${gRound}/${gTotal} Cleared!`;
      sub = 'Pick a roguelike boost before advancing up the Colosseum Ladder!';
      if (lastRewards?.hearts) rewardTags.push(`<span class="prb-reward-pill">♥ +${lastRewards.hearts} Heart${lastRewards.hearts > 1 ? 's' : ''}</span>`);
    } else if (isGauntlet) {
      heading = 'Colosseum Champion!';
      sub = 'You conquered all 5 rounds of the Colosseum Gauntlet!';
      if (lastRewards?.hearts) rewardTags.push(`<span class="prb-reward-pill">♥ +${lastRewards.hearts} Hearts</span>`);
      if (lastRewards?.trophy) rewardTags.push(`<span class="prb-reward-pill gold">★ ${esc((lastRewards.tier || 'bronze').toUpperCase())} Trophy</span>`);
      if (lastRewards?.sticker) rewardTags.push(`<span class="prb-reward-pill gold">★ New Sticker</span>`);
    } else if (isVersus) {
      heading = 'Versus Victory!';
      sub = `You defeated ${state.context?.challengerName || state.enemyTrainer?.name || 'your challenger'}!`;
      if (lastRewards?.hearts) rewardTags.push(`<span class="prb-reward-pill">♥ +${lastRewards.hearts} Heart${lastRewards.hearts > 1 ? 's' : ''}</span>`);
      if (lastRewards?.sticker) rewardTags.push(`<span class="prb-reward-pill gold">★ New Sticker</span>`);
    } else {
      heading = state.mode === 'dojo' ? 'Dojo Victory!' : state.mode === 'arena' ? 'Arena Trial Cleared!' : 'Victory!';
      if (lastRewards?.hearts) rewardTags.push(`<span class="prb-reward-pill">♥ +${lastRewards.hearts} Heart${lastRewards.hearts > 1 ? 's' : ''}</span>`);
      if (lastRewards?.sticker) rewardTags.push(`<span class="prb-reward-pill gold">★ New Sticker</span>`);
      if (lastRewards?.manual) rewardTags.push(`<span class="prb-reward-pill gold">Manual Unlocked</span>`);
      sub = state.mode === 'arena'
        ? 'Rest-Day Trial complete — Hearts & Stickers earned (No XP).'
        : 'Great tactics! Workout XP only comes from real-world sessions.';
    }
  } else if (state.status === 'befriended') {
    heading = 'New Friend Joined!';
    sub = `${getActiveUnit(state, 'enemy')?.name || 'Wild Liftling'} happily joined your Roster!`;
  } else if (state.status === 'lost') {
    heading = isGauntlet ? `Fell on Round ${gRound}/${gTotal}` : 'Squad Tuckered Out!';
    sub = isGauntlet
      ? 'Everyone heals right back up! Your best streak is saved — zero penalties.'
      : 'Everyone heals right back up — zero penalties or lost badges.';
  } else {
    heading = 'Stepped Back Safely';
    sub = 'Zero penalty for retreating. Come back anytime!';
  }

  return `
    <div class="prb-cmdbar prb-outcome-bar" data-mode="outcome">
      <div class="prb-outcome-copy">
        <strong>${esc(heading)}</strong>
        <p>${esc(sub)}</p>
        ${rewardTags.length ? `<div class="prb-reward-row">${rewardTags.join('')}</div>` : ''}
      </div>
      <div class="prb-outcome-actions">
        ${hasNextGauntletRound ? button('colnext', 'Choose Reward →', 'prb-action-btn gold') : ''}
        ${!hasNextGauntletRound && (isGauntlet || isVersus) ? button('colosseum', 'Colosseum', 'prb-action-btn gold') : ''}
        ${state.status === 'befriended' ? button('party', 'Open Party', 'prb-action-btn gold') : ''}
        ${state.status === 'lost' && !isGauntlet && !isVersus ? button('party', 'Move Bench', 'prb-action-btn gold') : ''}
        ${state.mode === 'arena' ? button('arena', 'Battle Again', 'prb-action-btn') : ''}
        ${button('home', 'Back to Camp', (!hasNextGauntletRound && !isGauntlet && !isVersus && (state.status === 'won' || state.status === 'retreated')) ? 'prb-action-btn gold' : 'prb-action-btn')}
      </div>
    </div>
  `;
}

function renderTopHudStrip(state, db, { showPad = false, lastRewards = null } = {}) {
  const isTrial = state.mode === 'arena' || !!state.context?.isArena || state.mode === 'colosseum';
  const colKind = state.context?.colosseumKind || null;
  const waveTotal = Math.max(1, (state.enemyTeam || []).length);
  const waveIdx = Math.min(waveTotal, (state.enemyActiveIdx || 0) + 1);
  const inv = db?.inventory || { cloverDew: 0, warmTea: 0, groveTreat: 0 };
  const hearts = db?.hearts || 0;
  const stickers = (db?.stickers || []).length;
  const capText = Number.isFinite(state.healItemCap)
    ? `${Math.max(0, state.healItemCap - state.healItemsUsed)}/${state.healItemCap}`
    : '∞';
  const boostPct = Number(state.context?.attackBoostPct || 0);
  const vsCmp = state.context?.colosseumKind === 'versus' ? state.context?.trainingComparison : null;
  const playerTrain = state.context?.playerPower || null;
  const counterLabel = colKind === 'gauntlet'
    ? `${state.context?.isBoss ? 'Boss' : 'Gauntlet'} ${state.context?.round || 1}/${state.context?.totalRounds || 5}`
    : colKind === 'versus'
      ? `Versus · ${state.context?.challengerName || state.enemyTrainer?.name || 'Opponent'}`
      : `${isTrial ? 'Trial' : (state.title || 'Battle')} · ${waveIdx}/${waveTotal}`;

  let trainingBadgeHtml = '';
  if (vsCmp && playerTrain) {
    const delta = vsCmp.powerDelta || 0;
    const edgeTxt = delta > 0 ? `+${delta} PWR Edge` : delta < 0 ? `${delta} PWR` : 'Even Match';
    const boostLabel = playerTrain.prSurge
      ? `PR Surge · ${edgeTxt}`
      : playerTrain.workouts7d > 0
        ? `Training Boost · ${edgeTxt}`
        : `Untrained · ${edgeTxt}`;
    const cls = playerTrain.prSurge || delta > 0 ? 'accent' : 'dim';
    trainingBadgeHtml = `<span class="prb-hud-chip ${cls}" title="7-day workout scaling (${vsCmp.player.leagueMode === 'consistency' ? 'Consistency League' : 'Open Weight'})">${esc(boostLabel)}</span>`;
  }

  return `
    <div class="prb-topstrip">
      <div class="prb-top-left" aria-label="Battle items and buffs">
        <span class="prb-hud-chip" title="Clover Dew remaining">Dew ×${inv.cloverDew || 0}</span>
        <span class="prb-hud-chip" title="Warm Tea remaining">Tea ×${inv.warmTea || 0}</span>
        ${state.allowBefriend ? `<span class="prb-hud-chip accent" title="Grove Treats">Treat ×${inv.groveTreat || 0}</span>` : ''}
        <span class="prb-hud-chip dim" title="Heal cap">Heals ${esc(capText)}</span>
        ${boostPct > 0 ? `<span class="prb-hud-chip accent" title="Gauntlet ATK/SPA boost">ATK +${boostPct}%</span>` : ''}
        ${trainingBadgeHtml}
      </div>
      <div class="prb-top-right">
        <span class="prb-hud-chip wave">${esc(counterLabel)}</span>
        <span class="prb-hud-chip heart" title="Hearts">♥ ${hearts}${lastRewards?.hearts ? ` (+${lastRewards.hearts})` : ''}</span>
        <span class="prb-hud-chip gold" title="Stickers">★ ${stickers}</span>
        <button type="button" class="prb-pad-toggle ${showPad ? 'is-on' : ''}" data-btl-pad="toggle" aria-pressed="${!!showPad}" title="Toggle mobile virtual controls">
          ${showPad ? 'Pad ON' : 'Pad'}
        </button>
      </div>
    </div>
  `;
}

export function renderVirtualPad({ joystick = false } = {}) {
  return `
    <div class="prb-vpad" aria-label="Virtual game controls">
      ${joystick ? '<div class="world-stick" aria-label="Movement joystick"><span aria-hidden="true"></span></div>' : `
      <div class="prb-dpad" role="group" aria-label="Directional pad">
        <button type="button" class="prb-dp prb-dp-up" data-vpad="up" aria-label="Up">▲</button>
        <button type="button" class="prb-dp prb-dp-left" data-vpad="left" aria-label="Left">◀</button>
        <span class="prb-dp-center" aria-hidden="true"></span>
        <button type="button" class="prb-dp prb-dp-right" data-vpad="right" aria-label="Right">▶</button>
        <button type="button" class="prb-dp prb-dp-down" data-vpad="down" aria-label="Down">▼</button>
      </div>`}
      <div class="prb-ab-cluster" role="group" aria-label="Action buttons">
        <button type="button" class="prb-btn-b" data-vpad="cancel" aria-label="B Cancel or Back">B</button>
        <button type="button" class="prb-btn-a" data-vpad="confirm" aria-label="A Confirm or Advance">A</button>
        <button type="button" class="prb-btn-menu" data-vpad="menu" aria-label="Menu">Menu</button>
      </div>
    </div>
  `;
}

/**
 * Pure SSR/static renderer preserved for compatibility & automated assertions.
 * Enemy strictly uses `<id>_front.png`; Player strictly uses `<id>_back.png` (fallback `_front.png`).
 */
export function renderBattleModal(state, db = {}, { subMenu = 'root', lastRewards = null } = {}) {
  const playerUnit = getActiveUnit(state, 'player');
  const enemyUnit = getActiveUnit(state, 'enemy');
  const isTrial = state.mode === 'arena' || !!state.context?.isArena || state.mode === 'colosseum';
  const enemySrc = resolveBattleSpriteSrc(enemyUnit?.speciesId, 'enemy');
  const playerSrc = resolveBattleSpriteSrc(playerUnit?.speciesId, 'player');
  const prompt = (state.log && state.log.length)
    ? state.log[state.log.length - 1]
    : `What will ${playerUnit?.name || 'your partner'} do?`;
  const effectiveMenu = state.needsForcedSwitch ? 'party' : subMenu;

  let cmdHtml;
  if (state.status !== 'active') cmdHtml = renderOutcomeBar(state, lastRewards);
  else if (effectiveMenu === 'fight') cmdHtml = renderMoveBar(playerUnit, enemyUnit, 0);
  else if (effectiveMenu === 'party') cmdHtml = renderPartyOverlay(state, 0);
  else if (effectiveMenu === 'pack') cmdHtml = renderPackOverlay(state, db, 0);
  else cmdHtml = renderRootCommandBar({ msgText: prompt, awaitingAdvance: false, cursor: 0, isCommand: true });

  return `
    <div class="prb-shell prb-static">
      ${renderTopHudStrip(state, db, { showPad: false, lastRewards })}
      <div class="prb-stage-wrap">
        <div class="prb-stage-static">
          ${renderNameplate(enemyUnit, { side: 'enemy', team: state.enemyTeam, activeIdx: state.enemyActiveIdx })}
          <div class="prb-static-sprite enemy"><img src="${esc(enemySrc)}" alt="${esc(enemyUnit?.name || 'Foe')}" draggable="false"></div>
          <div class="prb-static-sprite player"><img src="${esc(playerSrc)}" alt="${esc(playerUnit?.name || 'Partner')}" draggable="false"></div>
          ${renderNameplate(playerUnit, { side: 'player', isTrial, team: state.playerTeam, activeIdx: state.playerActiveIdx })}
        </div>
      </div>
      ${cmdHtml}
    </div>
  `;
}

function shouldAutoShowMobilePad() {
  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia?.('(pointer: coarse)')?.matches;
  const small = window.innerWidth <= 920 || window.innerHeight <= 520;
  return !!(coarse || small);
}

/**
 * Mount the live, animated PokéRogue-style Battle Engine & Mobile HUD.
 * Returns a handle with { destroy, instantWin, toggleMobilePad, getState }.
 */
export function mountBattleScreen({
  battleState,
  getDb = () => ({}),
  regionTheme = 'verdant',
  initialShowMobilePad = shouldAutoShowMobilePad(),
  onVictory = () => null,
  onConsumeItem = () => {},
  onBefriend = () => null,
  onBattleResolved = () => {},
  onOutcomeAction = () => {},
  onClose = () => {},
  chime = () => {},
  notice = () => {}
}) {
  const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  const biome = pickBattleBiome(battleState, regionTheme);
  const isTrial = battleState.mode === 'arena' || !!battleState.context?.isArena || battleState.mode === 'colosseum';
  const enemyInit = getActiveUnit(battleState, 'enemy');
  const playerInit = getActiveUnit(battleState, 'player');

  // Preload enemy front + player back sprites right away
  if (enemyInit) getLiftlingImage(resolveBattleSpriteSrc(enemyInit.speciesId, 'enemy'));
  if (playerInit) getLiftlingImage(resolveBattleSpriteSrc(playerInit.speciesId, 'player'));
  for (const u of battleState.enemyTeam || []) getLiftlingImage(resolveBattleSpriteSrc(u.speciesId, 'enemy'));
  for (const u of battleState.playerTeam || []) getLiftlingImage(resolveBattleSpriteSrc(u.speciesId, 'player'));

  const introLines = battleState.mode === 'wild' && enemyInit
    ? [`A wild ${enemyInit.name} (Lv.${enemyInit.level}) appeared!`, `Go! ${playerInit?.name || 'Partner'}!`]
    : [
        `${battleState.enemyTrainer?.name || 'Arena Keeper'} sent out ${enemyInit?.name || 'foe'}!`,
        `Go! ${playerInit?.name || 'Partner'}!`
      ];

  const ui = createBattleUIController({
    initialPhase: 'intro',
    initialMessages: introLines,
    reducedMotion: reduced
  });

  let showPad = !!initialShowMobilePad;
  let lastRewards = null;
  let displayEnemyHp = enemyInit?.hp ?? 0;
  let displayPlayerHp = playerInit?.hp ?? 0;
  let hpTargetEnemy = displayEnemyHp;
  let hpTargetPlayer = displayPlayerHp;
  let enemyUnitShown = enemyInit;
  let playerUnitShown = playerInit;
  const faintTracker = createFaintTracker({ reducedMotion: reduced });
  faintTracker.resetUnit('enemy', enemyInit?.uid || enemyInit?.speciesId || 'enemy-0');
  faintTracker.resetUnit('player', playerInit?.uid || playerInit?.speciesId || 'player-0');
  let introTimer = 0;
  const introDuration = reduced ? 0.16 : 0.65;
  let turnSeq = null;
  let turnAfterPhase = 'command';
  let turnForcedSwitch = false;
  let turnEndRewards = null;
  let packGuardMsg = '';
  let enemyCaughtHidden = false;
  let retreatExitOnDone = false;
  let rafId = null;
  let lastFrameMs = 0;
  let destroyed = false;
  let lastUiKey = '';

  const overlay = document.createElement('div');
  overlay.id = 'battle-overlay';
  overlay.className = `prb-overlay ${showPad ? 'has-vpad' : ''}`;
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', battleState.title || 'Battle');
  overlay.innerHTML = `
    <div class="prb-viewport">
      <div class="prb-shell" id="prb-shell">
        <div id="prb-top-slot"></div>
        <div class="prb-stage-wrap">
          <canvas id="prb-canvas" width="${STAGE_W}" height="${STAGE_H}" aria-label="Animated battle stage"></canvas>
          <div id="prb-enemy-plate-slot" class="prb-plate-slot enemy"></div>
          <div id="prb-player-plate-slot" class="prb-plate-slot player"></div>
          <div id="prb-sub-slot"></div>
          <div id="prb-menu-popover" class="prb-quickmenu" hidden>
            <button type="button" data-qmenu="pad">${showPad ? 'Hide Virtual Pad' : 'Show Virtual Pad'}</button>
            <button type="button" data-qmenu="retreat">Retreat Safely</button>
            <button type="button" data-qmenu="close">Close Menu</button>
          </div>
        </div>
        <div id="prb-cmd-slot"></div>
      </div>
      <div id="prb-pad-slot">${renderVirtualPad()}</div>
    </div>
  `;
  document.body.appendChild(overlay);
  document.body.classList.add('prb-lock-scroll');

  const canvas = overlay.querySelector('#prb-canvas');
  const ctx = canvas.getContext('2d');
  const topSlot = overlay.querySelector('#prb-top-slot');
  const enemyPlateSlot = overlay.querySelector('#prb-enemy-plate-slot');
  const playerPlateSlot = overlay.querySelector('#prb-player-plate-slot');
  const subSlot = overlay.querySelector('#prb-sub-slot');
  const cmdSlot = overlay.querySelector('#prb-cmd-slot');
  const menuPopover = overlay.querySelector('#prb-menu-popover');

  const unsubLiftling = onLiftlingLoad(() => {
    if (!destroyed) drawStage((performance.now?.() || Date.now()) / 1000);
  });

  function xpFraction() {
    const visits = getCount(getDb());
    return visits ? ((visits % 5) / 5) : 0.15;
  }

  function promptMessage() {
    const p = getActiveUnit(battleState, 'player');
    return `What will ${p?.name || 'your partner'} do?`;
  }

  function syncHud() {
    const snap = ui.getSnapshot();
    const s = getDb();
    const enemy = getActiveUnit(battleState, 'enemy');
    const player = getActiveUnit(battleState, 'player');

    overlay.classList.toggle('has-vpad', showPad);
    menuPopover.hidden = !snap.menuOverlayOpen;
    const padMenuBtn = menuPopover.querySelector('[data-qmenu="pad"]');
    if (padMenuBtn) padMenuBtn.textContent = showPad ? 'Hide Virtual Pad' : 'Show Virtual Pad';

    const eKoCount = (battleState.enemyTeam || []).filter(u => u.fainted).length;
    const pKoCount = (battleState.playerTeam || []).filter(u => u.fainted).length;
    const topKey = `${battleState.enemyActiveIdx}|${battleState.playerActiveIdx}|${eKoCount}|${pKoCount}|${battleState.healItemsUsed}|${showPad}|${s.hearts}|${(s.stickers || []).length}|${s.inventory?.cloverDew}|${s.inventory?.warmTea}|${s.inventory?.groveTreat}|${lastRewards?.hearts || 0}`;
    if (topKey !== lastUiKey.split('#')[0]) {
      topSlot.innerHTML = renderTopHudStrip(battleState, s, { showPad, lastRewards });
    }

    enemyPlateSlot.innerHTML = renderNameplate(enemy, {
      side: 'enemy',
      displayHp: displayEnemyHp,
      team: battleState.enemyTeam,
      activeIdx: battleState.enemyActiveIdx
    });
    playerPlateSlot.innerHTML = renderNameplate(player, {
      side: 'player',
      displayHp: displayPlayerHp,
      isTrial,
      xpRatio: xpFraction(),
      team: battleState.playerTeam,
      activeIdx: battleState.playerActiveIdx
    });

    const isCommand = snap.phase === 'command';
    const awaiting = (snap.phase === 'intro' || snap.phase === 'animating') && !snap.isTyping;
    const msgToShow = isCommand ? promptMessage() : (snap.visibleMsg || promptMessage());

    if (snap.phase === 'outcome' || battleState.status !== 'active' && snap.phase !== 'animating') {
      subSlot.innerHTML = '';
      cmdSlot.innerHTML = renderOutcomeBar(battleState, lastRewards);
    } else if (snap.phase === 'moves') {
      subSlot.innerHTML = '';
      cmdSlot.innerHTML = renderMoveBar(player, enemy, snap.cursor);
    } else if (snap.phase === 'party') {
      subSlot.innerHTML = renderPartyOverlay(battleState, snap.cursor);
      cmdSlot.innerHTML = renderRootCommandBar({ msgText: battleState.needsForcedSwitch ? 'Choose a healthy Liftling!' : 'Pick a partner to switch in.', awaitingAdvance: false, cursor: snap.cursor, isCommand: false });
    } else if (snap.phase === 'pack') {
      subSlot.innerHTML = renderPackOverlay(battleState, s, snap.cursor, packGuardMsg);
      cmdSlot.innerHTML = renderRootCommandBar({ msgText: packGuardMsg || 'Select an item from your Battle Pack.', awaitingAdvance: false, cursor: snap.cursor, isCommand: false });
    } else {
      packGuardMsg = '';
      subSlot.innerHTML = '';
      cmdSlot.innerHTML = renderRootCommandBar({ msgText: msgToShow, awaitingAdvance: awaiting, cursor: snap.cursor, isCommand });
    }
    lastUiKey = `${topKey}#${snap.phase}`;
  }

  function updateMsgTextOnly() {
    const msgEl = cmdSlot.querySelector('.prb-msgtext');
    const snap = ui.getSnapshot();
    if (msgEl && (snap.phase === 'intro' || snap.phase === 'animating')) {
      msgEl.textContent = snap.visibleMsg;
      const box = cmdSlot.querySelector('.prb-msgbox');
      let arrow = box?.querySelector('.prb-next-arrow');
      if (!snap.isTyping && !arrow && box) {
        arrow = document.createElement('span');
        arrow.className = 'prb-next-arrow';
        arrow.setAttribute('aria-hidden', 'true');
        arrow.textContent = '▾';
        box.appendChild(arrow);
      } else if (snap.isTyping && arrow) {
        arrow.remove();
      }
    }
  }

  function computeAnimFrame(nowSec) {
    const introProgress = Math.min(1, introTimer / introDuration);
    const easedIntro = 1 - Math.pow(1 - introProgress, 3);
    const eFaint = faintTracker.getRenderState('enemy');
    const pFaint = faintTracker.getRenderState('player');

    const anim = {
      introSlide: 1 - easedIntro,
      enemy: {
        offsetX: 0,
        lungeX: 0,
        lungeY: 0,
        shakeX: 0,
        faintY: eFaint.faintY,
        faintState: eFaint.state,
        shadowScale: eFaint.shadowScale,
        scaleX: 1,
        scaleY: 1,
        alpha: eFaint.alpha,
        hidden: enemyCaughtHidden
      },
      player: {
        offsetX: 0,
        lungeX: 0,
        lungeY: 0,
        shakeX: 0,
        faintY: pFaint.faintY,
        faintState: pFaint.state,
        shadowScale: pFaint.shadowScale,
        scaleX: 1,
        scaleY: 1,
        alpha: pFaint.alpha,
        hidden: false
      },
      effect: null,
      fx: null,
      fadeAlpha: 0
    };

    const step = turnSeq?.current?.();
    if (step) {
      const p = step.progress;
      const ev = step.event;
      if (step.kind === 'animate' && ev?.type === 'move') {
        const actorAnim = ev.actorSide === 'enemy' ? anim.enemy : anim.player;
        const targetAnim = ev.targetSide === 'enemy' ? anim.enemy : anim.player;
        const actorFaint = ev.actorSide === 'enemy' ? eFaint : pFaint;
        const targetFaint = ev.targetSide === 'enemy' ? eFaint : pFaint;
        const lunge = Math.sin(Math.min(1, p * 1.45) * Math.PI);
        if (p < 0.68 && actorFaint.state === 'alive') {
          actorAnim.lungeX = Math.round((ev.actorSide === 'enemy' ? -1 : 1) * lunge * 30);
          actorAnim.lungeY = Math.round((ev.actorSide === 'enemy' ? 1 : -1) * lunge * 14);
        }
        if (ev.didHit && p >= 0.22) {
          const hp = Math.min(1, (p - 0.22) / 0.72);
          if (!reduced && targetFaint.state === 'alive') {
            targetAnim.shakeX = Math.round(Math.sin(hp * Math.PI * 6) * 6 * (1 - hp));
            targetAnim.alpha = Math.floor(hp * 8) % 2 === 0 ? 0.42 : 1;
          }
          anim.effect = { targetSide: ev.targetSide, element: ev.moveType || 'Neutral', progress: hp, seed: ev.moveId?.length || 1 };
        }
      } else if (step.kind === 'switch-recall') {
        // Voluntary recall: shrink + slide cleanly off left edge
        const ease = p * p;
        anim.player.offsetX = Math.round(-120 * ease);
        anim.player.scaleX = Math.max(0.05, 1 - ease * 0.9);
        anim.player.scaleY = Math.max(0.05, 1 - ease * 0.9);
        anim.player.alpha = Math.max(0, 1 - p * 1.15);
      } else if (step.kind === 'switch-sendout') {
        const isEnemy = step.side === 'enemy';
        const target = isEnemy ? anim.enemy : anim.player;
        const easeOut = 1 - Math.pow(1 - p, 3);
        const hop = Math.sin(p * Math.PI) * 14;
        target.offsetX = Math.round((isEnemy ? 1 : -1) * (1 - easeOut) * 110);
        target.lungeY = reduced ? 0 : Math.round(-hop);
        target.scaleX = 0.4 + 0.6 * easeOut;
        target.scaleY = 0.4 + 0.6 * easeOut;
        target.alpha = Math.min(1, p * 1.8);
        anim.fx = { type: 'sendout-burst', side: isEnemy ? 'enemy' : 'player', progress: p };
      } else if (step.kind === 'befriend-toss') {
        anim.fx = { type: 'treat-toss', progress: p };
      } else if (step.kind === 'befriend-suspense') {
        const wiggle = reduced ? 0 : Math.sin(p * Math.PI * 3) * 5;
        const hop = reduced ? 0 : Math.abs(Math.sin(p * Math.PI * 2)) * 8;
        anim.enemy.shakeX = Math.round(wiggle);
        anim.enemy.lungeY = Math.round(-hop);
        anim.fx = { type: 'treat-suspense', progress: p };
      } else if (step.kind === 'befriend-success') {
        anim.enemy.hidden = false;
        const shrink = p < 0.35 ? 1 + Math.sin((p / 0.35) * Math.PI) * 0.14 : Math.max(0.02, 1 - (p - 0.35) / 0.65);
        anim.enemy.scaleX = shrink;
        anim.enemy.scaleY = shrink;
        anim.enemy.alpha = p < 0.45 ? 1 : Math.max(0, 1 - (p - 0.45) / 0.55);
        anim.enemy.lungeY = p < 0.35 ? Math.round(-Math.sin((p / 0.35) * Math.PI) * 12) : 0;
        anim.fx = { type: 'treat-success', progress: p };
      } else if (step.kind === 'befriend-fail') {
        anim.enemy.shakeX = reduced ? 0 : Math.round(Math.sin(p * Math.PI * 5) * 6 * (1 - p));
      } else if (step.kind === 'retreat') {
        const ease = p * p;
        anim.player.offsetX = Math.round(-165 * ease);
        anim.player.lungeY = reduced ? 0 : Math.round(-Math.abs(Math.sin(p * Math.PI * 2)) * 12);
        anim.player.alpha = Math.max(0, 1 - p * 0.9);
        anim.fx = { type: 'retreat-dust', progress: p };
        anim.fadeAlpha = Math.max(0, (p - 0.45) / 0.55) * 0.9;
      }
    }

    void nowSec;
    return anim;
  }

  function drawStage(nowSec) {
    renderBattleStageFrame(ctx, {
      biome,
      playerUnit: playerUnitShown || getActiveUnit(battleState, 'player'),
      enemyUnit: enemyUnitShown || getActiveUnit(battleState, 'enemy'),
      timeSec: nowSec,
      reduced,
      anim: computeAnimFrame(nowSec)
    });
  }

  function finishTurnSequence() {
    turnSeq = null;
    if (retreatExitOnDone) {
      retreatExitOnDone = false;
      onOutcomeAction('home');
      return;
    }
    const nextEnemy = getActiveUnit(battleState, 'enemy');
    const nextPlayer = getActiveUnit(battleState, 'player');
    if (nextEnemy && nextEnemy.uid !== enemyUnitShown?.uid) {
      enemyUnitShown = nextEnemy;
      getLiftlingImage(resolveBattleSpriteSrc(nextEnemy.speciesId, 'enemy'));
      faintTracker.resetUnit('enemy', nextEnemy.uid || nextEnemy.speciesId, { force: true });
      displayEnemyHp = nextEnemy.hp ?? 0;
      hpTargetEnemy = displayEnemyHp;
    } else if (enemyUnitShown) {
      displayEnemyHp = Math.min(displayEnemyHp, hpTargetEnemy);
    }
    if (nextPlayer && nextPlayer.uid !== playerUnitShown?.uid) {
      playerUnitShown = nextPlayer;
      getLiftlingImage(resolveBattleSpriteSrc(nextPlayer.speciesId, 'player'));
      faintTracker.resetUnit('player', nextPlayer.uid || nextPlayer.speciesId, { force: true });
      displayPlayerHp = nextPlayer.hp ?? 0;
      hpTargetPlayer = displayPlayerHp;
    } else if (playerUnitShown) {
      displayPlayerHp = Math.min(displayPlayerHp, hpTargetPlayer);
    }
    if (turnEndRewards) {
      lastRewards = turnEndRewards;
      turnEndRewards = null;
    }
    if (turnForcedSwitch) {
      ui.setForcedSwitch(true);
      ui.setPhase('party');
    } else if (turnAfterPhase === 'outcome') {
      ui.setForcedSwitch(false);
      ui.setPhase('outcome');
    } else {
      ui.setForcedSwitch(false);
      ui.setPhase('command');
    }
    syncHud();
  }

  function applySequencerStep(step) {
    if (!step) return;
    if (step.targetEnemyHp != null) hpTargetEnemy = step.targetEnemyHp;
    if (step.targetPlayerHp != null) hpTargetPlayer = step.targetPlayerHp;
    if (step.message) ui.setMessage(step.message, { instant: true });
    if (step.kind === 'switch-sendout') {
      if (step.side === 'enemy') {
        const nextEnemy = getActiveUnit(battleState, 'enemy');
        enemyUnitShown = nextEnemy;
        enemyCaughtHidden = false;
        if (nextEnemy) getLiftlingImage(resolveBattleSpriteSrc(nextEnemy.speciesId, 'enemy'));
        faintTracker.resetUnit('enemy', nextEnemy?.uid || nextEnemy?.speciesId, { force: true });
        displayEnemyHp = nextEnemy?.hp ?? 0;
        hpTargetEnemy = displayEnemyHp;
        chime([520, 660]);
      } else {
        const nextPlayer = getActiveUnit(battleState, 'player');
        playerUnitShown = nextPlayer;
        if (nextPlayer) getLiftlingImage(resolveBattleSpriteSrc(nextPlayer.speciesId, 'player'));
        // CRITICAL FIX: Always restore 'alive' / faintProgress=0 / alpha=1 on forced & voluntary send-out!
        faintTracker.resetUnit('player', nextPlayer?.uid || nextPlayer?.speciesId, { force: true });
        displayPlayerHp = nextPlayer?.hp ?? 0;
        hpTargetPlayer = displayPlayerHp;
        chime([520, 660]);
      }
    } else if (step.kind === 'befriend-toss') {
      chime([560, 720]);
    } else if (step.kind === 'befriend-suspense') {
      chime([440]);
    } else if (step.kind === 'befriend-success') {
      enemyCaughtHidden = true;
      chime([523, 659, 784, 1046]);
    } else if (step.kind === 'befriend-fail') {
      chime([380, 320]);
    } else if (step.kind === 'retreat') {
      chime([400]);
    } else if (step.kind === 'faint' && step.faintSide) {
      if (step.faintSide === 'enemy' && displayEnemyHp <= 0.05) {
        if (faintTracker.trigger('enemy')) chime([320, 240]);
      } else if (step.faintSide === 'player' && displayPlayerHp <= 0.05) {
        if (faintTracker.trigger('player')) chime([320, 240]);
      }
    } else if (step.kind === 'animate' && step.event?.didHit) {
      chime([580]);
    }
    syncHud();
  }

  function advanceActiveSequence() {
    if (!turnSeq) return false;
    const res = turnSeq.advance();
    if (res.done) {
      finishTurnSequence();
    } else {
      applySequencerStep(res.step);
    }
    return true;
  }

  function tick(nowMs) {
    if (destroyed) return;
    if (!lastFrameMs) lastFrameMs = nowMs;
    const dtSec = Math.min(0.1, Math.max(0, (nowMs - lastFrameMs) / 1000));
    const dtMs = dtSec * 1000;
    lastFrameMs = nowMs;

    if (introTimer < introDuration) {
      introTimer = Math.min(introDuration, introTimer + dtSec);
    }

    if (turnSeq) {
      const res = turnSeq.tick(dtMs);
      if (res.done) {
        finishTurnSequence();
      } else if (res.changed) {
        applySequencerStep(res.step);
      }
    }

    // Smoothly drain ONLY toward the current step's target HP (never leaks future steps!)
    const eMax = Math.max(1, enemyUnitShown?.maxHp || getActiveUnit(battleState, 'enemy')?.maxHp || 1);
    const pMax = Math.max(1, playerUnitShown?.maxHp || getActiveUnit(battleState, 'player')?.maxHp || 1);
    if (Math.abs(displayEnemyHp - hpTargetEnemy) > 0.05) {
      const speed = reduced ? eMax * 8 : Math.max(12, eMax * 2.15);
      const delta = speed * dtSec;
      displayEnemyHp = hpTargetEnemy < displayEnemyHp
        ? Math.max(hpTargetEnemy, displayEnemyHp - delta)
        : Math.min(hpTargetEnemy, displayEnemyHp + delta);
      const fill = enemyPlateSlot.querySelector('.prb-hp-fill');
      if (fill) {
        const r = Math.max(0, Math.min(1, displayEnemyHp / eMax));
        fill.style.width = `${(r * 100).toFixed(1)}%`;
        fill.className = `prb-hp-fill ${hpZoneColor(r)}`;
      }
    } else if (hpTargetEnemy <= 0 && displayEnemyHp <= 0.05) {
      displayEnemyHp = 0;
      if (faintTracker.trigger('enemy')) chime([320, 240]);
    }

    if (Math.abs(displayPlayerHp - hpTargetPlayer) > 0.05) {
      const speed = reduced ? pMax * 8 : Math.max(12, pMax * 2.15);
      const delta = speed * dtSec;
      displayPlayerHp = hpTargetPlayer < displayPlayerHp
        ? Math.max(hpTargetPlayer, displayPlayerHp - delta)
        : Math.min(hpTargetPlayer, displayPlayerHp + delta);
      const fill = playerPlateSlot.querySelector('.prb-hp-fill');
      const num = playerPlateSlot.querySelector('.prb-hp-num');
      if (fill) {
        const r = Math.max(0, Math.min(1, displayPlayerHp / pMax));
        fill.style.width = `${(r * 100).toFixed(1)}%`;
        fill.className = `prb-hp-fill ${hpZoneColor(r)}`;
      }
      if (num) num.textContent = `${Math.ceil(displayPlayerHp)}/${pMax}`;
    } else if (hpTargetPlayer <= 0 && displayPlayerHp <= 0.05) {
      displayPlayerHp = 0;
      if (faintTracker.trigger('player')) chime([320, 240]);
    }

    // Advance active single-fire faint animation (never resets until new unit sent out)
    faintTracker.tickAll(dtMs);

    if (!turnSeq && ui.tickTypewriter(dtSec)) {
      updateMsgTextOnly();
    }

    drawStage(nowMs / 1000);
    rafId = requestAnimationFrame(tick);
  }

  function startTurnSequence(res, { nextPhase = 'command', pendingRewards = null } = {}) {
    if (battleState.status !== 'active') onBattleResolved(battleState);
    turnAfterPhase = nextPhase;
    turnForcedSwitch = !!battleState.needsForcedSwitch;
    turnEndRewards = pendingRewards;
    // Freeze displayed HP at pre-turn values so Step 1 drains ONLY the target!
    if (res.preSnapshot) {
      displayEnemyHp = res.preSnapshot.enemyHpAfter;
      displayPlayerHp = res.preSnapshot.playerHpAfter;
      hpTargetEnemy = displayEnemyHp;
      hpTargetPlayer = displayPlayerHp;
    }
    turnSeq = createTurnSequencer(res.events || [], res.preSnapshot || {}, { reducedMotion: reduced });
    ui.setPhase('animating');
    const first = turnSeq.current();
    if (!first) {
      finishTurnSequence();
      return;
    }
    applySequencerStep(first);
  }

  function runPlayerMove(moveId) {
    if (turnSeq || ui.getSnapshot().phase === 'animating') return;
    const player = getActiveUnit(battleState, 'player');
    const move = MOVES[moveId];
    if (!player || !move || (player.pp?.[moveId] ?? 0) <= 0) {
      notice('No PP left for that move!');
      return;
    }
    const res = resolveTurn(battleState, { type: 'move', moveId });
    if (!res.ok) {
      notice(res.logs?.[0] || 'Choose another action.');
      return;
    }
    let nextPhase = 'command';
    let pendingRewards = null;
    if (battleState.status === 'won') {
      pendingRewards = onVictory(battleState) || null;
      nextPhase = 'outcome';
    } else if (battleState.status === 'lost') {
      nextPhase = 'outcome';
    }
    startTurnSequence(res, { nextPhase, pendingRewards });
  }

  function runSwitch(idx) {
    if (turnSeq) return;
    const target = battleState.playerTeam?.[idx];
    if (target) {
      // Preload incoming _back.png immediately so send-out never renders blank
      getLiftlingImage(resolveBattleSpriteSrc(target.speciesId, 'player'));
    }
    const res = resolveTurn(battleState, { type: 'switch', index: idx });
    if (!res.ok) {
      notice(res.logs?.[0] || 'Cannot switch right now.');
      return;
    }
    startTurnSequence(res, { nextPhase: battleState.status === 'active' ? 'command' : 'outcome' });
  }

  function runItem(itemId) {
    if (turnSeq) return;
    const inv = getDb()?.inventory || {};
    if ((inv[itemId] || 0) <= 0) {
      packGuardMsg = 'Out of that item!';
      notice(packGuardMsg);
      syncHud();
      return;
    }
    const res = resolveTurn(battleState, { type: 'item', itemId });
    if (!res.ok) {
      // Full-HP Dew / No-Status Tea guard: do NOT consume item, do NOT waste turn, stay in Pack menu!
      packGuardMsg = res.logs?.[0] || 'Cannot use that item right now.';
      chime([360]);
      notice(packGuardMsg);
      syncHud();
      return;
    }
    packGuardMsg = '';
    onConsumeItem(itemId);
    let nextPhase = 'command';
    if (battleState.status === 'befriended' && battleState.befriendedSpecies) {
      onBefriend(battleState.befriendedSpecies);
      nextPhase = 'outcome';
    } else if (battleState.status === 'lost') {
      nextPhase = 'outcome';
    }
    startTurnSequence(res, { nextPhase });
  }

  function runRetreat() {
    if (turnSeq) return;
    const res = resolveTurn(battleState, { type: 'retreat' });
    if (!res.ok) {
      notice(res.logs?.[0] || 'Cannot retreat right now.');
      return;
    }
    retreatExitOnDone = true;
    startTurnSequence(res, { nextPhase: 'outcome' });
  }

  function handleRootChoice(id) {
    if (id === 'fight') {
      chime([520]);
      ui.setPhase('moves');
    } else if (id === 'pack') {
      chime([520]);
      ui.setPhase('pack');
    } else if (id === 'party') {
      chime([520]);
      ui.setPhase('party');
    } else if (id === 'retreat') {
      runRetreat();
      return;
    }
    syncHud();
  }

  function handleVirtualInput(input) {
    if (destroyed) return false;
    const snap = ui.getSnapshot();
    if (input === 'menu') {
      ui.toggleMenuOverlay();
      syncHud();
      return true;
    }
    if (input === 'cancel') {
      if (turnSeq) {
        advanceActiveSequence();
        return true;
      }
      const b = ui.back();
      if (b.handled) {
        chime([420]);
        syncHud();
        return true;
      }
      return false;
    }
    if (input === 'up' || input === 'down' || input === 'left' || input === 'right') {
      if (snap.phase === 'command') ui.navigate(input, 4, 2);
      else if (snap.phase === 'moves') ui.navigate(input, (getActiveUnit(battleState, 'player')?.moves || []).length, 2);
      else if (snap.phase === 'pack') ui.navigate(input, PACK_ITEMS.length, 1);
      else if (snap.phase === 'party') ui.navigate(input, (battleState.playerTeam || []).length, 2);
      else return false;
      chime([480]);
      syncHud();
      return true;
    }
    if (input === 'confirm') {
      if (snap.menuOverlayOpen) {
        ui.toggleMenuOverlay();
        syncHud();
        return true;
      }
      if (snap.phase === 'intro' || snap.phase === 'animating') {
        if (turnSeq) advanceActiveSequence();
        else ui.finishTypingOrAdvance();
        syncHud();
        return true;
      }
      if (snap.phase === 'command') {
        handleRootChoice(ROOT_MENU_ITEMS[snap.cursor]?.id || 'fight');
        return true;
      }
      if (snap.phase === 'moves') {
        const player = getActiveUnit(battleState, 'player');
        const moveId = player?.moves?.[snap.cursor];
        if (moveId) runPlayerMove(moveId);
        return true;
      }
      if (snap.phase === 'pack') {
        const itemId = PACK_ITEMS[snap.cursor];
        if (itemId) runItem(itemId);
        return true;
      }
      if (snap.phase === 'party') {
        runSwitch(snap.cursor);
        return true;
      }
      if (snap.phase === 'outcome') {
        const gNext = battleState.context?.colosseumKind === 'gauntlet'
          && battleState.status === 'won'
          && Number(battleState.context?.round || 1) < Number(battleState.context?.totalRounds || 5);
        onOutcomeAction(gNext ? 'colnext' : 'home');
        return true;
      }
    }
    return false;
  }

  function instantWin() {
    if (destroyed || battleState.status !== 'active') return false;
    turnSeq = null;
    turnForcedSwitch = false;
    turnEndRewards = null;
    for (const u of battleState.enemyTeam || []) {
      u.hp = 0;
      u.fainted = true;
    }
    battleState.status = 'won';
    onBattleResolved(battleState);
    const lastEnemy = getActiveUnit(battleState, 'enemy');
    enemyUnitShown = lastEnemy;
    hpTargetEnemy = 0; // Drains smoothly to 0 -> triggers strictly single-fire faint!
    lastRewards = onVictory(battleState) || null;
    const msg = `QA Instant Win! Defeated ${lastEnemy?.name || 'opponent'}.`;
    battleState.log.push(msg);
    chime([523, 659, 784, 1046]);
    ui.setMessage(msg, { instant: true });
    ui.setPhase('outcome');
    syncHud();
    return true;
  }

  function toggleMobilePad(force) {
    showPad = typeof force === 'boolean' ? force : !showPad;
    syncHud();
    return showPad;
  }

  // Event delegation for direct clicks/taps + virtual pad (stopPropagation prevents leaking into main.js legacy battle cases)
  overlay.addEventListener('click', e => {
    const padToggle = e.target.closest('[data-btl-pad="toggle"]');
    if (padToggle) {
      e.preventDefault();
      e.stopPropagation();
      toggleMobilePad();
      return;
    }
    const qmenu = e.target.closest('[data-qmenu]');
    if (qmenu) {
      e.preventDefault();
      e.stopPropagation();
      const action = qmenu.dataset.qmenu;
      ui.toggleMenuOverlay();
      if (action === 'pad') toggleMobilePad();
      else if (action === 'retreat') runRetreat();
      syncHud();
      return;
    }
    const vpad = e.target.closest('[data-vpad]');
    if (vpad) {
      e.preventDefault();
      e.stopPropagation();
      handleVirtualInput(vpad.dataset.vpad);
      return;
    }
    const tap = e.target.closest('[data-btl-tap="advance"]');
    if (tap) {
      e.preventDefault();
      e.stopPropagation();
      const snap = ui.getSnapshot();
      if (snap.phase === 'intro' || snap.phase === 'animating') {
        if (turnSeq) advanceActiveSequence();
        else ui.finishTypingOrAdvance();
        syncHud();
      }
      return;
    }
    const actBtn = e.target.closest('[data-act]');
    if (!actBtn || actBtn.disabled) return;
    e.preventDefault();
    e.stopPropagation();
    const [cmd, arg] = String(actBtn.dataset.act || '').split(':');
    if (cmd === 'btlroot') {
      if (ui.getSnapshot().phase !== 'command') return;
      handleRootChoice(arg);
    } else if (cmd === 'btlmenu') {
      const next = !arg || arg === 'root' ? 'command' : arg === 'fight' ? 'moves' : arg;
      ui.setPhase(next);
      syncHud();
    } else if (cmd === 'btlmove') {
      runPlayerMove(arg);
    } else if (cmd === 'btlswitch') {
      runSwitch(Number(arg));
    } else if (cmd === 'btlitem') {
      runItem(arg);
    } else if (cmd === 'btlretreat') {
      runRetreat();
    } else if (cmd === 'home' || cmd === 'party' || cmd === 'arena' || cmd === 'colosseum' || cmd === 'colnext') {
      onOutcomeAction(cmd);
    }
  });

  // Unify hover cursor with selection cursor so only ONE item ever shows ▸
  overlay.addEventListener('pointerover', e => {
    if (e.pointerType && e.pointerType !== 'mouse') return;
    const item = e.target.closest('[data-cursor-idx]');
    if (!item || item.disabled || item.getAttribute('aria-disabled') === 'true') return;
    const idx = Number(item.dataset.cursorIdx);
    const snap = ui.getSnapshot();
    if (!Number.isFinite(idx) || idx === snap.cursor) return;
    if (snap.phase === 'command' && item.classList.contains('prb-menu-btn')) {
      ui.setCursor(idx);
      cmdSlot.querySelectorAll('.prb-menu-btn').forEach((btn, i) => btn.classList.toggle('is-selected', i === idx));
    } else if (snap.phase === 'moves' && item.classList.contains('prb-move-btn')) {
      ui.setCursor(idx);
      syncHud();
    } else if (snap.phase === 'party' && item.classList.contains('prb-party-slot')) {
      ui.setCursor(idx);
      subSlot.querySelectorAll('.prb-party-slot').forEach((btn, i) => btn.classList.toggle('is-selected', i === idx));
    } else if (snap.phase === 'pack' && item.classList.contains('prb-pack-slot')) {
      ui.setCursor(idx);
      subSlot.querySelectorAll('.prb-pack-slot').forEach((btn, i) => btn.classList.toggle('is-selected', i === idx));
    }
  });

  // Keyboard navigation parity (never hijacks Dev Mode Ctrl/Cmd+Shift+D)
  function onKeyDown(e) {
    if (destroyed) return;
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'd') return;
    if (e.target?.closest?.('input, textarea, select')) return;
    const input = mapBattleKeyToInput(e.key);
    if (!input) return;
    const handled = handleVirtualInput(input);
    if (handled) {
      e.preventDefault();
      e.stopPropagation();
    }
  }
  window.addEventListener('keydown', onKeyDown, true);

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    if (rafId != null) cancelAnimationFrame(rafId);
    window.removeEventListener('keydown', onKeyDown, true);
    unsubLiftling();
    document.body.classList.remove('prb-lock-scroll');
    overlay.remove();
    onClose();
  }

  syncHud();
  drawStage((performance.now?.() || Date.now()) / 1000);
  rafId = requestAnimationFrame(tick);

  return {
    destroy,
    instantWin,
    toggleMobilePad,
    handleInput: handleVirtualInput,
    getState: () => ({ ...ui.getSnapshot(), showPad, biome })
  };
}
