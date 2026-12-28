import { getTrainerRank } from '../state/selectors.js';
import { button, esc, tool } from './kit.js';

const TITLES = {
  signup: 'Create Guild Account', signin: 'Sign In', forgot: 'Reset Password',
  'signup-code': 'Verify Your Email', 'recovery-code': 'Enter Recovery Code',
  password: 'Change Password', 'reset-password': 'Set New Password',
  email: 'Change Email Address', 'email-code': 'Confirm Email Change', signout: 'Sign Out',
  link: 'Link This Device’s Save'
};

const action = (view, label, css = 'btn') => button('guildopen:' + view, label, css);

function emailField(label, value = '', autocomplete = 'email') {
  return `<label>${label}<input name="email" type="email" autocomplete="${autocomplete}" autocapitalize="none" spellcheck="false" value="${esc(value)}"></label>`;
}

function passwordField(label, name, autocomplete, showToggle = false) {
  return `<label for="guild-${name}">${label}</label>
    <div class="guild-password">
      <input id="guild-${name}" name="${name}" type="password" autocomplete="${autocomplete}">
      ${showToggle ? `<button type="button" class="link guild-visibility" data-act="guildvisibility:${name}" aria-controls="guild-${name}" aria-label="Show ${name === 'confirm' ? 'confirm password' : 'password'}" aria-pressed="false">Show</button>` : ''}
    </div>`;
}

function codeField() {
  return '<label>6-digit code<input class="guild-code" name="code" type="text" inputmode="numeric" autocomplete="one-time-code" autocapitalize="none" spellcheck="false" placeholder="000000"></label>';
}

function feedback({ error = '', message = '' }) {
  return `<p class="guild-error" data-guild-error role="alert"${error ? '' : ' hidden'}>${esc(error)}</p>
    <p class="guild-message" data-guild-message role="status"${message ? '' : ' hidden'}>${esc(message)}</p>`;
}

function renderForm(state, options) {
  const { view, email, verified } = state;
  const { user, configured, online, resendSeconds } = options;
  let fields = '';
  let submit = TITLES[view];
  let extra = '';
  let introduction = '';

  if (view === 'signup' || view === 'signin') {
    fields = emailField('Email', email, 'username') + passwordField(view === 'signup' ? 'Password (6+ characters)' : 'Password',
      'password', view === 'signup' ? 'new-password' : 'current-password', true);
    if (view === 'signin') extra = action('forgot', 'Forgot password?', 'link');
  } else if (view === 'forgot') {
    introduction = 'Enter the email for your Guild Account.';
    fields = emailField('Email', email);
    submit = 'Send Recovery Code';
  } else if (view === 'email') {
    introduction = `Current email: ${user?.email || ''}. Start with the code sent to your new address.`;
    fields = emailField('New email');
    submit = 'Send Confirmation Code';
  } else if (view.endsWith('-code')) {
    introduction = verified ? 'Your code was accepted. Check the email change to continue.'
      : view === 'recovery-code' ? `If ${email} has a Guild Account, a recovery code is on its way.`
      : `Enter the code sent to ${email}.`;
    fields = verified ? '' : codeField();
    submit = verified ? 'Check Email Change' : 'Verify Code';
    if (view !== 'email-code') {
      extra = `<button type="button" class="link" data-act="guildresend"${resendSeconds || !online ? ' disabled' : ''}>${resendSeconds ? `Resend Code (${resendSeconds}s)` : 'Resend Code'}</button>`;
    }
  } else if (view === 'password' || view === 'reset-password') {
    fields = passwordField('New password (6+ characters)', 'password', 'new-password', true)
      + passwordField('Confirm password', 'confirm', 'new-password', true);
    submit = 'Save New Password';
  } else if (view === 'signout') {
    introduction = 'Your workouts and progress will stay on this device. You can keep playing as a Guest.';
    submit = 'Sign Out & Keep Save';
  } else if (view === 'link') {
    introduction = 'Sync this device’s workouts and progress to your current Guild Account. The saves will be combined.';
    submit = 'Link & Sync Save';
  }

  const unavailable = !configured ? 'Guild accounts are unavailable in this build.'
    : !online && !['signout', 'link'].includes(view) ? 'You’re offline. You can continue when you’re back online.' : '';
  return `<section class="card guild-card" aria-labelledby="guild-form-title">
    <h3 id="guild-form-title" tabindex="-1">${TITLES[view]}</h3>
    ${introduction ? `<p class="small-note guild-address">${esc(introduction)}</p>` : ''}
    ${feedback(state)}
    <p class="small-note" data-guild-unavailable${unavailable ? '' : ' hidden'}>${unavailable}</p>
    <form data-guild-form novalidate>
      ${fields}
      <button type="submit" class="btn gold wide" data-guild-submit${unavailable ? ' disabled' : ''}>${submit}</button>
    </form>
    ${extra}
  </section>`;
}

export function renderWelcome(state, options) {
  const home = state.view === 'account';
  return `<main class="guild-welcome">
    <section class="panel guild-welcome-panel" aria-labelledby="guild-welcome-title">
      ${!home && state.view !== 'reset-password' ? `<div class="guild-welcome-back">${tool('guildback', 'Back', 'back')}</div>` : ''}
      <div class="guild-welcome-intro">
        <div class="guild-starters" aria-hidden="true"><img src="./00.png" alt=""><img src="./01.png" alt=""><img src="./02.png" alt=""></div>
        <h1 id="guild-welcome-title" tabindex="-1">Liftlings Guild</h1>
        ${home ? '<p>Welcome, Trainer! A Guild Account keeps your adventure in sync across devices.</p>' : ''}
      </div>
      ${home ? `<div class="guild-choices">
        ${action('signup', 'Create Guild Account', 'btn gold wide')}
        ${action('signin', 'Sign In', 'btn wide')}
        ${button('guildguest', 'Continue as Guest (Offline)', 'btn wide')}
      </div>` : renderForm(state, options)}
    </section>
  </main>`;
}

export const SYNC_LABELS = { synced: 'Synced', syncing: 'Syncing…', offline: 'Offline — queued', error: 'Sync error' };

export function renderSyncStatus(sync = {}) {
  const { status, lastSyncedAt, message, needsLink } = sync;
  const date = lastSyncedAt ? new Date(lastSyncedAt) : null;
  return `<div class="line wrap"><strong>Cloud Sync Status</strong>
      <span class="pill ${status === 'synced' ? 'match' : status === 'error' ? 'accent' : ''}">${SYNC_LABELS[status] || SYNC_LABELS.syncing}</span>
    </div>
    <p class="small-note">${date ? `Last synced <time datetime="${date.toISOString()}">${esc(date.toLocaleString())}</time>` : 'Waiting for the first sync.'}</p>
    ${message ? `<p class="small-note">${esc(message)}</p>` : ''}
    ${needsLink ? action('link', 'Review Local Save', 'btn sm') :
      '<button type="button" class="btn sm" data-act="syncnow">Sync Now</button>'}`;
}

export function renderAccountModal(state, options) {
  if (state.view !== 'account') return renderForm(state, options);
  const { db, user, sync, configured } = options;
  const pending = db.raidState?.pendingStrikes?.length || 0;
  return `
    ${feedback(state)}
    ${user ? `<section class="card active-card guild-card">
      <h3>${esc(db.trainerName)} · ${esc(getTrainerRank(db).name)}</h3>
      <p class="small-note">Signed in to the Guild</p>
      <p class="guild-address"><strong>${esc(user.email)}</strong></p>
      <div class="guild-sync"><div id="guild-sync-status" aria-live="polite">${renderSyncStatus(sync)}</div></div>
      <div class="guild-choices">
        ${action('password', 'Change Password', 'btn sm wide')}
        ${action('email', 'Change Email Address', 'btn sm wide')}
        ${action('signout', 'Sign Out', 'btn sm wide')}
      </div>
    </section>` : `<section class="card active-card guild-card">
      <h3>Playing as Guest (Local Device Only)</h3>
      <p>Your workouts, regions, and custom exercises stay on this device until you link a Guild Account.</p>
      ${configured ? '' : '<p class="small-note">Guild accounts are unavailable in this build.</p>'}
      <div class="guild-choices">
        ${action('signup', 'Create Account & Sync Save', 'btn gold wide')}
        ${action('signin', 'Sign In', 'btn wide')}
      </div>
    </section>`}
    ${pending ? `<p class="small-note">${pending} queued Raid ${pending === 1 ? 'Strike' : 'Strikes'} will sync when signed in and online.</p>` : ''}
    <div class="guild-choices">
      ${button('export', 'Download Local Backup', 'btn sm wide')}
      ${db.pet != null ? button('sail:grove-plaza', 'Visit Grove Plaza', 'btn sm wide') : ''}
    </div>`;
}

export function togglePasswordVisibility(input, toggle) {
  if (!input || !toggle) return;
  const visible = input.type === 'password';
  input.type = visible ? 'text' : 'password';
  toggle.textContent = visible ? 'Hide' : 'Show';
  toggle.setAttribute('aria-pressed', String(visible));
  toggle.setAttribute('aria-label', (visible ? 'Hide ' : 'Show ') + (input.name === 'confirm' ? 'confirm password' : 'password'));
}
