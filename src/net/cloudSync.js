import { hasSaveProgress } from '../state/guild.js';
import { mergeSaveProgress, sameSave } from '../state/mergeSave.js';
import { migrateSave, validateSaveBackup } from '../state/schema.js';
import { getSupabaseClient, isOnlineNow } from './supabase.js';
import { buildProfilePayload, fetchCloudSave, uploadCloudSave, upsertPublicProfile } from './sync.js';

export const CLOUD_SYNC_KEY = 'liftlings.cloudSync';

function needsProgressMerge(local, cloud) {
  return local.trainer.editedAt > cloud.trainer.editedAt || local.rival.editedAt > cloud.rival.editedAt
    || local.trainer.weighInEditedAt > cloud.trainer.weighInEditedAt
    || local.trainer.identityEditedAt > cloud.trainer.identityEditedAt
    || local.rival.identityEditedAt > cloud.rival.identityEditedAt
    || local.trainer.appearanceEditedAt > cloud.trainer.appearanceEditedAt
    || local.rival.appearanceEditedAt > cloud.rival.appearanceEditedAt
    || local.settings.controlModeEditedAt > cloud.settings.controlModeEditedAt
    || local.lastStoryLocationAt > cloud.lastStoryLocationAt
    || (local.storyStarted && !cloud.storyStarted)
    || local.activeWorkoutProgram.updatedAt > cloud.activeWorkoutProgram.updatedAt
    || Object.entries(local.liftlingCondition).some(([uid, condition]) =>
      condition.updatedAt > (cloud.liftlingCondition[uid]?.updatedAt || 0))
    || local.workoutRoutines.some(routine => {
      const other = cloud.workoutRoutines.find(item => item.id === routine.id);
      return !other || routine.updatedAt > other.updatedAt || (routine.updatedAt === other.updatedAt && routine.deleted && !other.deleted);
    })
    || local.fitathlon.lobbyUpdatedAt > cloud.fitathlon.lobbyUpdatedAt
    || local.fitathlon.crownClearedAt > cloud.fitathlon.crownClearedAt
    || local.fitathlon.matchHistory.some(match => !cloud.fitathlon.matchHistory.some(other => match.id === other.id))
    || local.fitathlon.workoutCredits.some(credit => !cloud.fitathlon.workoutCredits.some(other => credit.id === other.id))
    || Object.entries(local.fitathlon.shopPurchasesByDate).some(([date, receipts]) =>
      Object.keys(receipts).some(id => !cloud.fitathlon.shopPurchasesByDate[date]?.[id]))
    || Object.keys(local.purchases).some(id => !cloud.purchases[id])
    || local.roster.some(inst => {
      const other = cloud.roster.find(r => r.uid === inst.uid);
      return inst.accessoryEditedAt > (other?.accessoryEditedAt || 0) || inst.nicknameEditedAt > (other?.nicknameEditedAt || 0);
    })
    || (local.story.introComplete && !cloud.story.introComplete)
    || local.story.qualified.some(id => !cloud.story.qualified.includes(id))
    || Object.keys(local.story.claimed).some(id => !cloud.story.claimed[id]);
}

export function createCloudSync({
  store, storage = globalThis.localStorage, getClient = getSupabaseClient, online = isOnlineNow,
  now = Date.now, debounceMs = 1800, canApply = () => true, onApply = () => {}, onStatus = () => {}
}) {
  let meta = readMetadata();
  let userId = null;
  let epoch = 0;
  let generation = 0;
  let timer;
  let running;
  let deferred = false;
  let profile;
  let state = { status: 'syncing' };

  function readMetadata() {
    try {
      return JSON.parse(storage?.getItem(CLOUD_SYNC_KEY) || '{}') || {};
    } catch {
      return {};
    }
  }

  function setMetadata(changes) {
    meta = { ...meta, ...changes };
    try {
      storage?.setItem(CLOUD_SYNC_KEY, JSON.stringify(meta));
    } catch {
      // The primary save remains usable if this browser cannot persist the sync checkpoint.
    }
  }

  function needsLink() {
    return Boolean(userId && meta.owner && meta.owner !== userId && hasSaveProgress(store.getDb()));
  }

  function publish(status, message = '') {
    const next = { status, message, lastSyncedAt: meta.owner === userId ? meta.checkedAt : null, needsLink: needsLink() };
    if (!sameSave(state, next)) {
      state = next;
      onStatus(state);
    }
  }

  function clearTimer() {
    clearTimeout(timer);
    timer = null;
  }

  function schedule() {
    clearTimer();
    timer = setTimeout(run, debounceMs);
  }

  const unsubscribe = store.subscribeToSaves(() => {
    generation++;
    setMetadata({ dirty: true, queued: Boolean(userId || meta.owner), changedAt: now() });
    if (!userId || needsLink()) return;
    publish(online() ? 'syncing' : 'offline');
    if (online()) schedule();
  });

  function selectSave(local, cloud, revision) {
    if (!hasSaveProgress(cloud)) return local;
    if (!hasSaveProgress(local)) return cloud;
    if (revision === meta.revision) return local;
    if (meta.revision && !meta.dirty && !needsProgressMerge(local, cloud)) return cloud;
    return (meta.changedAt || 0) > Date.parse(revision)
      ? mergeSaveProgress(cloud, local)
      : mergeSaveProgress(local, cloud);
  }

  async function synchronize(id, activeEpoch, client) {
    let savingGeneration = generation;
    const stillActive = () => activeEpoch === epoch;
    try {
      for (let attempt = 0; attempt < 4; attempt++) {
        const fetched = await fetchCloudSave(id, client);
        if (!stillActive()) return;
        if (!fetched.ok) {
          setMetadata({ queued: true });
          return publish(fetched.offline ? 'offline' : 'error', 'Couldn’t reach the Guild cloud. Your save is on this device.');
        }
        const row = fetched.row;
        const check = row && validateSaveBackup(row.save_json);
        if (row && (!check.ok || !row.updated_at)) {
          return publish('error', 'The Guild cloud save couldn’t be read. Your save is on this device.');
        }

        const local = migrateSave(JSON.parse(JSON.stringify(store.getDb())));
        const cloud = check?.save;
        const candidate = cloud && !sameSave(local, cloud) ? selectSave(local, cloud, row.updated_at) : local;
        if (!sameSave(local, candidate)) {
          if (!canApply()) {
            deferred = true;
            return publish('syncing', 'Your cloud save will load when you return to Camp.');
          }
          if (!store.replaceDb(candidate, { fromCloud: true })) {
            return publish('error', 'Couldn’t save the Guild update on this device.');
          }
          setMetadata({ dirty: true, queued: true });
          onApply();
        }

        savingGeneration = generation;
        const snapshot = migrateSave(JSON.parse(JSON.stringify(store.getDb())));
        let revision = row?.updated_at ?? null;
        if (!cloud || row.schema_version < snapshot.schemaVersion || !sameSave(snapshot, cloud)) {
          const saved = await uploadCloudSave(id, snapshot, revision, client);
          if (!stillActive()) return;
          if (saved.stale) continue;
          if (!saved.ok) {
            setMetadata({ queued: true });
            return publish(saved.offline ? 'offline' : 'error', 'Couldn’t upload your save. You can retry when connected.');
          }
          revision = saved.updatedAt;
        }

        const dirty = generation !== savingGeneration;
        setMetadata({ revision, checkedAt: now(), dirty, queued: dirty });
        publish(!online() ? 'offline' : dirty ? 'syncing' : 'synced');
        const nextProfile = buildProfilePayload(snapshot, id);
        if (!sameSave(profile, nextProfile)) {
          const result = await upsertPublicProfile(id, snapshot, client);
          if (stillActive() && result.ok) profile = nextProfile;
        }
        return;
      }
      publish('error', 'Your save changed on another device during sync. Try Sync Now.');
    } finally {
      if (stillActive() && generation !== savingGeneration && online() && !timer) schedule();
    }
  }

  function run() {
    clearTimer();
    if (!userId) return Promise.resolve();
    if (needsLink()) {
      publish('error', 'This device has a save linked to another Guild Account. Review it before syncing here.');
      return Promise.resolve();
    }
    if (!online()) {
      setMetadata({ queued: true });
      publish('offline');
      return Promise.resolve();
    }
    if (running) return running;
    const client = getClient();
    if (!client) {
      publish('error', 'Guild cloud is unavailable.');
      return Promise.resolve();
    }

    deferred = false;
    const activeEpoch = epoch;
    publish('syncing');
    running = synchronize(userId, activeEpoch, client).catch(() => {
      if (activeEpoch !== epoch) return;
      setMetadata({ queued: true });
      publish('error', 'Couldn’t sync your save. Try Sync Now.');
    }).finally(() => {
      if (activeEpoch === epoch) running = null;
    });
    return running;
  }

  function connect(id) {
    if (id === userId) return running || Promise.resolve();
    clearTimer();
    running = null;
    deferred = false;
    epoch++;
    userId = id;
    profile = null;
    if (!id) return Promise.resolve();
    if (meta.owner !== id && !needsLink()) setMetadata({ owner: id, revision: null, checkedAt: null, dirty: true });
    return run();
  }

  function authorizeLink() {
    if (!needsLink()) return Promise.resolve();
    setMetadata({ owner: userId, revision: null, checkedAt: null, dirty: true, changedAt: now() });
    return run();
  }

  function offline() {
    if (!userId || needsLink()) return;
    clearTimer();
    setMetadata({ queued: true });
    publish('offline');
  }

  return {
    connect, run, offline, authorizeLink, getState: () => state,
    resumeDeferred() { if (deferred && canApply()) return run(); },
    dispose() { connect(null); unsubscribe(); }
  };
}
