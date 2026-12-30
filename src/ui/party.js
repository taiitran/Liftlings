import {
  ABILITIES,
  MANUALS,
  MOVES,
  STATUS_META,
  TYPE_META,
  getDefenseMatchups,
  getEffectiveStats,
  getEvolvedSpeciesId,
  getLiftlingDisplayName,
  getSpecies,
  isManualCompatible
} from '../data/creatures.js';
import { getLevel, getPartyLiftlings } from '../state/selectors.js';
import { liftlingHealth } from '../state/liftlingCondition.js';
import { renderTypePill } from './battle.js';
import { button, esc, partnerImage } from './kit.js';

export function renderPartyModal(db, { selectedUid = null, swapBenchMoveId = null } = {}) {
  const level = getLevel(db);
  const roster = db.roster || [];
  const party = getPartyLiftlings(db);
  const partyUids = new Set(party.map(p => p.uid));
  const benchRoster = roster.filter(r => !partyUids.has(r.uid));

  if (selectedUid) {
    const inst = roster.find(r => r.uid === selectedUid);
    if (inst) return renderSummaryScreen(db, inst, level, { swapBenchMoveId });
  }

  return `
    <p>Build up to a <strong>4-Liftling Party</strong>. Your <strong>Lead Partner</strong> (slot 1) walks beside you in the overworld and leads battles.</p>

    <h3>Active Party (${party.length}/4)</h3>
    <div class="party-grid">
      ${party.map((inst, idx) => {
        const sp = getSpecies(inst.speciesId);
        const stats = getEffectiveStats(inst.speciesId, level);
        const health = liftlingHealth(db, inst.uid, stats.hp);
        const isLead = idx === 0;
        const canEvolve = !!sp.evolvesTo;
        const evoReady = canEvolve && !inst.preventEvolution && getEvolvedSpeciesId(inst.speciesId, level) !== inst.speciesId;
        return `
          <section class="card party-card ${isLead ? 'active-card' : ''}">
            <div class="party-head">
              ${partnerImage(inst, getLiftlingDisplayName(inst), 'party-sprite')}
              <div style="flex:1;min-width:0">
                <div class="line wrap">
                  <strong>${esc(getLiftlingDisplayName(inst))}</strong>
                  ${isLead ? '<span class="pill accent">Lead</span>' : ''}
                  ${inst.preventEvolution ? '<span class="pill" title="Evolution locked">Locked</span>' : ''}
                </div>
                <div class="meta-row">${sp.types.map(renderTypePill).join('')}<span class="pill">Lv.${level}</span></div>
                <span class="small-note">HP ${health.hp}/${stats.hp}${health.fainted ? ' · Fainted'
                  : health.status ? ' · ' + STATUS_META[health.status].label : ''} · ${inst.activeMoves.length}/4 moves</span>
              </div>
            </div>
            <div class="party-btns">
              ${isLead ? button('wardrobe:partner', 'Partner gear', 'btn sm') : ''}
              ${button(`psummary:${inst.uid}`, isLead ? 'Rename / Summary & Moves' : 'Summary & Moves', 'btn gold sm')}
              ${evoReady ? button(`pevonow:${inst.uid}`, 'Evolve Now', 'btn gold sm') : ''}
              ${canEvolve ? button(`pevolock:${inst.uid}`, inst.preventEvolution ? 'Unlock Evolution' : 'Prevent Evolution', 'btn sm') : ''}
              ${!isLead ? button(`plead:${inst.uid}`, 'Set Lead', 'btn sm') : ''}
              ${party.length > 1 ? button(`ppartyrem:${inst.uid}`, 'Bench', 'btn sm') : ''}
            </div>
          </section>
        `;
      }).join('')}
    </div>

    <h3>Collected Roster (${roster.length})</h3>
    ${benchRoster.length ? `
      <div class="roster-list">
        ${benchRoster.map(inst => {
          const sp = getSpecies(inst.speciesId);
          return `
            <div class="card roster-row">
              ${partnerImage(inst, getLiftlingDisplayName(inst), 'party-sprite sm')}
              <div style="flex:1;min-width:0">
                <strong>${esc(getLiftlingDisplayName(inst))}</strong>
                <div class="meta-row">${sp.types.map(renderTypePill).join('')}<span class="small-note">${inst.unlockedMoves.length} moves</span></div>
              </div>
              <div class="party-btns tight">
                ${party.length < 4 ? button(`ppartyadd:${inst.uid}`, '+ Party', 'btn gold sm') : ''}
                ${button(`psummary:${inst.uid}`, 'Moves', 'btn sm')}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    ` : '<p class="small-note">Befriend wild Liftlings with Grove Treats on Island wild routes to grow your squad!</p>'}

    <div class="actions wrap">
      ${button('shop', 'Camp Shop', 'btn')}
      ${button('arena', 'Battle Arena', 'btn')}
    </div>
    ${button('home', 'Back to camp', 'btn wide')}
  `;
}

function renderSummaryScreen(db, inst, level, { swapBenchMoveId = null } = {}) {
  const sp = getSpecies(inst.speciesId);
  const stats = getEffectiveStats(inst.speciesId, level);
  const ability = ABILITIES[inst.abilityId] || ABILITIES[sp.abilityId];
  const matchups = getDefenseMatchups(sp.types);
  const active = inst.activeMoves || [];
  const benchMoves = (inst.unlockedMoves || []).filter(id => !active.includes(id));
  const ownedManuals = (db.inventory?.manuals || [])
    .map(id => MANUALS.find(m => m.id === id))
    .filter(Boolean);
  const party = db.party || [];
  const isLead = party[0] === inst.uid;
  const inParty = party.includes(inst.uid);
  const canEvolve = !!sp.evolvesTo;
  const evoReady = canEvolve && !inst.preventEvolution && getEvolvedSpeciesId(inst.speciesId, level) !== inst.speciesId;

  const statRows = [
    ['HP', stats.hp, 140, '#4bc46f'],
    ['ATK', stats.atk, 100, '#e8683a'],
    ['DEF', stats.def, 100, '#d49d28'],
    ['SP.ATK', stats.spa, 100, '#4b9ae8'],
    ['SP.DEF', stats.spdDef, 100, '#7862c7'],
    ['SPD', stats.spe, 100, '#38b5a6']
  ];

  return `
    <div class="line wrap">
      ${button('party', '← Back to Party', 'btn sm')}
      ${!isLead ? button(`plead:${inst.uid}`, 'Set as Lead Partner', 'btn gold sm') : '<span class="pill accent">Lead Partner</span>'}
    </div>

    <section class="card summary-hero">
      ${partnerImage(inst, getLiftlingDisplayName(inst), 'summary-sprite')}
      <div style="flex:1;min-width:0">
        <div class="tc-name-row">
          <label class="sr-only" for="liftling-nick-input">Nickname</label>
          <input id="liftling-nick-input" maxlength="18" value="${esc(getLiftlingDisplayName(inst))}" placeholder="${esc(sp.name)}">
          ${button(`prename:${inst.uid}`, 'Save', 'btn gold sm')}
        </div>
        <div class="meta-row">
          <span class="pill">${esc(sp.name)}</span>
          <span class="pill">Lv.${level}</span>
          ${sp.types.map(renderTypePill).join('')}
          ${inst.preventEvolution ? '<span class="pill">Evolution Locked</span>' : ''}
        </div>
        <div class="party-btns tight" style="margin-top:8px">
          ${!inParty && party.length < 4 ? button(`ppartyadd:${inst.uid}`, '+ Add to Active Party', 'btn sm') : ''}
          ${evoReady ? button(`pevonow:${inst.uid}`, 'Evolve Now', 'btn gold sm') : ''}
          ${canEvolve ? button(`pevolock:${inst.uid}`, inst.preventEvolution ? 'Unlock Evolution' : 'Prevent Evolution', 'btn sm') : ''}
        </div>
      </div>
    </section>

    <section class="card">
      <h3>Stats (Lv.${level})</h3>
      <div class="stat-bars">
        ${statRows.map(([label, val, max, color]) => `
          <div class="stat-row">
            <span class="stat-lbl">${label}</span>
            <span class="stat-val">${val}</span>
            <div class="stat-track"><i style="width:${Math.min(100, Math.round((val / max) * 100))}%;background:${color}"></i></div>
          </div>
        `).join('')}
      </div>
      <div class="meta-row" style="margin-top:8px">
        <span class="small-note"><strong>Weak to:</strong></span>
        ${matchups.weakTo.map(w => renderTypePill(w.type)).join('') || '<span class="small-note">None</span>'}
      </div>
      <div class="meta-row">
        <span class="small-note"><strong>Resists:</strong></span>
        ${matchups.resists.map(w => renderTypePill(w.type)).join('') || '<span class="small-note">None</span>'}
      </div>
    </section>

    <section class="card">
      <h3>Ability: ${esc(ability?.name || 'Steady Spirit')}</h3>
      <p class="small-note">${esc(ability?.desc || '')}</p>
    </section>

    <section class="card">
      <div class="line wrap">
        <h3>Active Moves (${active.length}/4)</h3>
        <span class="small-note">Min 1 move · Swap free anytime</span>
      </div>
      <div class="move-list">
        ${active.map((mId, idx) => {
          const m = MOVES[mId];
          if (!m) return '';
          const tMeta = TYPE_META[m.type] || TYPE_META.Leaf;
          const isSwapTarget = !!swapBenchMoveId;
          return `
            <div class="move-row ${isSwapTarget ? 'swap-ready' : ''}" style="border-left:5px solid ${tMeta.chip}">
              <div style="flex:1;min-width:0">
                <div class="line wrap">
                  <strong>${esc(m.name)}</strong>
                  <span class="small-note">Pow ${m.power || '—'} · PP ${m.pp}</span>
                </div>
                <div class="meta-row">
                  ${renderTypePill(m.type)}
                  <span class="cat-pill">${esc(m.category)}</span>
                </div>
                <p class="small-note" style="margin:3px 0 0">${esc(m.desc)}</p>
              </div>
              <div class="move-row-btns">
                ${isSwapTarget
                  ? button(`mswapdo:${inst.uid}:${idx}:${swapBenchMoveId}`, `Replace with ${MOVES[swapBenchMoveId]?.name}`, 'btn gold sm')
                  : `
                    ${idx > 0 ? button(`mreorder:${inst.uid}:${idx}:${idx - 1}`, '↑', 'btn sm icon-sm') : ''}
                    ${idx < active.length - 1 ? button(`mreorder:${inst.uid}:${idx}:${idx + 1}`, '↓', 'btn sm icon-sm') : ''}
                    ${active.length > 1 ? button(`mremove:${inst.uid}:${mId}`, 'Bench', 'btn sm') : ''}
                  `}
              </div>
            </div>
          `;
        }).join('')}
      </div>

      ${swapBenchMoveId ? `
        <div class="line wrap" style="margin-top:8px">
          <span class="small-note">Choose an active move above to replace with <strong>${esc(MOVES[swapBenchMoveId]?.name)}</strong>.</span>
          ${button(`mswapcancel:${inst.uid}`, 'Cancel', 'btn sm')}
        </div>
      ` : ''}

      <h3 style="margin-top:14px">Move Bench (${benchMoves.length})</h3>
      ${benchMoves.length ? `
        <div class="move-list">
          ${benchMoves.map(mId => {
            const m = MOVES[mId];
            if (!m) return '';
            const tMeta = TYPE_META[m.type] || TYPE_META.Leaf;
            return `
              <div class="move-row bench" style="border-left:5px solid ${tMeta.chip}">
                <div style="flex:1;min-width:0">
                  <div class="line wrap">
                    <strong>${esc(m.name)}</strong>
                    <span class="small-note">Pow ${m.power || '—'} · PP ${m.pp}</span>
                  </div>
                  <div class="meta-row">
                    ${renderTypePill(m.type)}
                    <span class="cat-pill">${esc(m.category)}</span>
                  </div>
                  <p class="small-note" style="margin:3px 0 0">${esc(m.desc)}</p>
                </div>
                <div class="move-row-btns">
                  ${active.length < 4
                    ? button(`mequip:${inst.uid}:${mId}`, '+ Equip', 'btn gold sm')
                    : button(`mswapstart:${inst.uid}:${mId}`, 'Swap In', 'btn sm')}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      ` : '<p class="small-note">All unlocked moves are currently equipped. Level up from workouts or teach a Training Manual for more!</p>'}
    </section>

    <section class="card">
      <h3>Training Manuals (${ownedManuals.length})</h3>
      ${ownedManuals.length ? ownedManuals.map(man => {
        const compat = isManualCompatible(inst.speciesId, man.id);
        const known = inst.unlockedMoves.includes(man.moveId);
        return `
          <div class="line lift wrap">
            <div>
              <strong>${esc(man.name)}</strong>
              <p class="small-note" style="margin:2px 0 0">${esc(man.desc)}</p>
            </div>
            ${known
              ? '<span class="pill match">Known</span>'
              : compat
                ? button(`mteach:${inst.uid}:${man.id}`, 'Teach', 'btn gold sm')
                : '<span class="pill">Incompatible</span>'}
          </div>
        `;
      }).join('') : '<p class="small-note">Buy Training Manuals with Hearts at the Camp Shop or win them in the Battle Arena!</p>'}
    </section>
  `;
}

export function renderLevelUpMovePrompts(db, prompts) {
  if (!prompts?.length) return '';
  return prompts.map(p => {
    const inst = (db.roster || []).find(r => r.uid === p.uid);
    const move = MOVES[p.moveId];
    if (!inst || !move) return '';
    return `
      <section class="card ok-card">
        <h3>New Move Unlocked!</h3>
        <p><strong>${esc(inst.nickname)}</strong> learned <strong>${esc(move.name)}</strong> (${esc(move.type)} · ${esc(move.category)}). Choose a move to swap out, or keep it safe on the Move Bench:</p>
        <div class="lv-swap-grid">
          ${inst.activeMoves.map((oldId, slotIdx) => {
            const oldM = MOVES[oldId];
            return button(`lvswap:${inst.uid}:${slotIdx}:${p.moveId}`, `Swap ${oldM?.name || oldId}`, 'btn sm');
          }).join('')}
        </div>
        <p class="small-note">Replaced moves always stay safely in ${esc(inst.nickname)}'s Move Bench.</p>
      </section>
    `;
  }).join('');
}
