import { getStarterSpeciesId } from '../data/creatures.js';
import { CHARACTERS } from '../data/sprites.js';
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
  if (portrait === 'rival' || portrait === 'coach' || Object.hasOwn(CHARACTERS, portrait)) {
    return `<div class="dlg-portrait">${npcAvatar(portrait === 'coach' ? 'band-ember' : portrait, rival || archetype)}</div>`;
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
  let choices = [];
  let selected = 0;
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
    choices = [];
    active = false;
    closedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (rootEl) {
      rootEl.innerHTML = '';
      rootEl.hidden = true;
      delete rootEl.dataset?.choices;
    }
    if (wasActive && cb) cb({ skipped });
  }

  function currentLine() {
    return queue[idx] || null;
  }

  function choicesReady() {
    return choices.length && idx === queue.length - 1 && shownChars >= String(currentLine()?.text || '').length;
  }

  function choose(index) {
    if (!choicesReady() || !choices[index]) return;
    const { onSelect } = choices[index];
    close(false);
    onSelect?.();
  }

  function navigate(dir) {
    if (!choicesReady()) return;
    selected = (selected + (dir === 'up' || dir === 'left' ? -1 : 1) + choices.length) % choices.length;
    const buttons = rootEl?.querySelectorAll('[data-dlg="choice"]');
    buttons?.forEach((button, i) => button.dataset.selected = String(i === selected));
    buttons?.[selected]?.focus({ preventScroll: true });
  }

  function renderFrame() {
    const line = currentLine();
    if (!line || !rootEl) return;
    const fullText = String(line.text || '');
    const visible = fullText.slice(0, shownChars);
    const doneTyping = shownChars >= fullText.length;
    const isLast = idx === queue.length - 1;


    rootEl.hidden = false;
    if (choices.length) rootEl.dataset.choices = 'true';
    else delete rootEl.dataset?.choices;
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
              ${choicesReady() ? `<div class="dlg-choices" role="group" aria-label="Programs">
                ${choices.map((choice, i) => `<button type="button" class="btn sm" data-dlg="choice"
                  data-choice="${i}" data-selected="${i === selected}">${esc(choice.label)}</button>`).join('')}
              </div>` : `<span class="dlg-prompt">${promptText(doneTyping, isLast)}</span>`}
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
        if (idx === queue.length - 1 && (actionBtn || choices.length)) renderFrame();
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
    if (choicesReady()) choose(selected);
    else if (idx < queue.length - 1) {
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
    } else if (action === 'choice') {
      choose(Number(btn.dataset.choice));
    } else if (action === 'cta') {
      const fn = actionBtn?.onClick;
      close(false);
      if (fn) fn();
    } else if (!choicesReady()) {
      advance();
    }
  }

  function handleKey(ev) {
    if (!active) return;
    if (ev.key === 'Escape' || (choices.length && ['b', 'x'].includes(ev.key.toLowerCase()))) {
      ev.preventDefault();
      ev.stopImmediatePropagation?.();
      close(true);
    } else if (choices.length && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(ev.key)) {
      ev.preventDefault();
      ev.stopImmediatePropagation?.();
      navigate(ev.key.slice(5).toLowerCase());
    } else if (ev.key === ' ' || ev.key === 'Enter') {
      ev.preventDefault();
      ev.stopImmediatePropagation?.();
      if (choices.length && ev.repeat) return;
      const button = ev.target?.closest?.('[data-dlg="choice"]');
      if (button) choose(Number(button.dataset.choice));
      else advance();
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
    play(lines, { onDone = null, action = null, choices: options = [] } = {}) {
      if (!Array.isArray(lines) || !lines.length) {
        if (onDone) onDone({ skipped: false });
        return;
      }
      clearTimer();
      queue = lines.slice();
      idx = 0;
      onDoneCb = onDone;
      actionBtn = action;
      choices = options;
      selected = 0;
      active = true;
      startTyping();
    },
    advance,
    navigate,
    hasChoices: () => active && choices.length > 0,
    close,
    destroy() {
      clearTimer();
      rootEl?.removeEventListener('click', handleClick);
      if (typeof window !== 'undefined') window.removeEventListener('keydown', handleKey, true);
    }
  };
}
