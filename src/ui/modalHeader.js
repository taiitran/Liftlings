import { button, esc, tool } from './kit.js';

export function renderModalHeader(title, { canGoBack = false, saveAction = '', backAction = 'modalback' } = {}) {
  return '<div class="line top modal-navigation">' + (canGoBack ? tool(backAction, 'Back', 'back') : '')
    + '<h2 id="dt">' + esc(title) + '</h2>'
    + (saveAction ? button(saveAction, 'Save', 'btn gold sm') : '') + tool('close', 'Close', 'cross') + '</div>';
}
