import { getSupabaseClient, isOnlineNow } from './supabase.js';

const friendlyErrors = {
  invalid_credentials: 'That email and password didn’t match. Try again or reset your password.',
  email_not_confirmed: 'Your email still needs confirmation. Open Create Guild Account to request a code.',
  otp_expired: 'That code is invalid or has expired. Check the latest email or request a new code.',
  over_email_send_rate_limit: 'Too many emails were requested. Wait a minute and try again.',
  over_request_rate_limit: 'Too many attempts. Wait a minute and try again.',
  weak_password: 'Choose a stronger password with at least 6 characters.',
  same_password: 'Choose a password different from your current one.',
  email_exists: 'That email is already linked to a Guild Account.',
  user_already_exists: 'That email is already linked to a Guild Account. Try signing in.',
  email_address_invalid: 'Enter a valid email address.',
  session_not_found: 'Your session expired. Sign in again to continue.',
  reauthentication_needed: 'Sign out and sign in again before changing your password.'
};

function friendlyAuthError(error, fallback) {
  if (friendlyErrors[error.code]) return friendlyErrors[error.code];
  const message = String(error.message || '').toLowerCase();
  if (message.includes('invalid login credentials')) return friendlyErrors.invalid_credentials;
  if (message.includes('email not confirmed')) return friendlyErrors.email_not_confirmed;
  if (error.status === 429 || message.includes('rate limit')) return friendlyErrors.over_request_rate_limit;
  if (error.name === 'AuthRetryableFetchError') return 'Couldn’t reach the Guild. Check your connection and try again.';
  return fallback;
}

export function createAuthService({ client = getSupabaseClient(), online = isOnlineNow } = {}) {
  const configured = () => Boolean(client);

  async function request(run, fallback, { requiresOnline = true } = {}) {
    if (!client) return { ok: false, error: 'Guild accounts are unavailable in this build. You can play as a Guest.' };
    if (requiresOnline && !online()) return { ok: false, error: 'You’re offline. Connect to the internet and try again.' };
    try {
      const { data, error } = await run(client.auth);
      if (!error) return { ok: true, ...data };
      return { ok: false, error: friendlyAuthError(error, fallback) };
    } catch {
      return { ok: false, error: 'Couldn’t reach the Guild. Check your connection and try again.' };
    }
  }

  function onAuthChange(callback) {
    if (!client) return () => {};
    const { data } = client.auth.onAuthStateChange((event, session) => callback(event, session?.user ?? null));
    return () => data.subscription.unsubscribe();
  }

  const getSession = () => request(auth => auth.getSession(), 'Couldn’t restore your Guild session.', { requiresOnline: false });
  async function signOut() {
    const result = await request(auth => auth.signOut({ scope: 'local' }), 'Couldn’t sign out. Try again.', { requiresOnline: false });
    if (result.ok) return result;
    const current = await getSession();
    return current.ok && !current.session ? { ok: true } : result;
  }

  return {
    configured,
    onAuthChange,
    getSession,
    signUp: (email, password) => request(auth => auth.signUp({ email, password }), 'Couldn’t create your Guild Account. Try again.'),
    signIn: (email, password) => request(auth => auth.signInWithPassword({ email, password }), 'Couldn’t sign in. Check your email and password.'),
    signOut,
    verify: (email, token, type) => request(auth => auth.verifyOtp({ email, token, type }), friendlyErrors.otp_expired),
    resendSignup: email => request(auth => auth.resend({ type: 'signup', email }), 'Couldn’t resend your code. Try again.'),
    resetPassword: email => request(auth => auth.resetPasswordForEmail(email), 'Couldn’t request a recovery code. Try again.'),
    updatePassword: password => request(auth => auth.updateUser({ password }), 'Couldn’t update your password. Try again.'),
    updateEmail: email => request(auth => auth.updateUser({ email }), 'Couldn’t request the email change. Try again.'),
    getUser: () => request(auth => auth.getUser(), 'Couldn’t check your email change. Try again.')
  };
}
