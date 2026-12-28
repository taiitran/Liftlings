import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { CHAPTERS, STARTERS } from '../src/data/campaign.js';
import { getWeeklyTitan, ensureLocalBossForWeek, RAID_STRIKE_DAMAGE } from '../src/data/raids.js';
import { getRegionById } from '../src/data/plans/index.js';
import { createPlazaSession } from '../src/net/plaza.js';
import { getCampaign } from '../src/state/campaign.js';
import { mergeSaveProgress } from '../src/state/mergeSave.js';
import { createDefaultSave, migrateSave, SAVE_KEY, SAVE_SCHEMA_VERSION, validateSaveBackup } from '../src/state/schema.js';
import { frontierKey, getCount, getLevel } from '../src/state/selectors.js';
import { createStore } from '../src/state/store.js';
import { renderCampaign, renderCustomization, renderEncounter, renderIntro } from '../src/ui/campaign.js';
import { renderRaidModal } from '../src/ui/raid.js';

const [first, second] = CHAPTERS;
const sets = { '0.0': { lb: '0', rep: '10', done: true } };
const workout = day => ({ time: +new Date(2026, 11, day, 12), sets });
const asCustom = id => JSON.parse(JSON.stringify({ ...getRegionById(), id, title: id, regionName: id }));
const frontierId = 'frontier-full-body';

function memory(save) {
  let value = save && JSON.stringify(save);
  return {
    getItem: key => key === SAVE_KEY ? value : null,
    setItem(key, update) {
      assert.equal(key, SAVE_KEY);
      value = update;
    }
  };
}

test('local Plaza and raid use actual activity with no preview controls or fake state', () => {
  const plaza = createPlazaSession({ client: null });
  assert.equal(plaza.getMode(), 'local');
  assert.deepEqual(plaza.getPeers(), []);
  assert.equal(plaza.sendCheer('absent').ok, false);
  assert.equal(plaza.sendEmote('wave').id, 'wave');
  assert.deepEqual(plaza.getPeers(), []);
  plaza.destroy();

  const save = createDefaultSave();
  const titan = getWeeklyTitan();
  const boss = ensureLocalBossForWeek(null, titan.weekKey);
  assert.equal(boss.currentHp, boss.maxHp);
  assert.deepEqual(boss.strikes, []);
  assert.equal(Object.hasOwn(boss, 'simulated'), false);
  const raid = renderRaidModal(save);
  assert.match(raid, /Local Raid/);
  assert.match(raid, /No strikes yet this week/);
  assert.doesNotMatch(raid, /preview mode|preview feed/i);
  const camp = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.doesNotMatch(camp, /preview mode|startPreviewMode|togglePreview/i);
});

test('migrating a legacy raid removes fictional damage while keeping strikes and the cloud queue', () => {
  const titan = getWeeklyTitan();
  const fingerprint = 'short:0A:test';
  const realStrike = { visitFingerprint: fingerprint, pending: true, simulated: false };
  const saved = migrateSave({
    schemaVersion: 6, logs: {}, raidState: {
      strikesByWeek: { [titan.weekKey]: 1 },
      pendingStrikes: [{ weekKey: titan.weekKey, visitFingerprint: fingerprint }],
      localBoss: {
        weekKey: titan.weekKey, maxHp: titan.maxHp, currentHp: titan.maxHp - 500, simulated: true,
        strikes: [realStrike, { id: 'old-placeholder', simulated: true }]
      }
    }
  });
  const boss = saved.raidState.localBoss;
  assert.equal(boss.currentHp, titan.maxHp - RAID_STRIKE_DAMAGE);
  assert.deepEqual(boss.strikes, [{ visitFingerprint: fingerprint, pending: true }]);
  assert.equal(saved.raidState.pendingStrikes[0].visitFingerprint, fingerprint);
  assert.equal(Object.hasOwn(boss, 'simulated'), false);
});

test('creator steps lead to one atomic starter, Trainer, Rival and Chapter 1 save', () => {
  const storage = memory();
  const store = createStore(storage);
  const { trainer, rival } = store.getDb();
  const stage = (step, pet = null) => renderIntro({ step, line: 0, trainer, rival, pet, existingStarter: null });
  assert.match(stage('welcome'), /Professor Tansy/);
  assert.match(stage('trainer'), /Trainer name/);
  assert.match(stage('rival'), /rivalname:Sable/);
  STARTERS.forEach(({ role }) => assert.ok(stage('starter').includes(role)));
  assert.match(stage('starter'), /HP 52 · ATK 48/);
  const profile = { name: '  Arin  Vale ', style: 'band', accent: 'plum', title: 'scout' };
  const opponent = { name: 'Sable', archetype: 'monk' };
  let saves = 0;
  store.subscribeToSaves(() => saves++);
  assert.equal(store.updateIdentity(profile, opponent, { finishIntro: true }), false);
  assert.equal(saves, 0);
  assert.equal(store.updateIdentity(profile, opponent, { finishIntro: true, petIdx: 1 }), true);
  assert.equal(saves, 1);
  assert.equal(store.updateIdentity(profile, opponent, { finishIntro: true, petIdx: 2 }), false);
  const reloaded = createStore(storage).getDb();
  assert.equal(reloaded.schemaVersion, SAVE_SCHEMA_VERSION);
  assert.equal(reloaded.trainer.name, 'Arin Vale');
  assert.equal(reloaded.trainerName, reloaded.trainer.name);
  assert.equal(reloaded.trainer.style, 'band');
  assert.equal(reloaded.trainer.accent, 'plum');
  assert.equal(reloaded.trainer.title, 'scout');
  assert.equal(reloaded.rival.archetype, 'monk');
  assert.equal(reloaded.rival.name, 'Sable');
  assert.equal(reloaded.pet, 1);
  assert.equal(reloaded.roster[0].speciesId, 'cinder');
  assert.equal(reloaded.party[0], reloaded.roster[0].uid);
  assert.equal(reloaded.story.introComplete, true);
  assert.equal(getCampaign(reloaded).chapter, first);
  assert.equal(getCampaign(reloaded).ready, false);
});

test('identity and chapter changes roll back when local storage cannot be written', () => {
  const storage = memory();
  const store = createStore(storage);
  let blocked = true;
  const write = storage.setItem;
  storage.setItem = (...args) => {
    if (blocked) throw new Error('Storage full');
    write(...args);
  };
  const initial = structuredClone(store.getDb());
  const trainer = { name: 'Arin' };
  assert.equal(store.updateIdentity(trainer, {}, { finishIntro: true, petIdx: 1 }), false);
  assert.deepEqual(store.getDb(), initial);
  blocked = false;
  assert.equal(store.updateIdentity(trainer, {}, { finishIntro: true, petIdx: 1 }), true);
  store.getDb().drafts['0A'] = { sets };
  assert.ok(store.finishWorkout('0A'));
  blocked = true;
  assert.equal(store.claimChapter(first.id), false);
  assert.deepEqual(store.getDb().story.claimed, {});
  assert.equal(getCampaign(store.getDb()).ready, true);
});

test('legacy saves keep their starter, custom content and all workout histories and retro-credit badges', () => {
  const parked = asCustom('parked-trail');
  const legacy = {
    pet: 0, trainerName: 'Mara', logs: { '0A': workout(3), '0B': workout(4) },
    past: [{ logs: { '1A': workout(1), '1B': workout(2) } }],
    regionProgress: { [parked.id]: { logs: { '0A': workout(5) } } },
    frontierLogs: [{ ...workout(6), id: 'trail-visit', frontierId }],
    customRegions: [parked],
    customExercises: [{ id: 'ankle-rock', name: 'Ankle Rock', primaryMuscle: 'calves',
      secondaryMuscles: [], defaultRepRange: [8, 12], swapTags: [] }]
  };
  const store = createStore(memory(legacy));
  const saved = store.getDb();
  assert.equal(saved.trainer.name, 'Mara');
  assert.equal(saved.rival.name, 'Koa');
  assert.equal(saved.story.introComplete, true);
  assert.equal(saved.pet, 0);
  assert.equal(getCount(saved), 6);
  for (const key of ['logs', 'regionProgress', 'frontierLogs', 'customRegions', 'customExercises']) {
    assert.deepEqual(saved[key], legacy[key]);
  }
  assert.deepEqual(saved.past[0].logs, legacy.past[0].logs);
  assert.ok(saved.story.qualified.includes(CHAPTERS[3].id), 'two Region Badges earn early ferry credit');
  assert.equal(getCampaign(saved).ready, true);
  assert.match(renderCampaign(saved), /Meet at the milestone/);
  assert.equal(store.claimChapter(first.id), true);
  assert.equal(store.claimChapter(second.id), true);
  assert.ok(getCampaign(store.getDb()).ready);
  assert.equal(store.updateIdentity({ name: 'Mara <Vale>' }, { name: 'Pip', archetype: 'sprinter' }), true);
  assert.doesNotMatch(renderCustomization(store.getDb()), /name="trainerName"|name="nickname"/);
  assert.equal(validateSaveBackup(store.getDb(), saved).duplicate, false);
  assert.equal(getCount(store.getDb()), 6);
});

test('real visits unlock milestones across rest days, reward once, and finish the full campaign', t => {
  let today = new Date(2026, 11, 1, 12);
  t.mock.method(Date, 'now', () => +today);
  const store = createStore(memory());
  store.adoptStarter(2);
  const log = (id, short) => {
    store.getDb().drafts[id] = { sets, short };
    return store.finishWorkout(id);
  };
  assert.equal(store.claimChapter(first.id), false);
  const short = log('0A', true);
  assert.equal(short.newLevel - short.oldLevel, 1);
  assert.ok(getCampaign(store.getDb()).ready);
  assert.match(renderEncounter(store.getDb(), first), /Working sets/);
  assert.equal(store.claimChapter(second.id), false);
  assert.equal(store.claimChapter(first.id), true);
  assert.equal(store.claimChapter(first.id), false);
  assert.equal(getLevel(store.getDb()), 2, 'Guild XP is separate from partner progression');
  assert.equal(getCampaign(store.getDb()).xp, first.xp);
  assert.equal(getCampaign(store.getDb()).stamps, first.stamps);
  assert.equal(getCampaign(store.getDb()).ready, false);
  today = new Date(2026, 11, 6, 12);
  const full = log(frontierKey(frontierId), false);
  assert.equal(full.newLevel - full.oldLevel, 1);
  assert.ok(getCampaign(store.getDb()).ready);
  today = new Date(2027, 1, 1, 12);
  assert.equal(store.claimChapter(second.id), true, 'time away does not expire chapter eligibility');
  assert.equal(store.getDb().story.claimed[second.id].days, 2);
  for (let n = 0; n < 10; n++) {
    today = new Date(2027, 1, 1 + n * 2, 12);
    assert.ok(log(frontierKey(frontierId), n % 2 === 0));
  }
  for (const chapter of CHAPTERS.slice(2)) assert.equal(store.claimChapter(chapter.id), true);
  assert.equal(getCampaign(store.getDb()).earned.length, 6);
  assert.equal(getCampaign(store.getDb()).chapter, undefined);
  assert.match(renderCampaign(store.getDb()), /Guild Champion/);
  assert.equal(getLevel(store.getDb()), 13);
});

test('cloud merge selects identity edits independently and keeps idempotent chapter claims', () => {
  const local = createStore(memory({ pet: 1, logs: { '0A': workout(1) } }));
  const remote = createStore(memory({ pet: 1, logs: { '0B': workout(2) } }));
  local.updateIdentity({ name: 'Mara', title: 'keeper' });
  remote.updateIdentity(undefined, { name: 'Sable', archetype: 'sprinter' });
  assert.equal(local.claimChapter(first.id), true);
  assert.equal(remote.claimChapter(first.id), true);
  const result = mergeSaveProgress(local.getDb(), remote.getDb());
  assert.equal(result.trainer.name, 'Mara');
  assert.equal(result.rival.name, 'Sable');
  assert.equal(getCampaign(result).xp, first.xp);
  assert.equal(getCampaign(result).stamps, first.stamps);
  assert.equal(getCampaign(result).chapter, second);
  assert.equal(getCampaign(result).ready, true);
  assert.deepEqual(Object.keys(result.logs).sort(), ['0A', '0B']);
});

test('partner nicknames survive enrollment, edits, clearing and concurrent save merges', () => {
  const storage = memory();
  const store = createStore(storage);
  assert.equal(store.updateIdentity({}, {}, { finishIntro: true, petIdx: 1, nickname: '  Ember  ' }), true);
  assert.equal(createStore(storage).getDb().roster[0].nickname, 'Ember');
  const uid = store.getDb().party[0];
  const stale = structuredClone(store.getDb());
  assert.equal(store.renameLiftling(uid, '  Spark  '), 'Spark');
  assert.equal(mergeSaveProgress(store.getDb(), stale).roster[0].nickname, 'Spark');
  assert.equal(store.renameLiftling(uid, '   '), 'Cinder');
  assert.equal(mergeSaveProgress(store.getDb(), stale).roster[0].nickname, 'Cinder');
  assert.equal(createStore(storage).getDb().roster[0].nickname, 'Cinder');
});

test('Trainer Card pairs the partner with its portrait and exposes inline rename and eight actions', async () => {
  const { renderTrainerCardModal } = await import('../src/ui/trainerCard.js');
  const store = createStore(memory());
  store.updateIdentity({ name: 'Mara' }, {}, { finishIntro: true, petIdx: 1, nickname: 'Spark' });
  const html = renderTrainerCardModal(store.getDb());
  assert.match(html, /tc-partner[\s\S]*alt="Spark"[\s\S]*Edit partner nickname[\s\S]*Spark[\s\S]*Lv\. 1/);
  assert.doesNotMatch(html, /Spark · Lv\./);
  assert.doesNotMatch(html, /Rival: Koa/);
  assert.match(html, /Appearance &amp; Rival/);
  assert.doesNotMatch(html, /Rival · Koa/);
  assert.equal((html.split('class="trainer-actions"')[1].split('</div>')[0].match(/data-act=/g) || []).length, 8);
  assert.match(renderTrainerCardModal(store.getDb(), { editing: 'trainer' }), /data-card-rename="trainer"/);
  assert.match(renderTrainerCardModal(store.getDb(), { editing: 'partner' }), /data-card-rename="partner"/);
  let saves = 0;
  store.subscribeToSaves(() => saves++);
  store.updateIdentity({ name: 'Mira' });
  store.renameLiftling(store.getDb().party[0], '');
  assert.equal(store.getDb().trainer.name, 'Mira');
  assert.equal(store.getDb().roster[0].nickname, 'Cinder');
  assert.equal(saves, 2);
});
