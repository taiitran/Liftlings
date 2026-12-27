import { button, esc } from './kit.js';

export function renderAccountModal({
  db,
  configured = false,
  online = true,
  user = null,
  syncState = null,
  authError = '',
  busy = false
} = {}) {
  const pendingCount = (db?.raidState?.pendingStrikes || []).length;

  let statusPill = '<span class="pill match">Local-First Mode</span>';
  if (configured && user) {
    statusPill = online
      ? '<span class="pill match">Cloud Synced</span>'
      : '<span class="pill offline-inline">Signed in · Offline</span>';
  } else if (configured && !online) {
    statusPill = '<span class="pill offline-inline">Offline · Saves Locally</span>';
  } else if (configured) {
    statusPill = '<span class="pill">Anonymous (Local)</span>';
  }

  let body = '';

  if (syncState?.status === 'conflict' || syncState?.status === 'download-cloud') {
    const loc = syncState.localSummary || {};
    const cld = syncState.cloudSummary || {};
    body = `
      <section class="card err-card" role="alert">
        <h3>${syncState.status === 'conflict' ? 'Save Conflict Detected' : 'Cloud Save Found'}</h3>
        <p class="small-note">Review both saves before overwriting. You can download a JSON backup first.</p>
        <div class="sync-compare">
          <div class="sync-box">
            <strong>This Device</strong>
            <span class="small-note">Lv. ${loc.level || 1} · ${loc.visits || 0} visits</span>
            <span class="small-note">${loc.totalBadges || 0} badges · ♥ ${loc.hearts || 0}</span>
          </div>
          <div class="sync-box">
            <strong>Cloud Save</strong>
            <span class="small-note">Lv. ${cld.level || 1} · ${cld.visits || 0} visits</span>
            <span class="small-note">${cld.totalBadges || 0} badges · ♥ ${cld.hearts || 0}</span>
          </div>
        </div>
        <div class="actions wrap" style="margin-top:10px">
          ${button('export', 'Download Backup First', 'btn sm wide')}
          ${button('syncpush', 'Keep Local & Upload', 'btn gold sm')}
          ${button('syncpull', 'Download Cloud', 'btn sm')}
          ${button('synccancel', 'Cancel', 'link')}
        </div>
      </section>
    `;
  } else if (user) {
    body = `
      <section class="card ok-card">
        <h3>Signed in to Guild Cloud</h3>
        <p><strong>${esc(user.email || 'Guild Trainer')}</strong></p>
        <p class="small-note">Private workout logs are strictly private to your account. Only your public Trainer Card summary appears in Grove Plaza.</p>
        <div class="actions wrap" style="margin-top:10px">
          ${button('syncnow', busy ? 'Syncing…' : 'Sync Save Now', 'btn gold')}
          ${button('authsignout', 'Sign Out', 'btn')}
        </div>
      </section>
    `;
  } else if (!configured) {
    body = `
      <section class="card active-card">
        <h3>Local Plaza Preview Mode</h3>
        <p>Cloud servers aren't configured in this build yet — so Liftlings runs <strong>100% locally and offline</strong> with friendly Guild Trainers in Grove Plaza and a local weekly World Boss tracker!</p>
        <p class="small-note">To enable live multiplayer accounts later, add <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> (see <code>.env.example</code> and <code>supabase/schema.sql</code>).</p>
      </section>
    `;
  } else {
    body = `
      <section class="card">
        <h3>Optional Guild Account</h3>
        <p class="small-note">Playing offline anonymously is always the default — zero login walls! Sign in only if you want cloud backup and live multiplayer Grove Plaza.</p>
        ${authError ? `<p class="warn">${esc(authError)}</p>` : ''}
        <label>Email
          <input id="guild-email" type="email" autocomplete="email" placeholder="you@example.com">
        </label>
        <label>Password (6+ characters)
          <input id="guild-password" type="password" autocomplete="current-password" placeholder="••••••">
        </label>
        <div class="actions wrap" style="margin-top:10px">
          ${button('authsignin', busy ? 'Please wait…' : 'Sign In', 'btn gold')}
          ${button('authsignup', 'Create Account', 'btn')}
        </div>
      </section>
    `;
  }

  return `
    <div class="line card wrap">
      <span><strong>Guild Cloud Status</strong></span>
      ${statusPill}
    </div>
    ${pendingCount > 0 ? `
      <div class="card">
        <div class="line wrap">
          <span><strong>${pendingCount} queued Raid ${pendingCount === 1 ? 'Strike' : 'Strikes'}</strong></span>
          <span class="pill accent">Pending sync</span>
        </div>
        <p class="small-note">Workouts logged offline will submit their flat 100-damage Raid Strike automatically when signed in and back online — never double-counted.</p>
      </div>
    ` : ''}
    ${body}
    <div class="actions wrap">
      ${button('export', 'Download Local Backup', 'btn')}
      ${button('sail:grove-plaza', 'Visit Grove Plaza', 'btn')}
    </div>
    ${button('home', 'Back to camp', 'btn wide')}
  `;
}
