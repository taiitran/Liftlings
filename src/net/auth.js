import { getSupabaseClient, isCloudConfigured, isOnlineNow } from './supabase.js';

export function createAuthService({ client = getSupabaseClient(), env } = {}) {
  const getClient = () => client ?? getSupabaseClient(env);

  function configured() {
    return Boolean(getClient()) || isCloudConfigured(env);
  }

  async function getSession() {
    const sb = getClient();
    if (!sb || !isOnlineNow()) return { session: null, user: null, offline: !isOnlineNow(), configured: Boolean(sb) };
    try {
      const { data, error } = await sb.auth.getSession();
      if (error) return { session: null, user: null, error: error.message, configured: true };
      return { session: data?.session || null, user: data?.session?.user || null, configured: true };
    } catch (err) {
      return { session: null, user: null, error: err?.message || 'Unable to reach Guild server.', configured: true };
    }
  }

  async function signUp(email, password) {
    const sb = getClient();
    if (!sb) return { ok: false, error: 'Cloud server not configured. Playing in local-first mode.' };
    if (!isOnlineNow()) return { ok: false, error: 'You are offline. Sign up when back online.' };
    const cleanEmail = String(email || '').trim();
    if (!cleanEmail || !password || String(password).length < 6) {
      return { ok: false, error: 'Enter a valid email and password (6+ characters).' };
    }
    try {
      const { data, error } = await sb.auth.signUp({ email: cleanEmail, password: String(password) });
      if (error) return { ok: false, error: error.message };
      return {
        ok: true,
        user: data?.user || null,
        session: data?.session || null,
        needsEmailConfirm: Boolean(data?.user && !data?.session)
      };
    } catch (err) {
      return { ok: false, error: err?.message || 'Sign-up failed.' };
    }
  }

  async function signIn(email, password) {
    const sb = getClient();
    if (!sb) return { ok: false, error: 'Cloud server not configured. Playing in local-first mode.' };
    if (!isOnlineNow()) return { ok: false, error: 'You are offline. Sign in when back online.' };
    const cleanEmail = String(email || '').trim();
    if (!cleanEmail || !password) {
      return { ok: false, error: 'Enter your email and password.' };
    }
    try {
      const { data, error } = await sb.auth.signInWithPassword({ email: cleanEmail, password: String(password) });
      if (error) return { ok: false, error: error.message };
      return { ok: true, user: data?.user || null, session: data?.session || null };
    } catch (err) {
      return { ok: false, error: err?.message || 'Sign-in failed.' };
    }
  }

  async function signOut() {
    const sb = getClient();
    if (!sb) return { ok: true };
    try {
      const { error } = await sb.auth.signOut();
      if (error) return { ok: false, error: error.message };
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err?.message || 'Sign-out failed.' };
    }
  }

  function onAuthChange(callback) {
    const sb = getClient();
    if (!sb?.auth?.onAuthStateChange) return () => {};
    const { data } = sb.auth.onAuthStateChange((event, session) => {
      callback(event, session, session?.user || null);
    });
    return () => data?.subscription?.unsubscribe?.();
  }

  return { configured, getSession, signUp, signIn, signOut, onAuthChange };
}
