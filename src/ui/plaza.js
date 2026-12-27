import { getSpeciesSpriteSrc } from '../data/creatures.js';
import { PLAZA_EMOTES } from '../data/raids.js';
import { button, esc } from './kit.js';

export function renderInspectTrainerModal(peer, { cheerCooldownSec = 0 } = {}) {
  if (!peer) {
    return `<p>Trainer stepped out of the plaza.</p>${button('close', 'Close', 'btn wide')}`;
  }
  const sprite = getSpeciesSpriteSrc(peer.leadSpeciesId || 'mossby');
  const cooling = cheerCooldownSec > 0;
  return `
    <section class="card tc-hero">
      <div class="tc-identity">
        <div class="tc-pet"><img src="${esc(sprite)}" alt="Lead Liftling" draggable="false"></div>
        <div class="tc-meta">
          <div class="line wrap">
            <h3>${esc(peer.trainerName || 'Trainer')}</h3>
            ${peer.simulated ? '<span class="pill">Guild NPC</span>' : '<span class="pill match">Online</span>'}
          </div>
          <div class="meta-row" style="margin-top:4px">
            <span class="pill accent">Rank: ${esc(peer.trainerRank || 'Rookie')}</span>
            <span class="pill">${esc(peer.plazaTitle || 'Grove Newcomer')}</span>
          </div>
        </div>
      </div>
      <div class="tc-stats">
        <div class="tc-stat"><b>${peer.badgeCount ?? 0}</b><span>Badges</span></div>
        <div class="tc-stat"><b>${peer.totalVisits ?? 0}</b><span>Visits</span></div>
        <div class="tc-stat"><b>Lv.${(peer.totalVisits ?? 0) + 1}</b><span>Partner</span></div>
        <div class="tc-stat"><b>♥</b><span>Guild</span></div>
      </div>
    </section>
    <p class="small-note">Cheers send a cozy sparkle toast — no weights, streaks, or comparisons are ever shown in Grove Plaza.</p>
    <div class="actions wrap">
      <button type="button" class="btn gold wide" data-act="cheerpeer:${esc(peer.id)}" ${cooling ? 'disabled' : ''}>
        ${cooling ? `Cheer sent! (${cheerCooldownSec}s)` : `Send Cheer ♥ to ${esc(peer.trainerName)}`}
      </button>
    </div>
    ${button('close', 'Back to Plaza', 'btn wide')}
  `;
}

export function renderEmotePickerModal() {
  return `
    <p>Share a cozy overhead emote with everyone in Grove Plaza!</p>
    <div class="emote-grid">
      ${PLAZA_EMOTES.map(em =>
        `<button type="button" class="btn emote-btn" data-act="emote:${esc(em.id)}"><span class="em-sym">${em.symbol}</span><span>${esc(em.label)}</span></button>`
      ).join('')}
    </div>
    ${button('close', 'Close', 'btn wide')}
  `;
}
