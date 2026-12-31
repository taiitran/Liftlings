import { renderGoldCrown } from '../world/goldCrown.js';
import { STORY_MAPS } from '../world/maps.js';
import { CONTROL_MODES, directionFromAxes } from '../world/controls.js';
import { renderVirtualPad } from './battle.js';
import { button, esc, icon, renderTrainerAvatar, tool } from './kit.js';

export function renderGameShell(trainer, zone, {
  zoneDisplay = zone, plazaHud = '', plazaEmotes = '', pwaBadges = '', fullscreen = false
} = {}) {
  return `
    <main class="game-shell" aria-label="Liftlings overworld">
      <canvas id="world-canvas" aria-label="${esc(zone)} overworld map"></canvas>
      <div class="game-hud">
        <button type="button" data-act="card" class="trainer-pill" aria-label="Open Trainer Card">
          ${renderTrainerAvatar(trainer)}
          <span><strong>${esc(trainer.name)}</strong><small>${esc(zoneDisplay)}</small></span>
          <span class="trainer-crown-slot">${renderGoldCrown()}</span>
        </button>
        <nav aria-label="Game actions">
          ${tool('wlog', 'Workout Lab', 'weight')}
          ${tool('pause', 'Pause Menu', 'menu')}
          ${tool('settings', 'Settings', 'settings')}
          <button type="button" class="square" data-act="fullscreen" title="Fullscreen" aria-label="Fullscreen" aria-pressed="${fullscreen}">${icon('fullscreen')}</button>
        </nav>
      </div>
      <div id="pwa-bar" class="pwa-bar game-pwa" aria-live="polite">${pwaBadges}</div>
      ${plazaHud}
      ${plazaEmotes}
      <div id="world-controls"></div>
      <button type="button" id="world-interaction" hidden>
        <span data-prompt-label></span><kbd class="interaction-button">A / Space</kbd><kbd class="interaction-tap">Tap</kbd>
      </button>
    </main>`;
}

export function renderPauseMenu(mapId, quest = '') {
  return `
    <nav class="pause-menu" aria-label="Pause Menu">
      ${button('card', 'Trainer Card')}
      ${button('party', 'Party')}
      ${button('guide', 'Field Guide')}
      ${button('shoptab:items', 'Bag')}
      ${button('wardrobe', 'Wardrobe')}
      ${button('certificates', 'Certificates')}
      ${button('settings', 'Settings')}
      ${button('wlog', 'Workout Lab')}
      ${STORY_MAPS.includes(mapId) ? `
        ${button('sail:spawn-hub', 'Travel to Spawn Hub', 'btn gold')}
        ${button(mapId === 'island' ? 'sail:grove-camp' : 'sail:island', mapId === 'island' ? 'Return to Grove Camp' : 'Sail to Island')}
        ${button('sail:grove-plaza', 'Grove Plaza')}` : ''}
      ${button('colosseum', 'Colosseum')}
      ${button('regions', 'Regions')}
      ${button('frontier', 'Wild Frontier')}
      ${button('plan', 'Training Plan')}
      ${button('qtrain', 'Next Training Visit')}
    </nav>
    ${quest}`;
}

export function renderControlModeSelector(selected, allowOff) {
  return `
    <label class="game-control-setting" for="game-control-mode">
      <span>Control Mode</span>
      <select id="game-control-mode">
        ${Object.entries(CONTROL_MODES).filter(([id]) => id !== 'off' || allowOff)
          .map(([id, label]) => `<option value="${id}"${id === selected ? ' selected' : ''}>${label}</option>`).join('')}
      </select>
    </label>
    <p class="small-note">Arrows / WASD to move, Space / Enter to interact, Esc / X to go back. Controllers use the left stick or D-Pad, A, B, and Start.</p>`;
}

export function mountOverworldPad(root, onDirection, onAction) {
  let pointerId = null;
  let stick = null;

  function resetPointer() {
    if (pointerId === null) return;
    stick?.style.removeProperty('--stick-x');
    stick?.style.removeProperty('--stick-y');
    const captured = pointerId;
    pointerId = stick = null;
    if (root.hasPointerCapture(captured)) root.releasePointerCapture(captured);
    onDirection(null);
  }

  function moveStick(event) {
    const rect = stick.getBoundingClientRect();
    const radius = rect.width / 2;
    const x = (event.clientX - rect.left - radius) / radius;
    const y = (event.clientY - rect.top - radius) / radius;
    const stretch = Math.max(1, Math.hypot(x, y));
    stick.style.setProperty('--stick-x', `${x * 27 / stretch}px`);
    stick.style.setProperty('--stick-y', `${y * 27 / stretch}px`);
    onDirection(directionFromAxes(x, y));
  }

  root.addEventListener('pointerdown', event => {
    if (pointerId !== null || event.button !== 0) return;
    const direction = event.target.closest('.prb-dp')?.dataset.vpad;
    const joystick = event.target.closest('.world-stick');
    if (!direction && !joystick) return;
    event.preventDefault();
    pointerId = event.pointerId;
    stick = joystick;
    root.setPointerCapture(pointerId);
    if (stick) moveStick(event);
    else onDirection(direction);
  });
  root.addEventListener('pointermove', event => {
    if (event.pointerId === pointerId && stick) moveStick(event);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    root.addEventListener(type, event => {
      if (event.pointerId === pointerId) resetPointer();
    });
  }
  root.addEventListener('contextmenu', event => event.preventDefault());
  root.addEventListener('click', event => {
    const input = event.target.closest('[data-vpad]')?.dataset.vpad;
    if (!input) return;
    if (['confirm', 'cancel', 'menu'].includes(input)) onAction(input);
    else if (!event.detail) {
      onDirection(input);
      onDirection(null);
    }
  });

  return mode => {
    resetPointer();
    root.dataset.controlMode = mode;
    root.innerHTML = mode === 'dpad' || mode === 'joystick' ? renderVirtualPad({ joystick: mode === 'joystick' }) : '';
  };
}
