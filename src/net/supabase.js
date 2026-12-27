import { createClient } from '@supabase/supabase-js';

let cachedClient = null;
let cachedConfigKey = null;

function getDefaultEnv() {
  const viteEnv = import.meta.env;
  if (viteEnv) {
    return {
      VITE_SUPABASE_URL: import.meta.env.VITE_SUPABASE_URL,
      VITE_SUPABASE_ANON_KEY: import.meta.env.VITE_SUPABASE_ANON_KEY
    };
  }
  return globalThis.process?.env || {};
}

export function getSupabaseConfig(env = getDefaultEnv()) {
  const url = typeof env?.VITE_SUPABASE_URL === 'string' ? env.VITE_SUPABASE_URL.trim() : '';
  const anonKey = typeof env?.VITE_SUPABASE_ANON_KEY === 'string' ? env.VITE_SUPABASE_ANON_KEY.trim() : '';
  const configured = Boolean(
    url
    && anonKey
    && /^https?:\/\//i.test(url)
    && !url.includes('YOUR_PROJECT_ID')
    && !anonKey.includes('YOUR_SUPABASE_ANON_KEY')
  );
  return { url, anonKey, configured };
}

export function isCloudConfigured(env) {
  return getSupabaseConfig(env).configured;
}

export function getSupabaseClient(env) {
  const cfg = getSupabaseConfig(env);
  if (!cfg.configured) return null;
  const key = `${cfg.url}|${cfg.anonKey}`;
  if (cachedClient && cachedConfigKey === key) return cachedClient;
  cachedConfigKey = key;
  cachedClient = createClient(cfg.url, cfg.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
      storageKey: 'liftlings.supabase.auth'
    }
  });
  return cachedClient;
}

export function isOnlineNow(nav = globalThis.navigator) {
  if (!nav || typeof nav.onLine !== 'boolean') return true;
  return nav.onLine !== false;
}
