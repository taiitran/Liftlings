import { canMoveTo, directionBetween } from '../world/maps.js';
import { getEmoteMeta } from '../data/raids.js';
import { getSupabaseClient, isOnlineNow } from './supabase.js';

export const PLAZA_CHANNEL = 'grove-plaza-v1';
export const MOVE_THROTTLE_MS = 100; // <= 10 Hz max broadcast rate
export const CHEER_COOLDOWN_MS = 8000;
export const EMOTE_DISPLAY_MS = 3200;

/**
 * Pure, testable Plaza state reducer managing online peers, positions, emotes,
 * cheers, and selected Trainer Card inspection.
 */
export function createPlazaStateReducer(selfId = 'local-self') {
  let peers = new Map();
  let selectedPeerId = null;
  let lastCheerSentAt = new Map();
  let recentEvents = [];

  function pushEvent(evt) {
    recentEvents = [{ ...evt, at: evt.at || Date.now() }, ...recentEvents].slice(0, 12);
  }

  function normalizePeer(raw = {}, fallbackId = '') {
    const id = String(raw.id || raw.user_id || raw.presenceKey || fallbackId).trim();
    if (!id || id === selfId) return null;
    const prev = peers.get(id);
    return {
      id,
      trainerName: String(raw.trainerName || raw.trainer_name || prev?.trainerName || 'Trainer').slice(0, 24),
      trainerRank: String(raw.trainerRank || raw.trainer_rank || prev?.trainerRank || 'Rookie').slice(0, 32),
      plazaTitle: String(raw.plazaTitle || raw.plaza_title || prev?.plazaTitle || 'Grove Newcomer').slice(0, 32),
      leadSpeciesId: String(raw.leadSpeciesId || raw.lead_species_id || prev?.leadSpeciesId || 'mossby'),
      leadStage: Number.isInteger(raw.leadStage ?? raw.lead_stage) ? (raw.leadStage ?? raw.lead_stage) : (prev?.leadStage ?? 0),
      leadVariant: String(raw.leadVariant || raw.lead_variant || prev?.leadVariant || 'default'),
      badgeCount: Number.isFinite(Number(raw.badgeCount ?? raw.badge_count)) ? Number(raw.badgeCount ?? raw.badge_count) : (prev?.badgeCount ?? 0),
      totalVisits: Number.isFinite(Number(raw.totalVisits ?? raw.total_visits)) ? Number(raw.totalVisits ?? raw.total_visits) : (prev?.totalVisits ?? 0),
      x: Number.isFinite(Number(raw.x)) ? Number(raw.x) : (prev?.x ?? 7),
      y: Number.isFinite(Number(raw.y)) ? Number(raw.y) : (prev?.y ?? 5),
      dir: ['up', 'down', 'left', 'right'].includes(raw.dir) ? raw.dir : (prev?.dir || 'down'),
      emote: raw.emote !== undefined ? raw.emote : (prev?.emote || null),
      emoteUntil: raw.emoteUntil !== undefined ? raw.emoteUntil : (prev?.emoteUntil || 0),
      palette: raw.palette || prev?.palette || 'peer0',
      simulated: Boolean(raw.simulated ?? prev?.simulated ?? false),
      updatedAt: Date.now()
    };
  }

  return {
    getSelfId: () => selfId,
    syncPresence(presenceState = {}) {
      const next = new Map();
      for (const [key, metas] of Object.entries(presenceState || {})) {
        const meta = Array.isArray(metas) ? metas[0] : metas;
        if (!meta) continue;
        const p = normalizePeer({ ...meta, presenceKey: key }, key);
        if (p) next.set(p.id, p);
      }
      peers = next;
      if (selectedPeerId && !peers.has(selectedPeerId)) selectedPeerId = null;
      return this.listPeers();
    },
    join(rawPeer) {
      const p = normalizePeer(rawPeer);
      if (!p) return null;
      peers.set(p.id, p);
      pushEvent({ type: 'join', peerId: p.id, name: p.trainerName });
      return p;
    },
    leave(peerId) {
      const id = String(peerId || '');
      const existing = peers.get(id);
      if (!existing) return false;
      peers.delete(id);
      if (selectedPeerId === id) selectedPeerId = null;
      pushEvent({ type: 'leave', peerId: id, name: existing.trainerName });
      return true;
    },
    move(payload = {}) {
      const id = String(payload.id || payload.user_id || '');
      const existing = peers.get(id);
      if (!existing) return null;
      const x = Number.isFinite(Number(payload.x)) ? Math.max(0, Math.min(15, Number(payload.x))) : existing.x;
      const y = Number.isFinite(Number(payload.y)) ? Math.max(0, Math.min(9, Number(payload.y))) : existing.y;
      const dir = ['up', 'down', 'left', 'right'].includes(payload.dir)
        ? payload.dir
        : directionBetween(existing.x, existing.y, x, y);
      const updated = { ...existing, x, y, dir, updatedAt: Date.now() };
      peers.set(id, updated);
      return updated;
    },
    emote(payload = {}, now = Date.now()) {
      const id = String(payload.id || payload.user_id || '');
      const existing = peers.get(id);
      if (!existing) return null;
      const meta = getEmoteMeta(payload.emoteId || payload.emote);
      const updated = {
        ...existing,
        emote: meta.id,
        emoteUntil: now + EMOTE_DISPLAY_MS,
        updatedAt: now
      };
      peers.set(id, updated);
      pushEvent({ type: 'emote', peerId: id, name: existing.trainerName, emoteId: meta.id, symbol: meta.symbol, toast: meta.toast });
      return updated;
    },
    canCheer(targetId, now = Date.now()) {
      const last = lastCheerSentAt.get(String(targetId || '')) || 0;
      if (last <= 0) return { ok: true, remainingMs: 0 };
      const remaining = Math.max(0, CHEER_COOLDOWN_MS - (now - last));
      return { ok: remaining === 0, remainingMs: remaining };
    },
    recordCheerSent(targetId, now = Date.now()) {
      const id = String(targetId || '');
      const check = this.canCheer(id, now);
      if (!check.ok) return check;
      lastCheerSentAt.set(id, now);
      const target = peers.get(id);
      if (target) {
        peers.set(id, { ...target, emote: 'heart', emoteUntil: now + EMOTE_DISPLAY_MS });
      }
      pushEvent({ type: 'cheer-sent', peerId: id, name: target?.trainerName || 'Trainer' });
      return { ok: true, remainingMs: CHEER_COOLDOWN_MS };
    },
    receiveCheer(payload = {}, now = Date.now()) {
      const fromName = String(payload.fromName || 'A Trainer').slice(0, 24);
      pushEvent({ type: 'cheer-received', fromName, at: now });
      return { fromName, at: now };
    },
    selectPeer(peerId) {
      selectedPeerId = peerId && peers.has(peerId) ? peerId : null;
      return this.getSelectedPeer();
    },
    getSelectedPeer() {
      return selectedPeerId ? (peers.get(selectedPeerId) || null) : null;
    },
    getPeer(peerId) {
      return peers.get(String(peerId || '')) || null;
    },
    listPeers(now = Date.now()) {
      return Array.from(peers.values()).map(p => (
        p.emote && p.emoteUntil > now ? p : { ...p, emote: null }
      ));
    },
    getRecentEvents() {
      return recentEvents.slice();
    },
    clear() {
      peers.clear();
      selectedPeerId = null;
      recentEvents = [];
    }
  };
}

export function createSimulatedPeers() {
  return [
    {
      id: 'sim-lin',
      trainerName: 'Master Lin',
      trainerRank: 'Circuit Ace',
      plazaTitle: 'Guild Defender',
      leadSpeciesId: 'dewkit',
      leadStage: 0,
      badgeCount: 6,
      totalVisits: 14,
      x: 4,
      y: 6,
      dir: 'right',
      palette: 'peer0',
      simulated: true
    },
    {
      id: 'sim-rowan',
      trainerName: 'Rowan',
      trainerRank: 'Trailblazer',
      plazaTitle: 'Titan Striker',
      leadSpeciesId: 'thornip',
      leadStage: 0,
      badgeCount: 4,
      totalVisits: 9,
      x: 11,
      y: 5,
      dir: 'left',
      palette: 'peer1',
      simulated: true
    },
    {
      id: 'sim-sol',
      trainerName: 'Sol',
      trainerRank: 'Regional Champion',
      plazaTitle: 'Plaza Friend',
      leadSpeciesId: 'baskit',
      leadStage: 0,
      badgeCount: 9,
      totalVisits: 18,
      x: 10,
      y: 7,
      dir: 'up',
      palette: 'peer2',
      simulated: true
    },
    {
      id: 'sim-mira',
      trainerName: 'Mira',
      trainerRank: 'Grand Warden',
      plazaTitle: 'Guild Defender',
      leadSpeciesId: 'lumashell',
      leadStage: 0,
      badgeCount: 12,
      totalVisits: 27,
      x: 5,
      y: 7,
      dir: 'right',
      palette: 'peer3',
      simulated: true
    }
  ];
}

/**
 * Connects to Supabase Realtime Grove Plaza (Presence + throttled Broadcast),
 * or gracefully runs Local Plaza Preview Mode when unconfigured or offline.
 */
export function createPlazaSession({
  client = getSupabaseClient(),
  map,
  selfProfile,
  initialPos = { x: 7, y: 8, dir: 'up' },
  onChange = () => {},
  onCheer = () => {},
  onEmote = () => {},
  moveThrottleMs = MOVE_THROTTLE_MS
} = {}) {
  const selfId = selfProfile?.id || `local-${Math.random().toString(36).slice(2, 8)}`;
  const reducer = createPlazaStateReducer(selfId);
  const useLive = Boolean(client && isOnlineNow() && typeof client.channel === 'function');

  let mode = useLive ? 'connecting' : 'preview';
  let channel = null;
  let simTimer = null;
  let lastMoveSent = 0;
  let pendingMoveTimer = null;
  let queuedMove = null;
  let destroyed = false;
  let selfEmote = null;
  let selfEmoteUntil = 0;

  function emitChange() {
    if (destroyed) return;
    onChange({
      mode,
      peers: reducer.listPeers(),
      onlineCount: reducer.listPeers().length + 1,
      selectedPeer: reducer.getSelectedPeer(),
      selfEmote: selfEmote && selfEmoteUntil > Date.now() ? selfEmote : null,
      events: reducer.getRecentEvents()
    });
  }

  function startPreviewMode() {
    mode = 'preview';
    reducer.clear();
    for (const p of createSimulatedPeers()) reducer.join(p);
    emitChange();

    const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (reduced) return;

    simTimer = setInterval(() => {
      if (destroyed) return;
      const peers = reducer.listPeers();
      if (!peers.length) return;
      const pick = peers[Math.floor(Math.random() * peers.length)];
      if (!pick) return;

      // 35% chance to fire a cozy emote; 65% chance to take one gentle step
      if (Math.random() < 0.35) {
        const emotes = ['wave', 'cheer', 'flex', 'heart', 'rest'];
        const chosen = emotes[Math.floor(Math.random() * emotes.length)];
        reducer.emote({ id: pick.id, emoteId: chosen });
      } else if (map) {
        const dirs = [[0, -1, 'up'], [0, 1, 'down'], [-1, 0, 'left'], [1, 0, 'right']];
        const [dx, dy, dir] = dirs[Math.floor(Math.random() * dirs.length)];
        const nx = pick.x + dx;
        const ny = pick.y + dy;
        const blockedByLandmarkTag = (nx === 3 && ny === 4) || ((nx === 7 || nx === 8) && (ny === 3 || ny === 6));
        if (!blockedByLandmarkTag && canMoveTo(map, nx, ny) && ny >= 4 && ny <= 8 && nx >= 2 && nx <= 13) {
          reducer.move({ id: pick.id, x: nx, y: ny, dir });
        }
      }
      emitChange();
    }, 2600);
  }

  function connectLive() {
    try {
      channel = client.channel(PLAZA_CHANNEL, {
        config: {
          presence: { key: selfId },
          broadcast: { self: false }
        }
      });

      channel
        .on('presence', { event: 'sync' }, () => {
          reducer.syncPresence(channel.presenceState?.() || {});
          emitChange();
        })
        .on('presence', { event: 'join' }, ({ key, newPresences }) => {
          const meta = newPresences?.[0];
          if (meta) reducer.join({ ...meta, presenceKey: key });
          emitChange();
        })
        .on('presence', { event: 'leave' }, ({ key }) => {
          reducer.leave(key);
          emitChange();
        })
        .on('broadcast', { event: 'move' }, ({ payload }) => {
          reducer.move(payload);
          emitChange();
        })
        .on('broadcast', { event: 'emote' }, ({ payload }) => {
          const updated = reducer.emote(payload);
          if (updated) onEmote(updated, payload?.emoteId);
          emitChange();
        })
        .on('broadcast', { event: 'cheer' }, ({ payload }) => {
          if (payload?.toId === selfId) {
            const info = reducer.receiveCheer(payload);
            selfEmote = 'heart';
            selfEmoteUntil = Date.now() + EMOTE_DISPLAY_MS;
            onCheer(info);
            emitChange();
          }
        })
        .subscribe(async status => {
          if (destroyed) return;
          if (status === 'SUBSCRIBED') {
            mode = 'live';
            await channel.track({
              id: selfId,
              trainerName: selfProfile?.trainerName || 'Trainer',
              trainerRank: selfProfile?.trainerRank || 'Rookie',
              plazaTitle: selfProfile?.plazaTitle || 'Grove Newcomer',
              leadSpeciesId: selfProfile?.leadSpeciesId || 'mossby',
              leadStage: selfProfile?.leadStage ?? 0,
              leadVariant: selfProfile?.leadVariant || 'default',
              badgeCount: selfProfile?.badgeCount || 0,
              totalVisits: selfProfile?.totalVisits || 0,
              x: initialPos.x,
              y: initialPos.y,
              dir: initialPos.dir || 'up',
              palette: selfProfile?.palette || 'peer0'
            });
            emitChange();
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            // Graceful fallback so Grove Plaza never breaks when cloud is unreachable
            channel?.unsubscribe?.();
            channel = null;
            startPreviewMode();
          }
        });
    } catch {
      startPreviewMode();
    }
  }

  function flushMove(pos) {
    lastMoveSent = Date.now();
    if (channel && mode === 'live') {
      channel.send({
        type: 'broadcast',
        event: 'move',
        payload: { id: selfId, x: pos.x, y: pos.y, dir: pos.dir || 'down' }
      }).catch(() => {});
    }
  }

  function broadcastMove(x, y, dir = 'down') {
    const now = Date.now();
    const pos = { x, y, dir };
    if (now - lastMoveSent >= moveThrottleMs) {
      if (pendingMoveTimer) {
        clearTimeout(pendingMoveTimer);
        pendingMoveTimer = null;
      }
      flushMove(pos);
      return;
    }
    queuedMove = pos;
    if (!pendingMoveTimer) {
      pendingMoveTimer = setTimeout(() => {
        pendingMoveTimer = null;
        if (queuedMove && !destroyed) {
          const toSend = queuedMove;
          queuedMove = null;
          flushMove(toSend);
        }
      }, Math.max(10, moveThrottleMs - (now - lastMoveSent)));
    }
  }

  function sendEmote(emoteId) {
    const meta = getEmoteMeta(emoteId);
    selfEmote = meta.id;
    selfEmoteUntil = Date.now() + EMOTE_DISPLAY_MS;
    if (channel && mode === 'live') {
      channel.send({
        type: 'broadcast',
        event: 'emote',
        payload: { id: selfId, emoteId: meta.id, trainerName: selfProfile?.trainerName || 'Trainer' }
      }).catch(() => {});
    }
    emitChange();
    return meta;
  }

  function sendCheer(targetPeerId) {
    const res = reducer.recordCheerSent(targetPeerId);
    if (!res.ok) return res;
    if (channel && mode === 'live') {
      channel.send({
        type: 'broadcast',
        event: 'cheer',
        payload: {
          fromId: selfId,
          fromName: selfProfile?.trainerName || 'Trainer',
          toId: targetPeerId
        }
      }).catch(() => {});
    }
    emitChange();
    return res;
  }

  if (useLive) connectLive();
  else startPreviewMode();

  return {
    getMode: () => mode,
    getPeers: () => reducer.listPeers(),
    getPeer: id => reducer.getPeer(id),
    getSelfEmote: () => (selfEmote && selfEmoteUntil > Date.now() ? selfEmote : null),
    canCheer: id => reducer.canCheer(id),
    broadcastMove,
    sendEmote,
    sendCheer,
    destroy() {
      destroyed = true;
      if (simTimer) clearInterval(simTimer);
      if (pendingMoveTimer) clearTimeout(pendingMoveTimer);
      simTimer = null;
      pendingMoveTimer = null;
      if (channel) {
        try {
          channel.untrack?.();
          channel.unsubscribe?.();
        } catch {
          // Ignore teardown errors when offline
        }
        channel = null;
      }
    }
  };
}
