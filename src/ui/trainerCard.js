import { renderWeighInForm } from './weighIn.js';
import { renderGoldCrown } from '../world/goldCrown.js';
import { wardrobe } from '../state/wardrobe.js';
import { GUILD_TITLES } from '../data/campaign.js';
import { getAllRegions } from '../data/plans/index.js';
import { REGION_THEMES } from '../data/plans/cartridge.js';
import { STICKERS, getLiftlingDisplayName } from '../data/creatures.js';
import { getPlazaTitleMeta } from '../data/raids.js';
import { formatVolume, summarizeWorkoutHistory } from '../training/workoutLog.js';
import {
  getBadgeRecord,
  getCount,
  getLeadLiftling,
  getLevel,
  getRegionCycleCount,
  getStage,
  getTotalBadges,
  getTrainerRank
} from '../state/selectors.js';
import { beast, button, esc, npcAvatar, partnerImage, nameAt, renderTrainerAvatar } from './kit.js';

const TIER_META = {
  bronze: { label: 'Bronze', border: '#a36535', bg: '#f7e6d4', glow: '#e0a06b', ink: '#572f13' },
  silver: { label: 'Silver', border: '#7b8fa3', bg: '#eef3f7', glow: '#c2d3e3', ink: '#293847' },
  gold: { label: 'Gold', border: '#c78c18', bg: '#fff5cc', glow: '#ffdf66', ink: '#5c3c00' },
  starlight: { label: 'Starlight', border: '#6c52bd', bg: '#f1ebff', glow: '#c3abff', ink: '#2d1c61' }
};

function badgeEmblemSvg(badgeId, tier, earned, accent = '#2f8a57') {
  const tierInfo = TIER_META[tier] || TIER_META.bronze;
  const fill = earned ? accent : '#384654';
  const shine = earned ? '#fff8d4' : '#384654';
  const frame = earned ? tierInfo.border : '#242e38';
  const gem = earned ? tierInfo.glow : '#485866';

  // Pick a crisp pixel silhouette shape based on badge id hash
  let hash = 0;
  const s = String(badgeId || 'badge');
  for (let i = 0; i < s.length; i++) hash = ((hash * 31) + s.charCodeAt(i)) >>> 0;
  const shape = hash % 4;

  let inner = '';
  if (shape === 0) {
    // Dewdrop / Shield
    inner = `<path fill="${fill}" d="M7 3h2v2h2v2h1v4h-1v2H5v-2H4V7h1V5h2z"/>
             <path fill="${shine}" d="M6 7h2v2H6z"/>`;
  } else if (shape === 1) {
    // Leaf / Diamond
    inner = `<path fill="${fill}" d="M7 3h2v2h2v2h2v2h-2v2H9v2H7v-2H5V9H3V7h2V5h2z"/>
             <path fill="${shine}" d="M7 5h2v3H7z"/>`;
  } else if (shape === 2) {
    // Sunburst / Octagon
    inner = `<path fill="${fill}" d="M5 4h6v1h1v6h-1v1H5v-1H4V5h1z"/>
             <path fill="${gem}" d="M6 6h4v4H6z"/>
             <path fill="${shine}" d="M7 7h2v2H7z"/>`;
  } else {
    // Star Crest
    inner = `<path fill="${fill}" d="M7 2h2v3h3v2h-2v3h1v3H8v-2H8v2H5v-3h1V7H4V5h3z"/>
             <path fill="${shine}" d="M7 5h2v2H7z"/>`;
  }

  return `
    <svg class="badge-svg ${earned ? '' : 'silhouette'}" width="44" height="44" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
      <path fill="${frame}" d="M4 1h8v1h2v2h1v8h-1v2h-2v1H4v-1H2v-2H1V4h1V2h2z"/>
      <path fill="${earned ? tierInfo.bg : '#2a3642'}" d="M4 2h8v1h1v1h1v8h-1v1h-1v1H4v-1H3v-1H2V4h1V3h1z"/>
      ${inner}
    </svg>
  `;
}

export function renderTrainerCardModal(db, { activeRegionTab = null, selectedBadgeId = null, polishKey = null, editing = null } = {}) {
  const regions = getAllRegions(db.customRegions);
  const tabId = activeRegionTab && regions.some(r => r.id === activeRegionTab)
    ? activeRegionTab
    : (regions.find(r => r.id === db.activeRegionId)?.id || regions[0]?.id);
  const activeRegion = regions.find(r => r.id === tabId) || regions[0];
  const theme = REGION_THEMES[activeRegion?.theme] || REGION_THEMES.verdant;

  const visits = getCount(db);
  const history = summarizeWorkoutHistory(db.workoutLogs);
  const level = getLevel(db);
  const stage = getStage(db);
  const rank = getTrainerRank(db);
  const lead = getLeadLiftling(db);
  const leadImg = lead
    ? partnerImage(lead, getLiftlingDisplayName(lead))
    : beast(db.pet ?? 0, stage);
  const leadName = lead ? getLiftlingDisplayName(lead) : nameAt(db.pet ?? 0, stage);
  const earnedStickers = new Set(db.stickers || []);
  const totalBadges = getTotalBadges(db);
  const { balance } = wardrobe(db);
  const stampCount = (db.frontierStamps || []).length;
  const cycles = getRegionCycleCount(db, activeRegion?.id);
  const regionBadges = activeRegion?.badges || [];
  const earnedInRegion = regionBadges.filter(b => !!getBadgeRecord(db, activeRegion.id, b.id)).length;

  const selectedBadge = selectedBadgeId
    ? regionBadges.find(b => b.id === selectedBadgeId) || null
    : null;
  const selectedRec = selectedBadge ? getBadgeRecord(db, activeRegion.id, selectedBadge.id) : null;
  const selectedTierMeta = selectedRec ? (TIER_META[selectedRec.tier] || TIER_META.bronze) : null;

  return `
    <section class="tc-hero card">
      <div class="tc-identity">
        <div class="tc-partner">
          <div class="tc-pet">${leadImg}</div>
          ${editing === 'partner' ? `<form data-card-rename="partner" class="tc-rename"><label class="sr-only" for="card-partner-name">Partner nickname</label><input id="card-partner-name" name="name" maxlength="18" value="${esc(leadName)}"><div><button type="submit" aria-label="Save partner nickname">✓</button><button type="button" data-act="cardcancel" aria-label="Cancel partner nickname">×</button></div></form>` : `<button type="button" class="tc-edit-name" data-act="cardedit:partner" aria-label="Edit partner nickname">${esc(leadName)} <span aria-hidden="true">✎</span></button>`}
          <span class="pill">Lv. ${level}</span>
        </div>
        <div class="tc-meta">
          <div class="tc-name-row">
            ${renderTrainerAvatar(db.trainer)}
            ${renderGoldCrown()}
            <div class="tc-trainer-name">
              ${editing === 'trainer' ? `<form data-card-rename="trainer" class="tc-rename"><label class="sr-only" for="card-trainer-name">Trainer name</label><input id="card-trainer-name" name="name" maxlength="24" required value="${esc(db.trainer.name)}"><div><button type="submit" aria-label="Save trainer name">✓</button><button type="button" data-act="cardcancel" aria-label="Cancel trainer name">×</button></div></form>` : `<button type="button" class="tc-edit-name tc-trainer-edit" data-act="cardedit:trainer" aria-label="Edit trainer name">${esc(db.trainer.name)} <span aria-hidden="true">✎</span></button>`}
              <span class="small-note">${esc(GUILD_TITLES[db.trainer.title])}</span>
            </div>
          </div>
          <div class="meta-row">
            <span class="pill accent">Rank: ${esc(rank.name)}</span>
            <span class="pill">${esc(getPlazaTitleMeta(db.plazaTitle).label)}</span>
          </div>
          <div class="tc-rank-bar-wrap">
            <div class="bar"><i style="width:${rank.progress}%"></i></div>
            <span class="small-note">${rank.nextName ? `${rank.visits}/${rank.nextAt} visits to ${esc(rank.nextName)}` : 'Top rank reached!'}</span>
          </div>
        </div>
      </div>
      <div class="tc-rival">
        ${npcAvatar('rival', db.rival)}
        <span><small>Rival</small><strong>${esc(db.rival.name)}</strong></span>
      </div>
      <div class="tc-stats">
        <div class="tc-stat"><b>${history.totalWorkouts}</b><span>Workout Lab sessions</span></div>
        <div class="tc-stat"><b>${formatVolume(history.lifetimeVolume)}</b><span>Lifetime volume</span></div>
        <div class="tc-stat"><b>0/8</b><span>Certificates</span></div>
        <div class="tc-stat"><b>${db.colosseum?.versusWins || 0}</b><span>Versus wins</span></div>
        <div class="tc-stat"><b>${visits}</b><span>Visits</span></div>
        <div class="tc-stat"><b>${visits * 100}</b><span>XP</span></div>
        <div class="tc-stat"><b>${totalBadges}</b><span>Badges</span></div>
        <div class="tc-stat"><b>${stampCount}</b><span>Frontier Stamps</span></div>
      </div>
    </section>

    ${renderWeighInForm(db.trainer)}

    <section class="card" id="trainer-certificates">
      <div class="line wrap"><h3>Certificates</h3><span class="pill">0/8</span></div>
      <p class="small-note">Coming with Road to Mr. Olympia.</p>
    </section>

    ${button('wardrobe', 'Wardrobe &amp; Gear · ' + balance + ' Guild Stamp' + (balance === 1 ? '' : 's'), 'btn wide sm tc-gear')}
    ${stampCount > 0 ? `
      <section class="card">
        <h3>Frontier Stamps (${stampCount})</h3>
        <div class="stamp-grid">
          ${(db.frontierStamps || []).slice(-12).reverse().map(st =>
            `<span class="pill match">${esc(st.stamp)}</span>`
          ).join('')}
        </div>
      </section>
    ` : ''}

    <section class="card">
      <div class="line wrap">
        <h3>Badge Case</h3>
        <span class="pill" style="background:${theme.chip};color:${theme.ink};border-color:${theme.accent}">
          ${earnedInRegion}/${regionBadges.length} · ${cycles > 0 ? `Circuit ${cycles + 1}` : 'First Voyage'}
        </span>
      </div>

      <div class="tabs tc-tabs" role="tablist" aria-label="Region Badge Cases">
        ${regions.map(r => {
          const isSel = r.id === activeRegion.id;
          const cnt = (r.badges || []).filter(b => !!getBadgeRecord(db, r.id, b.id)).length;
          return `<button type="button" role="tab" aria-selected="${isSel}" class="chip sm ${isSel ? 'selected' : ''}" data-act="tctab:${esc(r.id)}">${esc(r.regionName.replace(/^The\s+/, ''))} (${cnt}/${r.badges.length})</button>`;
        }).join('')}
      </div>

      <div class="badge-grid">
        ${regionBadges.map((b, idx) => {
          const rec = getBadgeRecord(db, activeRegion.id, b.id);
          const earned = !!rec;
          const tier = rec?.tier || 'bronze';
          const meta = TIER_META[tier] || TIER_META.bronze;
          const isSelected = selectedBadge?.id === b.id;
          const isPolish = polishKey === `${activeRegion.id}:${b.id}`;
          return `
            <button type="button"
              class="badge-slot ${earned ? `earned tier-${tier}` : 'unearned'} ${isSelected ? 'is-selected' : ''} ${isPolish ? 'polishing' : ''}"
              data-act="tcbadge:${esc(activeRegion.id)}:${esc(b.id)}"
              aria-label="${esc(b.name)} (${earned ? meta.label : 'Locked'})">
              ${badgeEmblemSvg(b.id, tier, earned, theme.accent)}
              <span class="badge-label">${esc(b.name.replace(/\s+Badge$/, ''))}</span>
              <span class="badge-sub">${earned ? esc(meta.label) : `W${b.week || idx + 1}`}</span>
            </button>
          `;
        }).join('')}
      </div>

      ${selectedBadge ? (selectedRec ? `
        <div class="badge-detail tier-${esc(selectedRec.tier)}">
          <div class="line wrap">
            <div>
              <strong>${esc(selectedBadge.name)}</strong>
              <p class="small-note">${esc(selectedBadge.island || activeRegion.regionName)} · ${esc(selectedBadge.master || 'Dojo Master')}</p>
            </div>
            <span class="pill" style="background:${selectedTierMeta.bg};border-color:${selectedTierMeta.border};color:${selectedTierMeta.ink}">${esc(selectedTierMeta.label)} Tier</span>
          </div>
          <p class="small-note">Earned ${new Date(selectedRec.earnedAt).toLocaleDateString()} · Cleared ×${selectedRec.cycles || 1} — Tap badge again to polish ✨</p>
        </div>
      ` : `
        <div class="badge-detail locked">
          <strong>${esc(selectedBadge.name)} (Locked)</strong>
          <p class="small-note">Visit ${esc(selectedBadge.island || activeRegion.regionName)} and clear Week ${selectedBadge.week || 1}'s core workouts with ${esc(selectedBadge.master || 'the Dojo Master')}.</p>
        </div>
      `) : '<p class="small-note" style="margin-top:8px">Tap any Badge slot to inspect details or polish earned Badges!</p>'}
    </section>

    <section class="card">
      <div class="line wrap">
        <h3>Journal Stickers</h3>
        <span class="pill">${earnedStickers.size}/${STICKERS.length}</span>
      </div>
      <div class="sticker-grid">
        ${STICKERS.map(st => {
          const got = earnedStickers.has(st.id);
          return `<span class="sticker-chip ${got ? 'earned' : 'locked'}" title="${esc(st.desc)}">${got ? '★' : '☆'} ${esc(st.name)}</span>`;
        }).join('')}
      </div>
    </section>

    <div class="trainer-actions">
      ${button('campaign', 'Story Campaign', 'btn')}
      ${button('party', 'Party & Moves', 'btn gold')}
      ${button('sail:grove-plaza', 'Grove Plaza', 'btn')}
      ${button('account', 'Guild Account', 'btn')}
      ${button('shop', 'Camp Shop', 'btn')}
      ${button('playhub', 'Rest-Day Play', 'btn')}
      ${button('guide', 'Field Guide', 'btn')}
      ${button('customize', 'Appearance &amp; Rival', 'btn')}
    </div>
    ${button('resetmenu', 'Reset &amp; Save Data', 'btn wide sm')}
    ${button('home', 'Back to camp', 'btn wide')}
  `;
}
