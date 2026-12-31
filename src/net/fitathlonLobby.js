import { filterChatMessage } from './chatFilter.js';
import { fitathlonParticipant, fitathlonSubmission, normalizeFitathlonRules } from '../training/fitathlon.js';

export function createFitathlonLobbySync({ store, getConnection }) {
  let inFlight = null;

  async function perform(action, options = {}) {
    const { userId, client, reason } = getConnection();
    if (!client || !userId) return { ok: false, reason };
    const db = store.getDb();
    const lobby = db.fitathlon.activeLobby;
    if (!['create', 'join'].includes(action) && (!lobby?.remote || lobby.selfId !== userId)) {
      return { ok: false, reason: 'Sign in with the account that joined this lobby.' };
    }
    const payload = {};
    if (['create', 'join', 'ready', 'start'].includes(action) || (action === 'read' && lobby.status === 'waiting')) {
      payload.profile = fitathlonParticipant(db, userId);
    }
    if (action === 'create' || action === 'edit') payload.rules = normalizeFitathlonRules(options.rules);
    if (action === 'start') payload.confirm = options.confirm === true;
    if (action === 'chat') {
      const filtered = filterChatMessage(options.message);
      if (!filtered.ok) return filtered;
      payload.message = filtered.text;
    }
    if ((action === 'read' || action === 'lock') && lobby?.status === 'active') {
      const { values, logIds } = fitathlonSubmission(db, lobby);
      payload.startedAt = lobby.startedAt;
      payload.values = values;
      payload.count = logIds.length;
    }
    try {
      const { data, error } = await client.rpc('fitathlon_lobby_action', {
        p_action: action, p_code: options.code || lobby?.code || '', p_payload: payload
      });
      if (error) return { ok: false, reason: error.code === 'P0001' ? error.message
        : 'Lobby sync is unavailable. Check your connection and the Fitathlon server setup.' };
      if (getConnection().userId !== userId || store.getDb().fitathlon.activeLobby?.id !== lobby?.id) {
        return { ok: false, reason: 'The signed-in lobby changed while syncing.' };
      }
      const saved = data?.left ? store.leaveFitathlon() : store.applyRemoteFitathlon(data, userId);
      return saved ? { ok: true } : { ok: false, reason: 'Could not save the lobby on this device.' };
    } catch {
      return { ok: false, reason: 'Lobby sync is unavailable. Check your connection and try again.' };
    }
  }

  async function act(action, options) {
    if (action === 'read' && !options?.afterPending && inFlight) return inFlight;
    // Wait for the pending poll before submitting a user action. Re-read the
    // current lobby when the action runs so a stale response cannot replace it.
    while (inFlight) await inFlight;
    const request = perform(action, options);
    inFlight = request;
    try {
      return await request;
    } finally {
      if (inFlight === request) inFlight = null;
    }
  }

  return { act, getConnection };
}
