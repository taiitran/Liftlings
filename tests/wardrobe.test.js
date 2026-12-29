import test from 'node:test';
import assert from 'node:assert/strict';
import { CHAPTERS, TRAINER_ACCENTS } from '../src/data/campaign.js';
import { ACCENTS, GEAR, HAIR, HAIR_COLORS, SKIN, appearance, legacyLook, publicAppearance, rivalPreset } from '../src/data/wardrobe.js';
import { LIFTLINGS, trainerSprite } from '../src/data/sprites.js';
import { buildProfilePayload, upsertPublicProfile } from '../src/net/sync.js';
import { createPlazaSession, createPlazaStateReducer } from '../src/net/plaza.js';
import { migrateSave, SAVE_KEY, SAVE_SCHEMA_VERSION, validateSaveBackup } from '../src/state/schema.js';
import { getCampaign } from '../src/state/campaign.js';
import { getLeadLiftling } from '../src/state/selectors.js';
import { mergeSaveProgress } from '../src/state/mergeSave.js';
import { createStore } from '../src/state/store.js';
import { wardrobe } from '../src/state/wardrobe.js';
import { renderCustomization } from '../src/ui/campaign.js';
import { renderTrainerCardModal } from '../src/ui/trainerCard.js';
import { renderInspectTrainerModal } from '../src/ui/plaza.js';
import { renderWardrobe } from '../src/ui/wardrobe.js';
import { FIT } from '../src/world/partnerArt.js';
import { dressed } from '../src/world/sprites.js';

function memory(save) {
  let value = save && JSON.stringify(save);
  return {
    getItem: key => key === SAVE_KEY ? value : null,
    setItem(key, text) { assert.equal(key, 'liftlings.v1'); value = text; }
  };
}

function fixture(chapters = 0) {
  const claimed = Object.fromEntries(CHAPTERS.slice(0, chapters).map((c, i) => [c.id, { at: 100 + i }]));
  return migrateSave({ logs: {}, pet: 1, story: { claimed } });
}

test('v7 style, accent, rival, story, workout and starter survive migration and backup round trip', () => {
  for (const style of ['cap', 'band', 'tuft']) for (const accent in TRAINER_ACCENTS) {
    const raw = { schemaVersion: 7, pet: 1, logs: { '0A': { time: 123, sets: {} } },
      trainer: { name: 'Ari', title: 'keeper', style, accent }, rival: { name: 'Sol', archetype: 'monk' },
      story: { introComplete: true, claimed: { [CHAPTERS[0].id]: { at: 50 } } } };
    const db = migrateSave(raw);
    assert.equal(db.schemaVersion, SAVE_SCHEMA_VERSION);
    assert.equal(db.trainer.name, 'Ari');
    assert.equal(db.trainer.title, 'keeper');
    assert.equal(db.trainer.appearance.accentColor, accent);
    for (const [k, v] of Object.entries(legacyLook(style))) assert.equal((db.trainer.appearance.equipped[k] ?? db.trainer.appearance[k]), v);
    for (const [k, v] of Object.entries(rivalPreset('monk'))) assert.equal(db.rival.appearance[k], v);
    assert.equal(db.rival.name, 'Sol');
    assert.equal(getCampaign(db).stamps, 1);
    assert.deepEqual(db.logs, raw.logs);
    assert.equal(getLeadLiftling(db).accessory, 'none');
    assert.deepEqual(validateSaveBackup(db).save, db);
    assert.equal(raw.trainer.appearance, undefined);
  }
});

test('independent bodies, palettes, outfits and names persist without duplicating Card inputs', () => {
  const storage = memory();
  const store = createStore(storage);
  const look = { presentation: 'girl', skinTone: 'espresso', hairStyle: 'straight', hairColor: 'berry',
    accentColor: 'mint', outfit: 'track', back: 'scarf', hat: 'none', eyewear: 'glasses' };
  const rival = { presentation: 'boy', bodyType: 'broad', skinTone: 'bronze', hairStyle: 'fade',
    hairColor: 'gold', accentColor: 'iris' };
  assert.ok(store.updateIdentity({ appearance: look }, { archetype: 'sprinter', appearance: rival },
    { finishIntro: true, petIdx: 0 }));
  const timestamp = store.getDb().trainer.appearanceEditedAt;
  assert.ok(store.updateIdentity({ name: 'Bea' }));
  const db = createStore(storage).getDb();
  assert.equal(db.trainer.appearanceEditedAt, timestamp);
  assert.equal(db.trainer.appearance.gender, 'girl');
  assert.equal(db.trainer.appearance.bodyType, 'girl');
  for (const [key, value] of Object.entries(look)) assert.equal(publicAppearance(db.trainer.appearance)[key], value);
  assert.equal(db.rival.appearance.gender, 'boy');
  for (const [key, value] of Object.entries(rival)) if (key !== 'presentation') assert.equal(db.rival.appearance[key], value);
  const html = renderCustomization(db);
  assert.doesNotMatch(html, /name="trainerName"|name="nickname"/);
  for (const list of [ACCENTS, SKIN, HAIR.girl, HAIR.boy, HAIR_COLORS]) {
    for (const id of Object.keys(list)) assert.ok(html.includes('value="' + id + '"'));
  }
  assert.match(renderTrainerCardModal(db), /data-act="wardrobe"/);
  assert.equal(Object.keys(SKIN).length, 7);
  assert.ok(Object.values(HAIR).every(pool => Object.keys(pool).length === 5) && Object.keys(HAIR_COLORS).length >= 8);
});

test('automatic rewards follow visits, chapters, badges and lifetime stamps, not spending', () => {
  const db = fixture(3);
  let status = wardrobe(db);
  assert.equal(status.balance, 4);
  assert.ok(!status.locks.cloak && !status.locks.gi && !status.locks.star);
  assert.ok(status.locks.tiny && status.locks.goggles && status.locks.crown);
  db.badges.trail = { dew: { earnedAt: 50 } };
  for (let n = 0; n < 5; n++) db.frontierLogs.push({ time: n + 1, id: String(n), sets: {} });
  status = wardrobe(db);
  assert.ok(!status.locks.tiny && !status.locks.goggles && !status.locks.shades);
  const store = createStore(memory(fixture(3)));
  assert.equal(store.equipGear('hat', 'crown'), false);
  assert.equal(store.updateIdentity({ appearance: { hat: 'crown' } }), false);
  assert.equal(store.equipGear('outfit', 'none'), false);
  assert.equal(store.equipGear('partner', 'cap'), false);
  assert.equal(store.equipGear('back', null), false);
  assert.equal(store.buyGear('gi'), false);
  assert.equal(store.buyGear('aura'), true);
  assert.equal(store.buyGear('aura'), false);
  assert.equal(store.buyGear('ears'), false);
  assert.equal(store.equipGear('back', 'aura'), true);
  assert.equal(store.equipGear('outfit', 'cloak'), true);
  assert.equal(wardrobe(store.getDb()).balance, 1);
  assert.equal(getCampaign(store.getDb()).stamps, 4);
  assert.match(renderWardrobe(store.getDb(), 'hat'), /Camp Shop · 2 Stamps/);
  assert.equal(Object.keys(wardrobe(fixture()).locks).length > 0, true);
});

test('gear writes roll back on storage failure and notify cloud only on success', () => {
  const storage = memory(fixture(2));
  const store = createStore(storage);
  let changes = 0;
  store.subscribeToSaves(() => changes++);
  const before = structuredClone(store.getDb());
  const write = storage.setItem;
  storage.setItem = () => { throw Error('quota'); };
  assert.equal(store.buyGear('ears'), false);
  assert.equal(store.equipGear('partner', 'bandana'), false);
  assert.deepEqual(store.getDb(), before);
  assert.equal(changes, 0);
  storage.setItem = write;
  assert.ok(store.buyGear('ears'));
  assert.ok(store.equipGear('hat', 'ears'));
  assert.ok(store.equipGear('partner', 'bandana'));
  assert.equal(changes, 3);
  assert.deepEqual(createStore(storage).getDb(), store.getDb());
});

test('accessories belong to individual Liftlings and survive a lead change, evolution, merge and removal', () => {
  const store = createStore(memory(fixture(1)));
  assert.ok(store.buyGear('ribbon'));
  assert.ok(store.equipGear('partner', 'ribbon'));
  const starter = getLeadLiftling(store.getDb());
  const second = store.addLiftlingToRoster('dewkit').instance;
  store.setLeadPartner(second.uid);
  assert.equal(getLeadLiftling(store.getDb()).accessory, 'none');
  assert.ok(store.equipGear('partner', 'bandana'));
  store.setLeadPartner(starter.uid);
  const equipped = structuredClone(store.getDb());
  const cloud = fixture(1);
  cloud.logs = Object.fromEntries(['0A', '0B', '1A', '1B'].map((id, i) => [id, { time: i + 2, sets: {} }]));
  const merged = mergeSaveProgress(equipped, cloud);
  assert.equal(getLeadLiftling(merged).accessory, 'ribbon');
  assert.equal(getLeadLiftling(merged).speciesId, 'flintuff');
  assert.equal(merged.roster.find(r => r.uid === second.uid).accessory, 'bandana');
  assert.ok(store.equipGear('partner', 'none'));
  assert.equal(getLeadLiftling(mergeSaveProgress(store.getDb(), merged)).accessory, 'none');
  assert.equal(validateSaveBackup(store.getDb(), equipped).duplicate, false);
});

test('cloud merge retains independent appearance, rename and receipt edits and resolves concurrent spends', () => {
  const a = createStore(memory(fixture(2)));
  const b = createStore(memory(fixture(2)));
  a.updateIdentity({ appearance: { hairColor: 'lagoon' } }, { appearance: { gender: 'girl', hairStyle: 'pony' } });
  b.updateIdentity({ name: 'Ari' }, { name: 'Thyme' });
  a.buyGear('visor');
  b.buyGear('ribbon');
  // Deliberately make the wardrobe write the latest edit in the combined history.
  a.getDb().trainer.editedAt = a.getDb().trainer.appearanceEditedAt = b.getDb().trainer.editedAt + 500;
  const reverse = mergeSaveProgress(b.getDb(), a.getDb());
  assert.equal(reverse.trainer.name, 'Ari');
  assert.equal(reverse.trainer.appearance.hairColor, 'lagoon');
  const merged = mergeSaveProgress(a.getDb(), b.getDb());
  assert.equal(merged.trainer.name, 'Ari');
  assert.equal(merged.rival.name, 'Thyme');
  assert.equal(merged.trainer.appearance.hairColor, 'lagoon');
  assert.equal(merged.rival.appearance.hairStyle, 'pony');
  assert.equal(wardrobe(merged).balance, 0);
  assert.deepEqual(mergeSaveProgress(merged, merged).purchases, merged.purchases);
  const other = fixture(2);
  other.purchases = { ears: 12 };
  for (const [x, y] of [[other, merged], [merged, other]]) {
    const result = mergeSaveProgress(x, y);
    assert.deepEqual(result.purchases, { ears: 12 });
    assert.equal(wardrobe(result).balance, 0);
  }
});

test('public profile and real-time Presence round-trip a dressed team without exposing private state', async () => {
  const store = createStore(memory(fixture(6)));
  store.updateIdentity({ appearance: { presentation: 'boy', skinTone: 'mahogany', hairStyle: 'bun',
    hairColor: 'ash', accentColor: 'sky', hat: 'crown', eyewear: 'round', outfit: 'gi', back: 'cape' } });
  assert.ok(store.equipGear('partner', 'star'));
  const db = store.getDb();
  const profile = buildProfilePayload(db, 'ari');
  assert.deepEqual(profile.appearance, publicAppearance(db.trainer.appearance));
  assert.equal(profile.partner_accessory, 'star');
  for (const key of ['purchases', 'logs', 'drafts', 'story', 'rival', 'roster']) assert.ok(!(key in profile));
  const receiver = createPlazaStateReducer('me');
  const peer = receiver.join(profile);
  assert.equal(peer.partnerAccessory, 'star');
  assert.deepEqual(peer.appearance, profile.appearance);
  assert.match(renderInspectTrainerModal(peer), /data-item="star"/);
  let tracked;
  const channel = {
    on() { return this; }, subscribe(cb) { cb('SUBSCRIBED'); return this; },
    async track(payload) { tracked = payload; }, untrack() {}, unsubscribe() {}
  };
  const session = createPlazaSession({ selfProfile: { ...peer, purchases: { private: 1 } }, client: { channel: () => channel } });
  assert.deepEqual(tracked.appearance, peer.appearance);
  assert.equal(tracked.partnerAccessory, 'star');
  assert.equal(tracked.purchases, undefined);
  receiver.move({ id: peer.id, x: 6, y: 8, dir: 'right' });
  const [synced] = receiver.syncPresence({ ari: [tracked] });
  assert.equal(synced.x, 6);
  assert.deepEqual(synced.appearance, publicAppearance(db.trainer.appearance));
  session.destroy();
});

test('legacy peers, malformed looks and unmigrated profile columns fall back safely', async () => {
  const reducer = createPlazaStateReducer();
  const old = reducer.join({ id: 'old', palette: 'band-plum' });
  assert.equal(old.appearance.hat, 'band');
  assert.equal(old.appearance.accentColor, 'plum');
  const peer = reducer.join({ id: 'new', appearance: { hairColor: 'url(bad)', hat: 'star', private: true },
    partner_accessory: 'pack' });
  assert.equal(peer.partnerAccessory, 'none');
  assert.equal(peer.appearance.hairColor, 'chestnut');
  assert.equal(peer.appearance.private, undefined);
  assert.equal(peer.appearance.hat, 'cap');
  const writes = [];
  const client = { from: () => ({ upsert: async payload => {
    writes.push(payload);
    return writes.length === 1 ? { error: { code: 'PGRST204', message: 'Missing appearance column' } } : {};
  } }) };
  assert.ok((await upsertPublicProfile('id', fixture(), client)).ok);
  assert.equal(writes.length, 2);
  assert.ok(writes[0].appearance && !writes[1].appearance && !writes[1].partner_accessory);
});

test('each existing species has accessory anchors and pose cache keys distinguish appearances', () => {
  assert.deepEqual(Object.keys(FIT).sort(), Object.keys(LIFTLINGS).sort());
  for (const fit of Object.values(FIT)) assert.ok(fit.length === 8 && fit.every(n => n > 0 && n < 96));
  const base = trainerSprite('band', 'fern');
  const ids = Object.entries(HAIR).flatMap(([gender, pool]) => Object.keys(pool).map(hairStyle => dressed(base, appearance({ gender, hairStyle })).cacheId));
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(new Set(Object.values(GEAR).map(item => item.slot)).size, 5);
});
