import { publicAppearance, gearFor } from '../data/wardrobe.js';
import { GUILD_TITLES } from '../data/campaign.js';
import { getPlazaTitleMeta, getWeeklyTitan, RAID_BOSS_MAX_HP, RAID_STRIKE_DAMAGE } from '../data/raids.js';
import { SAVE_SCHEMA_VERSION } from '../state/schema.js';
import { getCount, getLeadLiftling, getLevel, getStage, getTotalBadges, getTrainerRank } from '../state/selectors.js';
import { fitathlonId, sanitizeFitathlonSnapshot } from '../training/fitathlon.js';
import { buildTrainingSnapshot } from '../training/versusPower.js';
import { getSupabaseClient, isOnlineNow } from './supabase.js';

/**
 * Extracts public-to-authenticated Trainer Card fields (never raw workout logs or notes).
 */
export function buildProfilePayload(db, userId) {
  const lead = getLeadLiftling(db);
  const rank = getTrainerRank(db);
  const title = db?.plazaTitle === 'newcomer' && GUILD_TITLES[db?.trainer?.title]
    || getPlazaTitleMeta(db?.plazaTitle).label;
  const trainingSnapshot = buildTrainingSnapshot(db, { level: getLevel(db) });
  return {
    user_id: userId,
    trainer_name: String(db?.trainerName || 'Trainer').slice(0, 24),
    trainer_rank: String(rank?.name || 'Rookie').slice(0, 32),
    plaza_title: String(title).slice(0, 32),
    lead_species_id: lead?.speciesId || 'mossby',
    lead_stage: getStage(db),
    appearance: publicAppearance(db.trainer?.appearance, db.trainer),
    partner_accessory: gearFor('partner', lead?.accessory),
    lead_variant: lead?.variant || 'default',
    badge_count: getTotalBadges(db),
    total_visits: getCount(db),
    active_region_id: String(db?.activeRegionId || 'back-to-bodybuilding-v1').slice(0, 64),
    training_snapshot: trainingSnapshot
  };
}

export async function fetchCloudSave(userId, client = getSupabaseClient()) {
  if (!client || !userId || !isOnlineNow()) return { ok: false, offline: !isOnlineNow(), row: null };
  try {
    const { data, error, status } = await client
      .from('cloud_saves')
      .select('user_id, schema_version, save_json, updated_at')
      .eq('user_id', userId)
      .maybeSingle();
    if (error) return syncFailure(error, status);
    return { ok: true, row: data || null };
  } catch (err) {
    return syncFailure(err, 0);
  }
}

function syncFailure(error, status) {
  return { ok: false, offline: status === 0 || [502, 503, 504].includes(status), error: error?.message };
}

/** Guard against concurrent writers using the current row revision, or a unique insert. */
export async function uploadCloudSave(userId, db, expectedRevision, client = getSupabaseClient()) {
  if (!client || !userId) return { ok: false, error: 'Not signed in.' };
  if (!isOnlineNow()) return { ok: false, offline: true, error: 'Offline — saved locally.' };
  try {
    const table = client.from('cloud_saves');
    const payload = { schema_version: db.schemaVersion || SAVE_SCHEMA_VERSION, save_json: db };
    const query = expectedRevision === null
      ? table.insert({ ...payload, user_id: userId })
      : table.update(payload).eq('user_id', userId).eq('updated_at', expectedRevision);
    const { data, error, status } = await query.select('updated_at').maybeSingle();
    if (error?.code === '23505' || (!error && !data)) return { ok: false, stale: true };
    if (error) return syncFailure(error, status);
    return { ok: true, updatedAt: data.updated_at };
  } catch (err) {
    return syncFailure(err, 0);
  }
}

export async function upsertPublicProfile(userId, db, client = getSupabaseClient()) {
  if (!client || !userId || !isOnlineNow()) return { ok: false };
  try {
    const payload = buildProfilePayload(db, userId);
    const write = fields => client.from('profiles').upsert(fields, { onConflict: 'user_id' });
    let { error } = await write(payload);
    if (['PGRST204', '42703'].includes(error?.code) && /training_snapshot/i.test(error.message)) {
      const { training_snapshot, ...withoutSnap } = payload;
      ({ error } = await write(withoutSnap));
    }
    if (['PGRST204', '42703'].includes(error?.code) && /appearance|partner_accessory/i.test(error.message)) {
      // Presence still carries the look while a project awaits the additive SQL.
      const { appearance, partner_accessory, training_snapshot, ...legacy } = payload;
      ({ error } = await write(legacy));
    }
    return error ? { ok: false, error: error.message } : { ok: true };
  } catch {
    return { ok: false };
  }
}

export async function fetchFitathlonProfiles(userId, client = getSupabaseClient()) {
  if (!client || !userId || !isOnlineNow()) return [];
  try {
    const { data, error } = await client.from('profiles')
      .select('user_id, trainer_name, training_snapshot')
      .neq('user_id', userId).order('updated_at', { ascending: false }).limit(50);
    if (error || !Array.isArray(data)) return [];
    return data.filter(row => fitathlonId(row?.user_id) && row.user_id !== userId && row.training_snapshot?.fitathlon)
      .map(row => ({
        id: 'plaza-' + row.user_id,
        name: String(row.trainer_name || 'Plaza Trainer').slice(0, 24),
        snapshot: sanitizeFitathlonSnapshot(row.training_snapshot.fitathlon)
      }));
  } catch {
    return [];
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
      visitFingerprint: s.visit_fingerprint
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
        source: 'guild'
      } : {
        weekKey: titan.weekKey,
        bossId: titan.id,
        bossName: titan.name,
        bossType: titan.type,
        maxHp: RAID_BOSS_MAX_HP,
        currentHp: RAID_BOSS_MAX_HP,
        defeats: 0,
        strikes,
        source: 'guild'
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
          source: 'guild'
        };
      }
    } catch (err) {
      failed.push({ strike, error: err?.message || 'RPC error' });
    }
  }

  return { ok: failed.length === 0, confirmed, failed, latestBoss };
}
