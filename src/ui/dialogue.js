import { getStarterSpeciesId } from '../data/creatures.js';
import { esc, partnerImage, npcAvatar, icon } from './kit.js';

function portraitMarkup(portrait, { pet, stage, lead, accessory, rival, archetype }) {
  if (portrait === 'pet') {
    return `<div class="dlg-portrait">${partnerImage({ speciesId: lead || getStarterSpeciesId(pet, stage), accessory })}</div>`;
  }
  if (portrait === 'badge') {
    return `<div class="dlg-portrait dlg-badge-ico">
      <svg width="42" height="42" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
        <path fill="#172738" d="M5 1h6v1h2v2h1v6h-1v2h-2v2H9v1H7v-1H5v-2H3v-2H2V4h1V2h2z"/>
        <path fill="#ffcf48" d="M5 2h6v1h1v2h1v4h-1v2h-2v1H6v-1H4V9H3V5h1V3h1z"/>
        <path fill="#fff6b8" d="M5 3h6v1h1v2h-1V4H5z"/>
        <path fill="#e45b51" d="M7 5h2v2h2v2H9v2H7V9H5V7h2z"/>
      </svg>
    </div>`;
  }
  if (['rival', 'master', 'professor', 'captain'].includes(portrait)) {
    return `<div class="dlg-portrait">${npcAvatar(portrait, rival || archetype)}</div>`;
  }
  return `<div class="dlg-portrait dlg-sign-ico">${icon('map', 34, '#216456')}</div>`;
}

export function createDialogueController({ rootEl, getPet = () => ({ pet: 0, stage: 0 }) }) {
  let queue = [];
  let idx = 0;
  let shownChars = 0;
  let timer = null;
  let onDoneCb = null;
  let actionBtn = null;
  let active = false;
  let closedAt = 0;

  const isReduced = () =>
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  const isDesktopPointer = () =>
    typeof window !== 'undefined' && window.matchMedia?.('(hover: hover) and (pointer: fine)')?.matches;

  function promptText(doneTyping, isLast) {
    if (!doneTyping) return isDesktopPointer() ? 'Press Space / Tap to finish' : 'Tap to finish';
    if (isLast) return isDesktopPointer() ? 'Press Space / Tap to close ▾' : 'Tap to close ▾';
    return isDesktopPointer() ? 'Press Space / Tap to continue ▸' : 'Tap to continue ▸';
  }

  function clearTimer() {
    if (timer != null) {
      clearInterval(timer);
      timer = null;
    }
  }

  function close(skipped = false) {
    clearTimer();
    const cb = onDoneCb;
    const wasActive = active;
    queue = [];
    idx = 0;
    shownChars = 0;
    onDoneCb = null;
    actionBtn = null;
    active = false;
    closedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (rootEl) {
      rootEl.innerHTML = '';
      rootEl.hidden = true;
    }
    if (wasActive && cb) cb({ skipped });
  }

  function currentLine() {
    return queue[idx] || null;
  }

  function renderFrame() {
    const line = currentLine();
    if (!line || !rootEl) return;
    const fullText = String(line.text || '');
    const visible = fullText.slice(0, shownChars);
    const doneTyping = shownChars >= fullText.length;
    const isLast = idx === queue.length - 1;


    rootEl.hidden = false;
    rootEl.innerHTML = `
      <div class="dlg-box panel" role="dialog" aria-live="polite" aria-label="${esc(line.speaker || 'Dialogue')}">
        <div class="dlg-top">
          <div class="dlg-speaker-row">
            <span class="dlg-nameplate">${esc(line.speaker || 'Guide')}</span>
            ${line.role ? `<span class="dlg-role">${esc(line.role)}</span>` : ''}
          </div>
          <div class="dlg-controls">
            <span class="dlg-count">${idx + 1}/${queue.length}</span>
            <button type="button" class="dlg-skip" data-dlg="skip">Skip</button>
          </div>
        </div>
        <div class="dlg-body" data-dlg="advance">
          ${portraitMarkup(line.portrait, getPet())}
          <div class="dlg-text-wrap">
            <p class="dlg-text">${esc(visible)}</p>
            <div class="dlg-foot">
              ${isLast && doneTyping && actionBtn
                ? `<button type="button" class="btn gold sm dlg-cta" data-dlg="cta">${esc(actionBtn.label)}</button>`
                : ''}
              <span class="dlg-prompt">${promptText(doneTyping, isLast)}</span>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function startTyping() {
    clearTimer();
    const line = currentLine();
    if (!line) return;
    const len = String(line.text || '').length;
    if (isReduced()) {
      shownChars = len;
      renderFrame();
      return;
    }
    shownChars = 0;
    renderFrame();
    timer = setInterval(() => {
      shownChars = Math.min(len, shownChars + 2);
      const textEl = rootEl?.querySelector('.dlg-text');
      const promptEl = rootEl?.querySelector('.dlg-prompt');
      if (textEl) textEl.textContent = String(line.text || '').slice(0, shownChars);
      if (shownChars >= len) {
        clearTimer();
        if (promptEl) promptEl.textContent = promptText(true, idx === queue.length - 1);
        if (idx === queue.length - 1 && actionBtn) renderFrame();
      }
    }, 28);
  }

  function advance() {
    const line = currentLine();
    if (!line) return;
    const len = String(line.text || '').length;
    if (shownChars < len) {
      clearTimer();
      shownChars = len;
      renderFrame();
      return;
    }
    if (idx < queue.length - 1) {
      idx++;
      startTyping();
    } else {
      close(false);
    }
  }

  function handleClick(ev) {
    const btn = ev.target.closest('[data-dlg]');
    if (!btn || !active) return;
    ev.stopPropagation();
    const action = btn.dataset.dlg;
    if (action === 'skip') {
      close(true);
    } else if (action === 'cta') {
      const fn = actionBtn?.onClick;
      close(false);
      if (fn) fn();
    } else {
      advance();
    }
  }

  function handleKey(ev) {
    if (!active) return;
    if (ev.key === 'Escape') {
      ev.preventDefault();
      ev.stopImmediatePropagation?.();
      close(true);
    } else if (ev.key === ' ' || ev.key === 'Enter') {
      ev.preventDefault();
      ev.stopImmediatePropagation?.();
      advance();
    }
  }

  rootEl?.addEventListener('click', handleClick);
  if (typeof window !== 'undefined') window.addEventListener('keydown', handleKey, true);

  return {
    isOpen: () => active,
    justClosed: () => {
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      return !active && closedAt > 0 && (now - closedAt) < 220;
    },
    play(lines, { onDone = null, action = null } = {}) {
      if (!Array.isArray(lines) || !lines.length) {
        if (onDone) onDone({ skipped: false });
        return;
      }
      clearTimer();
      queue = lines.slice();
      idx = 0;
      onDoneCb = onDone;
      actionBtn = action;
      active = true;
      startTyping();
    },
    advance,
    close,
    destroy() {
      clearTimer();
      rootEl?.removeEventListener('click', handleClick);
      if (typeof window !== 'undefined') window.removeEventListener('keydown', handleKey, true);
    }
  };
}
