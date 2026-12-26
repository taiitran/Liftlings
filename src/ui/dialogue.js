import { esc, beast, icon } from './kit.js';

function portraitMarkup(portrait, petIdx, petStage) {
  if (portrait === 'pet') {
    return `<div class="dlg-portrait">${beast(petIdx ?? 0, petStage ?? 0)}</div>`;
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
  if (portrait === 'rival') {
    return `<div class="dlg-portrait dlg-rival-ico">
      <svg width="42" height="42" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
        <path fill="#172738" d="M3 1h2v1h2V0h2v2h2V1h2v4h1v5h-2v4H4v-4H2V5h1z"/>
        <path fill="#1f2638" d="M4 2h8v3H4z"/>
        <path fill="#c94338" d="M4 5h8v2H4z"/>
        <path fill="#eec099" d="M4 7h8v4H4z"/>
        <path fill="#172738" d="M5 8h2v2H5zm4 0h2v2H9z"/>
        <path fill="#2a3c59" d="M4 11h8v3H4z"/>
        <path fill="#ffcf48" d="M6 12h4v1H6z"/>
      </svg>
    </div>`;
  }
  if (portrait === 'master') {
    return `<div class="dlg-portrait dlg-master-ico">
      <svg width="42" height="42" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
        <path fill="#172738" d="M3 2h10v3h1v6h-2v3H4v-3H2V5h1z"/>
        <path fill="#2b2436" d="M4 3h8v2H4z"/>
        <path fill="#ffcf48" d="M3 5h10v2H3z"/>
        <path fill="#f0c7a4" d="M4 7h8v4H4z"/>
        <path fill="#172738" d="M5 8h2v2H5zm4 0h2v2H9z"/>
        <path fill="#f5efe0" d="M4 11h8v3H4z"/>
        <path fill="#2e9e68" d="M6 11h4v3H6z"/>
      </svg>
    </div>`;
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

  const isReduced = () =>
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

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
    const { pet, stage } = getPet();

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
          ${portraitMarkup(line.portrait, pet, stage)}
          <div class="dlg-text-wrap">
            <p class="dlg-text">${esc(visible)}</p>
            <div class="dlg-foot">
              ${isLast && doneTyping && actionBtn
                ? `<button type="button" class="btn gold sm dlg-cta" data-dlg="cta">${esc(actionBtn.label)}</button>`
                : ''}
              <span class="dlg-prompt">${doneTyping ? (isLast ? 'Tap to close ▾' : 'Tap to continue ▸') : 'Tap to finish'}</span>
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
        if (promptEl) promptEl.textContent = idx === queue.length - 1 ? 'Tap to close ▾' : 'Tap to continue ▸';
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
      close(true);
    } else if (ev.key === ' ' || ev.key === 'Enter') {
      ev.preventDefault();
      advance();
    }
  }

  rootEl?.addEventListener('click', handleClick);
  if (typeof window !== 'undefined') window.addEventListener('keydown', handleKey);

  return {
    isOpen: () => active,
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
      if (typeof window !== 'undefined') window.removeEventListener('keydown', handleKey);
    }
  };
}
