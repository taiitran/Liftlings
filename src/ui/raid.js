import {
  PLAZA_TITLES,
  RAID_STRIKE_DAMAGE,
  ensureLocalBossForWeek,
  getWeeklyTitan
} from '../data/raids.js';
import { TYPE_META } from '../data/creatures.js';
import { button, esc } from './kit.js';

function formatAgo(ts) {
  const diffMin = Math.max(1, Math.round((Date.now() - Number(ts || Date.now())) / 60000));
  if (diffMin < 60) return `${diffMin}m ago`;
  const hrs = Math.round(diffMin / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
}

export function renderRaidModal(db, { mode = 'preview', online = true } = {}) {
  const titan = getWeeklyTitan();
  const boss = ensureLocalBossForWeek(db?.raidState?.localBoss, titan.weekKey);
  const hpRatio = Math.max(0, Math.min(1, boss.currentHp / Math.max(1, boss.maxHp)));
  const hpPct = Math.round(hpRatio * 100);
  const myWeekStrikes = db?.raidState?.strikesByWeek?.[titan.weekKey] || 0;
  const pendingCount = (db?.raidState?.pendingStrikes || []).length;
  const unlockedTitles = new Set(db?.unlockedTitles || ['newcomer']);
  const activeTitle = db?.plazaTitle || 'newcomer';
  const typeMeta = TYPE_META[titan.type] || TYPE_META.Leaf;
  const isPreview = boss.simulated !== false || mode !== 'live' || !online;

  return `
    <section class="card raid-hero">
      <div class="raid-head">
        <div class="raid-sprite-wrap" style="border-color:${typeMeta.border};background:${typeMeta.bg}">
          <img src="${esc(titan.sprite)}" alt="${esc(titan.name)}" draggable="false">
        </div>
        <div class="raid-meta">
          <div class="line wrap">
            <h3>${esc(titan.name)}</h3>
            <span class="type-pill" style="background:${typeMeta.bg};border-color:${typeMeta.border};color:${typeMeta.ink}">${esc(titan.type)}</span>
          </div>
          <p class="small-note">${esc(titan.title)} · Week ${esc(titan.weekKey)}</p>
          <p class="small-note">${esc(titan.lore)}</p>
          <div class="meta-row" style="margin-top:6px">
            <span class="pill ${isPreview ? '' : 'match'}">${isPreview ? 'Local Preview Mode' : 'Live Guild Raid'}</span>
            <span class="pill accent">Defeats: ${boss.defeats || 0}</span>
          </div>
        </div>
      </div>

      <div class="raid-hp-box">
        <div class="line">
          <strong>Shared Guild HP</strong>
          <span class="bit">${boss.currentHp}/${boss.maxHp} (${hpPct}%)</span>
        </div>
        <div class="raid-hp-track"><i style="width:${hpPct}%"></i></div>
        <p class="small-note">Every completed workout (Full, Short, Frontier, or Custom) deals an equal flat <strong>${RAID_STRIKE_DAMAGE} Raid Strike</strong> — never tied to weight or streaks.</p>
      </div>

      <div class="tc-stats" style="margin-top:10px">
        <div class="tc-stat"><b>${myWeekStrikes}</b><span>Your Strikes</span></div>
        <div class="tc-stat"><b>${RAID_STRIKE_DAMAGE}</b><span>Flat Damage</span></div>
        <div class="tc-stat"><b>${pendingCount}</b><span>Queued Offline</span></div>
        <div class="tc-stat"><b>${db?.raidState?.practiceWins || 0}</b><span>Practice Wins</span></div>
      </div>

      <div class="actions wrap" style="margin-top:10px">
        ${button('qtrain', 'Log Workout (+1 Strike)', 'btn gold')}
        ${button('raidspar', 'Practice Spar (Hearts)', 'btn')}
      </div>
    </section>

    <section class="card">
      <h3>Plaza Titles (Cosmetic Milestones)</h3>
      <p class="small-note">Equip any unlocked title — it shows on your Grove Plaza Trainer Card.</p>
      <div class="title-grid">
        ${PLAZA_TITLES.map(t => {
          const unlocked = unlockedTitles.has(t.id);
          const equipped = activeTitle === t.id;
          return `
            <button type="button"
              class="title-chip ${equipped ? 'equipped' : ''} ${unlocked ? '' : 'locked'}"
              data-act="settitle:${esc(t.id)}"
              ${unlocked ? '' : 'disabled'}
              title="${esc(t.desc)}">
              <span>${equipped ? '★ ' : unlocked ? '☆ ' : '🔒 '}${esc(t.label)}</span>
              <span class="small-note">${esc(t.desc)}</span>
            </button>
          `;
        }).join('')}
      </div>
    </section>

    <section class="card">
      <div class="line wrap">
        <h3>Recent Guild Strikes</h3>
        ${isPreview ? '<span class="pill">Preview Feed</span>' : '<span class="pill match">Live Feed</span>'}
      </div>
      <div class="strike-feed">
        ${(boss.strikes || []).slice(0, 8).map(st => `
          <div class="line lift strike-row">
            <span>
              <strong>${esc(st.trainerName || 'Trainer')}</strong>
              ${st.pending ? ' <span class="pill">queued</span>' : ''}
            </span>
            <span class="bit">-${st.damage || RAID_STRIKE_DAMAGE} · ${esc(formatAgo(st.createdAt))}</span>
          </div>
        `).join('') || '<p class="small-note">No strikes yet this week — finish any workout to lead the charge!</p>'}
      </div>
    </section>

    ${button('sail:grove-plaza', 'Return to Grove Plaza', 'btn wide')}
  `;
}
