import { getPlazaTitleMeta, getWeeklyTitan, RAID_BOSS_MAX_HP, RAID_STRIKE_DAMAGE } from '../data/raids.js';
import { SAVE_SCHEMA_VERSION, isDuplicateSave, summarizeSave, validateSaveBackup } from '../state/schema.js';
import { getCount, getLeadLiftling, getStage, getTotalBadges, getTrainerRank } from '../state/selectors.js';
import { getSupabaseClient, isOnlineNow } from './supabase.js';

/**
 * Extracts public-to-authenticated Trainer Card fields (never workout logs or weights).
 */
export function buildProfilePayload(db, userId) {
  const lead = getLeadLiftling(db);
  const rank = getTrainerRank(db);
  const titleMeta = getPlazaTitleMeta(db?.plazaTitle);
  return {
    user_id: userId,
    trainer_name: String(db?.trainerName || 'Trainer').slice(0, 24),
    trainer_rank: String(rank?.name || 'Rookie').slice(0, 32),
    plaza_title: String(titleMeta?.label || 'Grove Newcomer').slice(0, 32),
    lead_species_id: lead?.speciesId || 'mossby',
    lead_stage: getStage(db),
    lead_variant: lead?.variant || 'default',
    badge_count: getTotalBadges(db),
    total_visits: getCount(db),
    active_region_id: String(db?.activeRegionId || 'back-to-bodybuilding-v1').slice(0, 64)
  };
}

/**
 * Pure conflict-safe comparison between local liftlings.v1 save and a cloud_saves row.
 * Returns status: 'in-sync' | 'upload-local' | 'download-cloud' | 'conflict' | 'invalid-cloud'.
 */
export function compareSaves(localSave, cloudRow) {
  const localSummary = summarizeSave(localSave);
  if (!cloudRow || !cloudRow.save_json) {
    return {
      status: 'upload-local',
      localSummary,
      cloudSummary: null,
      cloudSave: null,
      cloudUpdatedAt: null,
      errors: []
    };
  }

  const check = validateSaveBackup(cloudRow.save_json, localSave);
  if (check.duplicate || isDuplicateSave(cloudRow.save_json, localSave)) {
    return {
      status: 'in-sync',
      localSummary,
      cloudSummary: check.summary || summarizeSave(cloudRow.save_json),
      cloudSave: null,
      cloudUpdatedAt: cloudRow.updated_at || null,
      errors: []
    };
  }
  if (!check.ok) {
    return {
      status: 'invalid-cloud',
      localSummary,
      cloudSummary: null,
      cloudSave: null,
      cloudUpdatedAt: cloudRow.updated_at || null,
      errors: check.errors
    };
  }

  const cloudSummary = check.summary;
  const localVisits = localSummary?.visits || 0;
  const cloudVisits = cloudSummary?.visits || 0;
  const localTs = Number(localSummary?.latestVisit) || 0;
  const cloudTs = Number(cloudSummary?.latestVisit) || 0;

  // Empty local save with existing cloud progress -> safe fast-path prompt to download cloud
  if (localVisits === 0 && cloudVisits > 0 && localSummary?.pet == null) {
    return {
      status: 'download-cloud',
      localSummary,
      cloudSummary,
      cloudSave: check.save,
      cloudUpdatedAt: cloudRow.updated_at || null,
      errors: []
    };
  }

  // Strictly newer / more visits on one side with clear dominance vs divergent progress
  if (localVisits > cloudVisits && localTs >= cloudTs) {
    return {
      status: 'upload-local',
      localSummary,
      cloudSummary,
      cloudSave: check.save,
      cloudUpdatedAt: cloudRow.updated_at || null,
      errors: []
    };
  }
  if (cloudVisits > localVisits && cloudTs >= localTs) {
    return {
      status: 'download-cloud',
      localSummary,
      cloudSummary,
      cloudSave: check.save,
      cloudUpdatedAt: cloudRow.updated_at || null,
      errors: []
    };
  }

  // Both sides have divergent edits or differing metadata/timestamps -> ask user cleanly!
  return {
    status: 'conflict',
    localSummary,
    cloudSummary,
    cloudSave: check.save,
    cloudUpdatedAt: cloudRow.updated_at || null,
    errors: []
  };
}

export async function fetchCloudSave(userId, client = getSupabaseClient()) {
  if (!client || !userId || !isOnlineNow()) return { ok: false, offline: !isOnlineNow(), row: null };
  try {
    const { data, error } = await client
      .from('cloud_saves')
      .select('user_id, schema_version, save_json, updated_at')
      .eq('user_id', userId)
      .maybeSingle();
    if (error) return { ok: false, error: error.message, row: null };
    return { ok: true, row: data || null };
  } catch (err) {
    return { ok: false, error: err?.message || 'Network error fetching cloud save.', row: null };
  }
}

export async function uploadCloudSave(userId, db, client = getSupabaseClient()) {
  if (!client || !userId) return { ok: false, error: 'Not signed in.' };
  if (!isOnlineNow()) return { ok: false, offline: true, error: 'Offline — saved locally.' };
  try {
    const saveRes = await client
      .from('cloud_saves')
      .upsert({
        user_id: userId,
        schema_version: db?.schemaVersion || SAVE_SCHEMA_VERSION,
        save_json: db
      }, { onConflict: 'user_id' })
      .select('updated_at')
      .single();
    if (saveRes.error) return { ok: false, error: saveRes.error.message };

    const profilePayload = buildProfilePayload(db, userId);
    const profRes = await client
      .from('profiles')
      .upsert(profilePayload, { onConflict: 'user_id' });
    if (profRes.error) {
      return { ok: true, updatedAt: saveRes.data?.updated_at || null, profileWarning: profRes.error.message };
    }
    return { ok: true, updatedAt: saveRes.data?.updated_at || null };
  } catch (err) {
    return { ok: false, error: err?.message || 'Upload failed.' };
  }
}

export async function upsertPublicProfile(userId, db, client = getSupabaseClient()) {
  if (!client || !userId || !isOnlineNow()) return { ok: false };
  try {
    const { error } = await client
      .from('profiles')
      .upsert(buildProfilePayload(db, userId), { onConflict: 'user_id' });
    return error ? { ok: false, error: error.message } : { ok: true };
  } catch {
    return { ok: false };
  }
}

export async function fetchWeeklyBoss(dateOrWeekKey = new Date(), client = getSupabaseClient()) {
  const titan = getWeeklyTitan(dateOrWeekKey);
  if (!client || !isOnlineNow()) return { ok: false, offline: !isOnlineNow(), boss: null };
  try {
    const [bossRes, strikesRes] = await Promise.all([
      client
        .from('world_boss_weeks')
        .select('week_key, boss_id, boss_name, boss_type, max_hp, current_hp, defeats, updated_at')
        .eq('week_key', titan.weekKey)
        .maybeSingle(),
      client
        .from('world_boss_strikes')
        .select('id, trainer_name, damage, created_at, visit_fingerprint')
        .eq('week_key', titan.weekKey)
        .order('created_at', { ascending: false })
        .limit(20)
    ]);
    if (bossRes.error) return { ok: false, error: bossRes.error.message, boss: null };
    const row = bossRes.data;
    const strikes = (strikesRes.data || []).map(s => ({
      id: String(s.id),
      trainerName: s.trainer_name,
      damage: s.damage || RAID_STRIKE_DAMAGE,
      createdAt: s.created_at ? new Date(s.created_at).getTime() : Date.now(),
      visitFingerprint: s.visit_fingerprint,
      simulated: false
    }));
    return {
      ok: true,
      boss: row ? {
        weekKey: row.week_key,
        bossId: row.boss_id,
        bossName: row.boss_name,
        bossType: row.boss_type,
        maxHp: row.max_hp || RAID_BOSS_MAX_HP,
        currentHp: row.current_hp ?? RAID_BOSS_MAX_HP,
        defeats: row.defeats || 0,
        strikes,
        simulated: false
      } : {
        weekKey: titan.weekKey,
        bossId: titan.id,
        bossName: titan.name,
        bossType: titan.type,
        maxHp: RAID_BOSS_MAX_HP,
        currentHp: RAID_BOSS_MAX_HP,
        defeats: 0,
        strikes,
        simulated: false
      }
    };
  } catch (err) {
    return { ok: false, error: err?.message || 'Unable to load World Boss.', boss: null };
  }
}

/**
 * Submits queued offline Raid Strikes to the idempotent server RPC.
 * Returns confirmed fingerprints (including duplicates already accepted server-side).
 */
export async function submitPendingRaidStrikes(pendingStrikes, trainerName, client = getSupabaseClient()) {
  const list = Array.isArray(pendingStrikes) ? pendingStrikes : [];
  if (!list.length) return { ok: true, confirmed: [], failed: [], latestBoss: null };
  if (!client || !isOnlineNow()) return { ok: false, offline: !isOnlineNow(), confirmed: [], failed: list, latestBoss: null };

  const confirmed = [];
  const failed = [];
  let latestBoss = null;

  for (const strike of list) {
    if (!strike?.weekKey || !strike?.visitFingerprint) continue;
    try {
      const { data, error } = await client.rpc('record_raid_strike', {
        p_week_key: strike.weekKey,
        p_visit_fingerprint: strike.visitFingerprint,
        p_trainer_name: String(trainerName || 'Trainer').slice(0, 24)
      });
      if (error) {
        failed.push({ strike, error: error.message });
        continue;
      }
      if (data?.applied || data?.duplicate) {
        confirmed.push(strike.visitFingerprint);
      }
      if (data?.boss) {
        latestBoss = {
          weekKey: data.boss.week_key,
          bossId: data.boss.boss_id,
          bossName: data.boss.boss_name,
          bossType: data.boss.boss_type,
          maxHp: data.boss.max_hp || RAID_BOSS_MAX_HP,
          currentHp: data.boss.current_hp ?? RAID_BOSS_MAX_HP,
          defeats: data.boss.defeats || 0,
          simulated: false
        };
      }
    } catch (err) {
      failed.push({ strike, error: err?.message || 'RPC error' });
    }
  }

  return { ok: failed.length === 0, confirmed, failed, latestBoss };
}
