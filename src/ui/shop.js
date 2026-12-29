import { CAMP_DECOR, MANUALS, SHOP_ITEMS } from '../data/creatures.js';
import { button, esc } from './kit.js';

function decorPreviewSvg(decorId) {
  switch (decorId) {
    case 'lantern-post':
      return `<svg width="48" height="48" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
        <rect x="7" y="5" width="2" height="10" fill="#4a311e"/>
        <rect x="4" y="1" width="8" height="6" fill="#172738"/>
        <rect x="5" y="2" width="6" height="4" fill="#ffe470"/>
        <rect x="6" y="2" width="4" height="1" fill="#fffdf0"/>
      </svg>`;
    case 'clover-bench':
      return `<svg width="48" height="48" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
        <rect x="2" y="10" width="2" height="4" fill="#59371f"/>
        <rect x="12" y="10" width="2" height="4" fill="#59371f"/>
        <rect x="1" y="6" width="14" height="5" fill="#172738"/>
        <rect x="2" y="7" width="12" height="3" fill="#b87c4b"/>
        <rect x="2" y="5" width="12" height="2" fill="#966035"/>
        <rect x="4" y="7" width="3" height="2" fill="#64c24a"/>
        <rect x="9" y="7" width="3" height="2" fill="#64c24a"/>
      </svg>`;
    case 'stepping-stones':
      return `<svg width="48" height="48" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
        <rect x="2" y="3" width="5" height="4" fill="#8f98a0"/>
        <rect x="3" y="3" width="3" height="2" fill="#cfd8e0"/>
        <rect x="9" y="5" width="5" height="4" fill="#8f98a0"/>
        <rect x="10" y="5" width="3" height="2" fill="#cfd8e0"/>
        <rect x="4" y="10" width="6" height="4" fill="#7d868f"/>
        <rect x="5" y="10" width="4" height="2" fill="#c5ced6"/>
      </svg>`;
    case 'dumbbell-rack':
      return `<svg width="48" height="48" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
        <rect x="2" y="5" width="2" height="9" fill="#59371f"/>
        <rect x="12" y="5" width="2" height="9" fill="#59371f"/>
        <rect x="3" y="7" width="10" height="2" fill="#a67449"/>
        <rect x="3" y="11" width="10" height="2" fill="#a67449"/>
        <rect x="4" y="4" width="2" height="4" fill="#6e472b"/>
        <rect x="10" y="4" width="2" height="4" fill="#6e472b"/>
        <rect x="6" y="5" width="4" height="1" fill="#ffd244"/>
      </svg>`;
    case 'starlit-banner':
      return `<svg width="48" height="48" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
        <rect x="7" y="2" width="2" height="13" fill="#4a311e"/>
        <rect x="3" y="1" width="10" height="7" fill="#172738"/>
        <rect x="4" y="2" width="8" height="5" fill="#6c52bd"/>
        <rect x="7" y="3" width="2" height="3" fill="#ffe885"/>
        <rect x="6" y="4" width="4" height="1" fill="#ffe885"/>
      </svg>`;
    default:
      return `<svg width="48" height="48" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
        <rect x="2" y="5" width="12" height="9" fill="#172738"/>
        <rect x="3" y="6" width="10" height="7" fill="#fff2cc"/>
        <rect x="5" y="3" width="6" height="4" fill="#e45b51"/>
        <rect x="7" y="2" width="2" height="2" fill="#ffcf48"/>
        <rect x="6" y="9" width="4" height="4" fill="#2a3d4f"/>
      </svg>`;
  }
}

export function renderShopModal(db, activeTab = 'decor') {
  const hearts = db.hearts || 0;
  const inv = db.inventory || { cloverDew: 0, warmTea: 0, groveTreat: 0, manuals: [] };
  const ownedDecor = new Set(db.campDecor?.owned || []);
  const placedDecor = new Set(db.campDecor?.placed || []);

  let body = '';
  if (activeTab === 'items') {
    body = SHOP_ITEMS.map(item => {
      const owned = inv[item.id] || 0;
      const canBuy = hearts >= item.cost;
      return `
        <section class="card line wrap">
          <div style="flex:1;min-width:160px">
            <h3>${esc(item.name)} <span class="pill">Owned: ${owned}</span></h3>
            <p class="small-note">${esc(item.desc)}</p>
          </div>
          ${button(`shopbuy:item:${item.id}`, `♥ ${item.cost} Buy`, `btn sm ${canBuy ? 'gold' : ''}`)}
        </section>
      `;
    }).join('');
  } else if (activeTab === 'manuals') {
    body = MANUALS.map(m => {
      const owned = (inv.manuals || []).includes(m.id);
      const canBuy = hearts >= m.cost;
      return `
        <section class="card line wrap">
          <div style="flex:1;min-width:160px">
            <h3>${esc(m.name)}</h3>
            <p class="small-note">${esc(m.desc)}</p>
          </div>
          ${owned
            ? '<span class="pill match">Owned</span>'
            : button(`shopbuy:manual:${m.id}`, `♥ ${m.cost} Buy`, `btn sm ${canBuy ? 'gold' : ''}`)}
        </section>
      `;
    }).join('');
  } else {
    body = `<div class="decor-grid">${CAMP_DECOR.map(d => {
      const owned = ownedDecor.has(d.id);
      const placed = placedDecor.has(d.id);
      const canBuy = hearts >= d.cost;
      return `
        <section class="card decor-card ${placed ? 'ok-card' : ''}">
          <div class="decor-preview">${decorPreviewSvg(d.id)}</div>
          <h3>${esc(d.name)}</h3>
          <p class="small-note">${esc(d.desc)}</p>
          ${owned
            ? button(`decortoggle:${d.id}`, placed ? 'Placed ✓ (Hide)' : 'Place in Camp', `btn sm ${placed ? 'mint' : 'gold'}`)
            : button(`shopbuy:decor:${d.id}`, `♥ ${d.cost} Buy`, `btn sm ${canBuy ? 'gold' : ''}`)}
        </section>
      `;
    }).join('')}</div>`;
  }

  return `
    <div class="line card wrap">
      <span>Spend Hearts earned from Meadow Match & Battle Arena (never affects XP).</span>
      <span class="pill accent">♥ ${hearts}</span>
    </div>
    ${button('wardrobe', 'Wardrobe · Spend Guild Stamps', 'btn wide')}
    <div class="tabs" role="tablist" aria-label="Camp Shop tabs">
      <button type="button" role="tab" aria-selected="${activeTab === 'decor'}" class="chip sm ${activeTab === 'decor' ? 'selected' : ''}" data-act="shoptab:decor">Camp Decor</button>
      <button type="button" role="tab" aria-selected="${activeTab === 'items'}" class="chip sm ${activeTab === 'items' ? 'selected' : ''}" data-act="shoptab:items">Battle Pack</button>
      <button type="button" role="tab" aria-selected="${activeTab === 'manuals'}" class="chip sm ${activeTab === 'manuals' ? 'selected' : ''}" data-act="shoptab:manuals">Manuals</button>
    </div>
    ${body}
    <div class="actions wrap">
      ${button('colosseum', 'Versus Colosseum', 'btn gold')}
      ${button('arena', 'Battle Arena', 'btn')}
      ${button('play', 'Meadow Match', 'btn')}
    </div>
    ${button('home', 'Back to camp', 'btn wide')}
  `;
}

export function renderPlayHubModal(db) {
  const col = db.colosseum || { bestStreak: 0, colosseumWins: 0 };
  return `
    <p>Cozy rest-day activities! Earn <strong>Hearts, Stickers, Manuals, and Camp Decor</strong> — never workout XP.</p>
    <section class="card active-card">
      <h3>Versus Colosseum</h3>
      <p>Multi-Liftling 5-round Gauntlet Boss Ladder &amp; Async Plaza Versus squad challenges!</p>
      <div class="meta-row"><span class="pill accent">Streak: ${col.bestStreak || 0}/5</span><span class="pill">Wins: ${col.colosseumWins || 0}</span></div>
      ${button('colosseum', 'Enter Versus Colosseum', 'btn gold wide')}
    </section>
    <section class="card">
      <h3>Battle Arena</h3>
      <p>Unlimited scaled turn-based matches. Win Hearts, Journal Stickers, and bonus Training Manuals!</p>
      <div class="meta-row"><span class="pill">Wins: ${db.arenaWins || 0}</span><span class="pill accent">♥ ${db.hearts || 0}</span></div>
      ${button('arena', 'Enter Battle Arena', 'btn wide')}
    </section>
    <section class="card">
      <h3>Meadow Match</h3>
      <p>Relaxing memory card game. Find 4 pairs to earn +1 Heart anytime.</p>
      ${button('play', 'Play Meadow Match', 'btn wide')}
    </section>
    <section class="card">
      <h3>Camp Shop & Decor</h3>
      <p>Spend Hearts on Grove Treats, Clover Dew, cross-type Manuals, and Grove Camp decorations.</p>
      ${button('shop', 'Open Camp Shop', 'btn wide')}
    </section>
    ${button('home', 'Back to camp', 'btn wide')}
  `;
}
