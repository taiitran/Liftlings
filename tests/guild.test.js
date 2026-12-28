import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getRegionById } from '../src/data/plans/index.js';
import { createAuthService } from '../src/net/auth.js';
import { CLOUD_SYNC_KEY, createCloudSync } from '../src/net/cloudSync.js';
import { GUEST_MODE_KEY, shouldShowWelcome } from '../src/state/guild.js';
import { CHAPTERS } from '../src/data/campaign.js';
import { getCampaign } from '../src/state/campaign.js';
import { createDefaultSave, SAVE_KEY, SAVE_SCHEMA_VERSION, migrateSave } from '../src/state/schema.js';
import { getCount } from '../src/state/selectors.js';
import { createStore } from '../src/state/store.js';
import { renderAccountModal, renderWelcome, togglePasswordVisibility } from '../src/ui/account.js';
import { createAuthFlow } from '../src/ui/authFlow.js';

const email = 'trainer@example.test';
const nextEmail = 'new@example.test';
const user = { id: 'trainer-1', email };
const session = { user };
const ok = (data = {}) => ({ data, error: null });
const baseTime = Date.parse('2026-12-27T12:00:00.000Z');

function memory(seed = {}) {
  const values = new Map(Object.entries(seed));
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value))
  };
}

function authFixture(responses) {
  const calls = [];
  const client = { auth: Object.fromEntries(Object.entries(responses).map(([method, response]) =>
    [method, async (...args) => {
      calls.push([method, ...args]);
      return typeof response === 'function' ? response(...args) : response;
    }])) };
  let time = baseTime;
  const service = createAuthService({ client });
  return { calls, service, advance: ms => { time += ms; }, flow: createAuthFlow(service, { now: () => time }) };
}

function workout(offset, notes = '') {
  return { time: baseTime + offset, sets: { '0.0': { lb: '12', rep: '8', done: true } }, notes, short: false };
}

const exercise = id => ({
  id, name: id, primaryMuscle: 'arms', secondaryMuscles: [], defaultRepRange: [8, 12], swapTags: []
});

const region = id => ({ ...getRegionById(), id, title: id, regionName: id });
const save = fields => migrateSave({ ...createDefaultSave(), ...fields });
const row = (saveJson, offset = 0) => ({
  user_id: user.id, schema_version: saveJson.schemaVersion || 1, save_json: JSON.parse(JSON.stringify(saveJson)), updated_at: new Date(baseTime + offset).toISOString()
});

test('welcome appears only before a session, Guest selection, or local progress', () => {
  const blank = createDefaultSave();
  assert.equal(shouldShowWelcome({ save: blank }), true);
  assert.equal(shouldShowWelcome({ user, save: blank }), false);
  const storage = memory({ [GUEST_MODE_KEY]: 'true' });
  assert.equal(shouldShowWelcome({ guestMode: storage.getItem(GUEST_MODE_KEY) === 'true', save: blank }), false);
  for (const legacy of [
    { logs: { '0A': workout(1) } },
    { logs: {}, regionProgress: { timber: { logs: { '0A': workout(1) } } } },
    { logs: {}, customRegions: [region('trainer-trail')] },
    { logs: {}, customExercises: [exercise('trainer-curl')] },
    { logs: {}, petXp: 100 },
    { logs: {}, pet: 0 }
  ]) {
    const existing = createStore(memory({ [SAVE_KEY]: JSON.stringify(legacy) }));
    assert.equal(shouldShowWelcome({ save: existing.getDb() }), false);
  }
  const html = renderWelcome({ view: 'account' }, {});
  for (const label of ['Create Guild Account', 'Sign In', 'Continue as Guest (Offline)']) assert.ok(html.includes(label));
});

test('signup validates password, verifies a pasted code and enforces a 60-second resend cooldown', async () => {
  const { flow, calls, advance } = authFixture({
    signUp: ok({ user }), resend: ok(), verifyOtp: ok({ user, session })
  });
  flow.open('signup');
  assert.equal((await flow.submit({ email, password: 'short' })).ok, false);
  assert.equal(calls.length, 0);
  assert.equal((await flow.submit({ email: ' ' + email + ' ', password: 'password' })).ok, true);
  assert.equal(flow.getState().view, 'signup-code');
  assert.equal(flow.getState().email, email);
  assert.equal(flow.resendSeconds(), 60);
  assert.equal((await flow.resend()).ok, false);
  advance(59_500);
  assert.equal(flow.resendSeconds(), 1);
  advance(500);
  assert.equal((await flow.resend()).ok, true);
  assert.equal(flow.resendSeconds(), 60);
  const form = renderWelcome(flow.getState(), { configured: true, online: true, resendSeconds: 60 });
  assert.match(form, /inputmode="numeric" autocomplete="one-time-code"/);
  assert.match(form, /Resend Code \(60s\)/);
  assert.equal((await flow.submit({ code: '01234' })).ok, false);
  assert.equal((await flow.submit({ code: ' 01 2345\n' })).user, user);
  assert.deepEqual(calls, [
    ['signUp', { email, password: 'password' }],
    ['resend', { type: 'signup', email }],
    ['verifyOtp', { email, token: '012345', type: 'email' }]
  ]);
  assert.equal(flow.getState().view, 'account');
});

test('immediate signup session and password sign-in enter the Guild without a code', async () => {
  const { flow, calls } = authFixture({ signUp: ok({ session }), signInWithPassword: ok({ session }) });
  for (const view of ['signup', 'signin']) {
    flow.open(view);
    assert.equal((await flow.submit({ email, password: 'password' })).user, user);
    assert.equal(flow.getState().view, 'account');
  }
  assert.deepEqual(calls.map(([method]) => method), ['signUp', 'signInWithPassword']);
});

test('recovery requests and resends the code, verifies it, and validates both password fields', async () => {
  const { flow, calls, advance } = authFixture({
    resetPasswordForEmail: ok(), verifyOtp: ok({ session }), updateUser: ok({ user })
  });
  flow.open('forgot');
  await flow.submit({ email });
  assert.equal(flow.getState().view, 'recovery-code');
  assert.equal(flow.resendSeconds(), 60);
  assert.equal((await flow.resend()).ok, false);
  advance(60_000);
  await flow.resend();
  assert.equal(flow.resendSeconds(), 60);
  assert.equal((await flow.submit({ code: '123456' })).recoveryUser, user);
  assert.equal(flow.getState().view, 'reset-password');
  assert.equal((await flow.submit({ password: 'password', confirm: 'different' })).ok, false);
  const updated = await flow.submit({ password: 'password', confirm: 'password' });
  assert.equal(updated.completed, true);
  assert.equal(flow.getState().message, 'Password updated!');
  assert.deepEqual(calls, [
    ['resetPasswordForEmail', email], ['resetPasswordForEmail', email],
    ['verifyOtp', { email, token: '123456', type: 'recovery' }],
    ['updateUser', { password: 'password' }]
  ]);
});

for (const secure of [false, true]) {
  test(`email change handles ${secure ? 'both inboxes when secure email change is enabled' : 'a single verification'}`, async () => {
    let verified = false;
    const { flow, calls } = authFixture({
      updateUser: ok({ user }),
      verifyOtp: ({ email: target }) => {
        if (target === email || !secure) verified = true;
        // The first secure confirmation can return success without a new session.
        return ok(verified ? { session } : {});
      },
      getUser: () => ok({ user: verified ? { ...user, email: nextEmail } : { ...user, new_email: nextEmail } })
    });
    flow.open('email');
    await flow.submit({ email: nextEmail }, user);
    assert.equal(flow.getState().email, nextEmail);
    let result = await flow.submit({ code: '234567' }, user);
    if (secure) {
      assert.equal(flow.getState().view, 'email-code');
      assert.equal(flow.getState().email, email);
      assert.match(flow.getState().message, /First email confirmed.*other email address/);
      result = await flow.submit({ code: '345678' }, user);
    }
    assert.equal(result.user.email, nextEmail);
    assert.equal(flow.getState().message, 'Email updated!');
    const expected = [
      ['updateUser', { email: nextEmail }],
      ['verifyOtp', { email: nextEmail, token: '234567', type: 'email_change' }],
      ['getUser']
    ];
    if (secure) expected.push(['verifyOtp', { email, token: '345678', type: 'email_change' }], ['getUser']);
    assert.deepEqual(calls, expected);
  });
}

test('checking a successful email OTP can be retried without consuming the code twice', async () => {
  let checks = 0;
  const { flow, calls } = authFixture({
    updateUser: ok(), verifyOtp: ok(),
    getUser: () => ++checks === 1 ? { error: { name: 'AuthRetryableFetchError' } } : ok({ user: { ...user, email: nextEmail } })
  });
  flow.open('email');
  await flow.submit({ email: nextEmail }, user);
  assert.equal((await flow.submit({ code: '234567' }, user)).ok, false);
  assert.equal(flow.getState().verified, true);
  assert.equal((await flow.submit({}, user)).completed, true);
  assert.equal(calls.filter(([method]) => method === 'verifyOtp').length, 1);
});

test('credential and OTP errors are friendly, with authenticated password changes and device-only sign-out', async () => {
  const { flow, calls } = authFixture({
    signInWithPassword: { error: { code: 'invalid_credentials' } },
    verifyOtp: { error: { code: 'otp_expired' } },
    updateUser: ok({ user }),
    signOut: ok()
  });
  flow.open('signin');
  assert.match((await flow.submit({ email, password: 'wrong' })).error, /didn’t match/);
  flow.open('signup-code', { email });
  assert.match((await flow.submit({ code: '123456' })).error, /invalid or has expired/);
  flow.open('password');
  assert.equal((await flow.submit({ password: 'new password', confirm: 'new password' }, user)).completed, true);
  flow.open('signout');
  assert.equal((await flow.submit({}, user)).signedOut, true);
  assert.deepEqual(calls.slice(-2), [['updateUser', { password: 'new password' }], ['signOut', { scope: 'local' }]]);
  assert.match(renderAccountModal(flow.getState(), { db: createDefaultSave() }), /Playing as Guest \(Local Device Only\)/);
});

function mockCloud(initial = null) {
  let current = initial;
  let clock = 100;
  let updates = 0;
  let reads = 0;
  let nextWrite;
  let networkError = false;

  function from(table) {
    if (table === 'profiles') return { upsert: async () => ok() };
    assert.equal(table, 'cloud_saves');
    let mode = 'read';
    let payload;
    const filters = {};
    const query = {
      insert(value) { mode = 'insert'; payload = value; return query; },
      update(value) { mode = 'update'; payload = value; return query; },
      select() { return query; },
      eq(key, value) { filters[key] = value; return query; },
      async maybeSingle() {
        if (networkError) return { data: null, error: { message: 'Failed to fetch' }, status: 0 };
        if (mode === 'read') {
          reads++;
          return ok(current && structuredClone(current));
        }
        if (nextWrite) {
          const before = nextWrite;
          nextWrite = null;
          await before();
        }
        if (mode === 'insert' && current) return { error: { code: '23505' } };
        if (mode === 'update' && (!current || filters.updated_at !== current.updated_at || filters.user_id !== current.user_id)) return ok(null);
        current = row(payload.save_json, clock++);
        if (mode === 'insert') current.user_id = payload.user_id;
        updates++;
        return ok({ updated_at: current.updated_at });
      }
    };
    return query;
  }

  return {
    client: { from }, get row() { return current; }, get updates() { return updates; }, get reads() { return reads; },
    replace: value => { current = value; },
    beforeWrite: handler => { nextWrite = handler; },
    failNetwork: value => { networkError = value; }
  };
}

function syncFixture(t, { local, remote, storage = memory({ [SAVE_KEY]: JSON.stringify(local || createDefaultSave()) }), canApply } = {}) {
  let online = true;
  let clock = baseTime + 500;
  const cloud = mockCloud(remote);
  const store = createStore(storage);
  const create = (targetStore = store) => {
    const sync = createCloudSync({
      store: targetStore, storage, getClient: () => cloud.client, online: () => online,
      now: () => clock++, debounceMs: 15, canApply
    });
    t.after(() => sync.dispose());
    return sync;
  };
  return {
    store, cloud, sync: create(), storage, create,
    goOnline: value => { online = value; },
    metadata: () => JSON.parse(storage.getItem(CLOUD_SYNC_KEY))
  };
}

test('a Guest upload beats an empty cloud save and a fresh device hydrates a save without workouts', async t => {
  const local = save({ logs: { '0A': workout(1) }, customRegions: [region('guest-trail')] });
  const guest = syncFixture(t, { local, remote: row(createDefaultSave()) });
  await guest.sync.connect(user.id);
  assert.equal(guest.cloud.updates, 1);
  assert.equal(guest.cloud.row.save_json.customRegions[0].id, 'guest-trail');
  assert.equal(guest.sync.getState().status, 'synced');
  const fresh = syncFixture(t, { remote: row(save({ customRegions: [region('my-trail')] })) });
  await fresh.sync.connect(user.id);
  assert.equal(fresh.cloud.updates, 0);
  assert.equal(fresh.store.getDb().customRegions[0].id, 'my-trail');
  assert.equal(fresh.metadata().dirty, false);
});

test('concurrent saves merge new workouts, newer matching workouts and unique regions and exercises', async t => {
  const local = save({
    pet: 0, logs: { '0A': workout(1), '0B': workout(4, 'edited on device') },
    customRegions: [region('local-trail'), region('shared-trail')],
    customExercises: [exercise('local-curl'), exercise('shared-curl')]
  });
  const remote = row(save({
    pet: 0, logs: { '0B': workout(2), '1A': workout(3) },
    customRegions: [region('cloud-trail'), region('shared-trail')],
    customExercises: [exercise('cloud-curl'), exercise('shared-curl')]
  }));
  const { sync, store, cloud } = syncFixture(t, { local, remote });
  await sync.connect(user.id);
  const merged = store.getDb();
  assert.equal(getCount(merged), 3);
  assert.equal(merged.logs['0B'].notes, 'edited on device');
  assert.equal(merged.customRegions.length, 3);
  assert.equal(merged.customExercises.length, 3);
  assert.deepEqual(JSON.parse(JSON.stringify(merged)), cloud.row.save_json);
  await sync.run();
  assert.equal(cloud.updates, 1);
});

test('region switching and cycle archiving preserve visits without counting a moved log twice', async t => {
  const moved = workout(1);
  const nextVisit = workout(50);
  const otherVisit = workout(11);
  const defaultRegion = getRegionById().id;
  const local = save({
    logs: { '0A': moved }, regionProgress: { 'my-trail': { logs: { '0A': otherVisit } } },
    customRegions: [region('my-trail')]
  });
  const remote = row(save({
    activeRegionId: 'my-trail', logs: { '0A': otherVisit }, customRegions: [region('my-trail')],
    past: [{ regionId: defaultRegion, completedAt: baseTime + 30, start: local.start, logs: { '0A': moved } }],
    regionProgress: { [defaultRegion]: { start: local.start, logs: { '0A': nextVisit } } }
  }));
  const { sync, store } = syncFixture(t, { local, remote });
  await sync.connect(user.id);
  assert.equal(getCount(store.getDb()), 3);
  assert.equal(store.getDb().regionProgress[defaultRegion].logs['0A'].time, nextVisit.time);
  assert.equal(store.getDb().past[0].logs['0A'].time, moved.time);
});

test('paired write retries if another device commits between the read and update', async t => {
  const local = save({ logs: { '0A': workout(1) } });
  const { sync, store, cloud } = syncFixture(t, {
    local, remote: row(save({ logs: { '0B': workout(2) } }))
  });
  cloud.beforeWrite(() => {
    cloud.replace(row(save({ logs: { '0B': workout(2), '1A': workout(3) } }), 50));
  });
  await sync.connect(user.id);
  assert.equal(cloud.reads, 2);
  assert.equal(cloud.updates, 1);
  assert.equal(getCount(store.getDb()), 3);
  assert.equal(getCount(cloud.row.save_json), 3);
});

test('an offline dirty queue persists across reload and flushes on reconnect', async t => {
  const fixture = syncFixture(t);
  await fixture.sync.connect(user.id);
  fixture.goOnline(false);
  fixture.sync.offline();
  fixture.store.getDb().logs['0A'] = workout(1);
  fixture.store.save();
  assert.equal(fixture.sync.getState().status, 'offline');
  assert.equal(fixture.metadata().dirty, true);
  assert.equal(fixture.metadata().queued, true);
  assert.equal(getCount(fixture.cloud.row.save_json), 0);

  fixture.sync.dispose();
  const reopened = createStore(fixture.storage);
  const sync = fixture.create(reopened);
  await sync.connect(user.id);
  assert.equal(sync.getState().status, 'offline');
  fixture.goOnline(true);
  await sync.run();
  assert.equal(getCount(fixture.cloud.row.save_json), 1);
  assert.equal(fixture.metadata().dirty, false);
  assert.equal(fixture.metadata().queued, false);
  assert.equal(sync.getState().status, 'synced');
});

test('network errors leave the save queued and a later focus can retry it', async t => {
  const { sync, store, cloud, metadata } = syncFixture(t);
  await sync.connect(user.id);
  cloud.failNetwork(true);
  store.getDb().customExercises.push(exercise('new-curl'));
  store.save();
  await sync.run();
  assert.equal(sync.getState().status, 'offline');
  assert.equal(metadata().queued, true);
  cloud.failNetwork(false);
  await sync.run();
  assert.equal(cloud.row.save_json.customExercises[0].id, 'new-curl');
  assert.equal(sync.getState().status, 'synced');
});

test('a save made during an upload remains dirty and is sent on the next pass', async t => {
  const { sync, store, cloud, metadata } = syncFixture(t);
  await sync.connect(user.id);
  store.getDb().logs['0A'] = workout(1);
  store.save();
  let finishWrite;
  let startWrite;
  const started = new Promise(resolve => { startWrite = resolve; });
  cloud.beforeWrite(() => new Promise(resolve => {
    finishWrite = resolve;
    startWrite();
  }));
  const pending = sync.run();
  await started;
  store.getDb().logs['0B'] = workout(2);
  store.save();
  finishWrite();
  await pending;
  assert.equal(metadata().dirty, true);
  assert.equal(getCount(cloud.row.save_json), 1);
  await sync.run();
  assert.equal(metadata().dirty, false);
  assert.equal(getCount(cloud.row.save_json), 2);
});

test('ordinary saves debounce and a local deletion stays deleted when the cloud revision is unchanged', async t => {
  const { sync, store, cloud } = syncFixture(t, {
    local: save({ customRegions: [region('obsolete')] })
  });
  await sync.connect(user.id);
  store.setTrainerName('Sprout');
  store.deleteCustomRegion('obsolete');
  assert.equal(cloud.updates, 1);
  await new Promise(resolve => setTimeout(resolve, 50));
  assert.equal(cloud.updates, 2);
  assert.equal(cloud.row.save_json.trainerName, 'Sprout');
  assert.deepEqual(cloud.row.save_json.customRegions, []);
});

test('a Phase 6B cloud save hydrates Chapter 1 and upgrades its row without losing history', async t => {
  const legacy = {
    schemaVersion: 6, pet: 2, trainerName: 'Legacy Scout', logs: { '0A': workout(1) },
    customRegions: [region('old-trail')], customExercises: [exercise('old-curl')]
  };
  const { cloud, store, sync } = syncFixture(t, { remote: row(legacy) });
  await sync.connect(user.id);
  const migrated = store.getDb();
  assert.equal(migrated.pet, 2);
  assert.equal(migrated.trainer.name, 'Legacy Scout');
  assert.equal(migrated.rival.name, 'Koa');
  assert.equal(migrated.story.introComplete, true);
  assert.equal(getCampaign(migrated).ready, true);
  assert.deepEqual(migrated.logs, legacy.logs);
  assert.equal(migrated.customRegions[0].id, 'old-trail');
  assert.equal(migrated.customExercises[0].id, 'old-curl');
  assert.equal(cloud.row.schema_version, SAVE_SCHEMA_VERSION);
  await sync.run();
  assert.equal(cloud.updates, 1);
});

test('creator edits and milestone claims auto-sync and merge alongside simultaneous remote progress', async t => {
  const first = CHAPTERS[0];
  const local = save({
    pet: 0, logs: { '0A': workout(1) },
    customRegions: [region('local-trail')], customExercises: [exercise('local-curl')]
  });
  const { cloud, store, sync } = syncFixture(t, { local });
  await sync.connect(user.id);
  const other = createStore(memory({ [SAVE_KEY]: JSON.stringify(save({
    pet: 0, logs: { '0B': workout(2) },
    customRegions: [region('cloud-trail')], customExercises: [exercise('cloud-curl')]
  })) }));
  assert.equal(other.updateIdentity(undefined, { name: 'Sable', archetype: 'monk' }), true);
  assert.equal(other.claimChapter(first.id), true);
  cloud.replace(row(other.getDb(), 1500));
  assert.equal(store.updateIdentity({ name: 'Arin', style: 'band', accent: 'ember', title: 'scout' }), true);
  assert.equal(store.claimChapter(first.id), true);
  assert.equal(cloud.updates, 1, 'save calls are debounced');
  await new Promise(resolve => setTimeout(resolve, 65));
  const merged = cloud.row.save_json;
  assert.equal(sync.getState().status, 'synced');
  assert.equal(cloud.updates, 2);
  assert.equal(merged.trainer.name, 'Arin');
  assert.equal(merged.trainer.style, 'band');
  assert.equal(merged.rival.name, 'Sable');
  assert.equal(merged.rival.archetype, 'monk');
  assert.equal(merged.story.introComplete, true);
  assert.deepEqual(Object.keys(merged.story.claimed), [first.id]);
  assert.equal(getCampaign(merged).xp, first.xp);
  assert.equal(getCount(merged), 2);
  assert.equal(merged.customRegions.length, 2);
  assert.equal(merged.customExercises.length, 2);
});

test('wardrobe edits and Partner gear auto-sync through the existing private save', async t => {
  const { store, cloud, sync } = syncFixture(t, { local: save({ pet: 1, logs: { '0A': workout(1) } }) });
  await sync.connect(user.id);
  assert.ok(store.claimChapter(CHAPTERS[0].id));
  assert.ok(store.buyGear('ribbon'));
  assert.ok(store.equipGear('partner', 'ribbon'));
  assert.ok(store.updateIdentity({ appearance: { hairColor: 'lagoon', hat: 'band' } },
    { appearance: { presentation: 'girl', hairStyle: 'braids' } }));
  await sync.run();
  const result = cloud.row.save_json;
  assert.equal(result.trainer.appearance.hairColor, 'lagoon');
  assert.equal(result.rival.appearance.hairStyle, 'straight');
  assert.equal(result.roster[0].accessory, 'ribbon');
  assert.ok(result.purchases.ribbon);
  assert.equal(sync.getState().status, 'synced');
});

test('unreadable cloud data preserves local progress, and a different account requires explicit linking', async t => {
  const local = save({ logs: { '0A': workout(1) } });
  const fixture = syncFixture(t, { local, remote: row({ broken: true }) });
  await fixture.sync.connect(user.id);
  assert.equal(fixture.sync.getState().status, 'error');
  assert.equal(fixture.cloud.updates, 0);
  assert.equal(getCount(fixture.store.getDb()), 1);

  fixture.cloud.replace(null);
  await fixture.sync.connect('different-trainer');
  assert.equal(fixture.sync.getState().needsLink, true);
  assert.equal(fixture.cloud.updates, 0);
  await fixture.sync.authorizeLink();
  assert.equal(fixture.cloud.row.user_id, 'different-trainer');
  assert.equal(getCount(fixture.cloud.row.save_json), 1);
});

test('a cloud pull waits for active gameplay to finish and leaves its local draft intact', async t => {
  let busy = true;
  const { sync, store, cloud } = syncFixture(t, {
    local: save({ drafts: { '1A': { sets: {} } } }),
    remote: row(save({ logs: { '0A': workout(1) } })),
    canApply: () => !busy
  });
  await sync.connect(user.id);
  assert.equal(cloud.updates, 0);
  assert.equal(getCount(store.getDb()), 0);
  busy = false;
  await sync.resumeDeferred();
  assert.equal(getCount(store.getDb()), 1);
  assert.ok(store.getDb().drafts['1A']);
});

test('confirm password visibility toggles independently without submitting', () => {
  for (const view of ['password', 'reset-password']) {
    const html = renderAccountModal({ view }, { configured: true, online: true });
    assert.match(html, /type="button" class="link guild-visibility" data-act="guildvisibility:confirm" aria-controls="guild-confirm" aria-label="Show confirm password" aria-pressed="false"/);
  }
  const password = { name: 'password', type: 'password' };
  const confirm = { name: 'confirm', type: 'password' };
  const attributes = {};
  const toggle = { textContent: 'Show', setAttribute: (key, value) => { attributes[key] = value; } };
  togglePasswordVisibility(confirm, toggle);
  assert.equal(confirm.type, 'text');
  assert.equal(password.type, 'password');
  assert.equal(toggle.textContent, 'Hide');
  assert.equal(attributes['aria-label'], 'Hide confirm password');
  assert.equal(attributes['aria-pressed'], 'true');
  togglePasswordVisibility(confirm, toggle);
  assert.equal(confirm.type, 'password');
  assert.equal(attributes['aria-pressed'], 'false');
});
