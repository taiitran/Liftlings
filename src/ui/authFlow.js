const CODE_COOLDOWN = 60_000;
const EMAIL_FIELDS = new Set(['signup', 'signin', 'forgot', 'email']);
const CODE_TYPES = { 'signup-code': 'email', 'recovery-code': 'recovery', 'email-code': 'email_change' };
const BACK = { 'signup-code': 'signup', 'recovery-code': 'forgot', forgot: 'signin', 'email-code': 'email' };

export const normalizeCode = value => String(value ?? '').replace(/\s/g, '');

export function createAuthFlow(auth, { now = Date.now } = {}) {
  let state = { view: 'account', email: '', busy: false, error: '', message: '' };
  const resendTimes = new Map();

  function open(view, details = {}) {
    state = { view, email: state.email, busy: false, error: '', message: '', ...details };
  }

  function back() {
    if (!state.busy && state.view !== 'reset-password') open(BACK[state.view] || 'account');
  }

  const resendKey = () => state.view + ':' + state.email.toLowerCase();
  const resendSeconds = () => Math.max(0, Math.ceil(((resendTimes.get(resendKey()) || 0) - now()) / 1000));
  const setCooldown = () => resendTimes.set(resendKey(), now() + CODE_COOLDOWN);

  function fail(error) {
    state.error = error;
    return { ok: false, error };
  }

  async function run(action) {
    if (state.busy) return { ok: false };
    state.error = '';
    state.busy = true;
    try {
      return await action();
    } finally {
      state.busy = false;
    }
  }

  async function resend() {
    if (resendSeconds() || !['signup-code', 'recovery-code'].includes(state.view)) return { ok: false };
    return run(async () => {
      const result = await (state.view === 'signup-code' ? auth.resendSignup(state.email) : auth.resetPassword(state.email));
      if (!result.ok) return fail(result.error);
      setCooldown();
      state.message = 'A fresh code was requested. Use the most recent email.';
      return result;
    });
  }

  async function finishEmailCheck() {
    const result = await auth.getUser();
    if (!result.ok) return fail(result.error);
    const user = result.user;
    if (!user) return fail('Couldn’t check your email change. Sign in again to continue.');
    if (user.new_email || user.email?.toLowerCase() !== state.newEmail.toLowerCase()) {
      if (state.secondCode) {
        return fail('The change is still pending. Check both inboxes or request a new email change.');
      }
      const email = state.email === state.newEmail ? state.oldEmail : state.newEmail;
      open('email-code', {
        email, oldEmail: state.oldEmail, newEmail: state.newEmail, secondCode: true,
        message: 'First email confirmed — now enter the 6-digit code sent to your other email address.'
      });
      return { ok: true };
    }
    open('account', { email: '', message: 'Email updated!' });
    return { ok: true, user, completed: true };
  }

  async function submit(fields = {}, user = null) {
    return run(async () => {
      const { view } = state;
      const email = String(fields.email ?? state.email).trim().toLowerCase();
      const password = String(fields.password ?? '');
      if (EMAIL_FIELDS.has(view)) state.email = email;
      if (EMAIL_FIELDS.has(view) && !/^[^\s@]+@[^\s@]+$/.test(email)) return fail('Enter a valid email address.');
      if (view === 'signup' || view === 'password' || view === 'reset-password') {
        if (password.length < 6) return fail('Your password needs at least 6 characters.');
        if (view !== 'signup' && password !== fields.confirm) return fail('The passwords don’t match.');
      }
      let result;
      if (view === 'signup' || view === 'signin') {
        if (!password) return fail('Enter your password.');
        result = await (view === 'signup' ? auth.signUp(email, password) : auth.signIn(email, password));
        if (!result.ok) return fail(result.error);
        if (!result.session && view === 'signup') {
          open('signup-code', { email });
          setCooldown();
          return { ok: true };
        }
        if (!result.session) return fail('Couldn’t start your Guild session. Try signing in again.');
        open('account', { email: '', message: view === 'signup' ? 'Guild Account created!' : 'Welcome back to the Guild!' });
        return { ok: true, user: result.session.user, completed: true };
      }
      if (view === 'forgot') {
        result = await auth.resetPassword(email);
        if (!result.ok) return fail(result.error);
        open('recovery-code', { email });
        setCooldown();
        return { ok: true };
      }
      if (view === 'email') {
        const oldEmail = user?.email?.toLowerCase();
        if (!oldEmail) return fail('Sign in to change your email.');
        if (oldEmail === email) return fail('Enter an email different from your current address.');
        result = await auth.updateEmail(email);
        if (!result.ok) return fail(result.error);
        open('email-code', { email, oldEmail, newEmail: email });
        return { ok: true };
      }
      if (CODE_TYPES[view]) {
        if (view === 'email-code' && state.verified) return finishEmailCheck();
        const token = normalizeCode(fields.code);
        if (!/^\d{6}$/.test(token)) return fail('Enter the 6-digit code from your email.');
        result = await auth.verify(state.email, token, CODE_TYPES[view]);
        if (!result.ok) return fail(result.error);
        if (view === 'email-code') {
          state.verified = true;
          return finishEmailCheck();
        }
        if (!result.session) return fail('Couldn’t start your Guild session. Request a new code and try again.');
        if (view === 'recovery-code') {
          open('reset-password');
          return { ok: true, recoveryUser: result.session.user };
        }
        open('account', { email: '', message: 'Email verified. Welcome to the Guild!' });
        return { ok: true, user: result.session.user, completed: true };
      }
      if (view === 'password' || view === 'reset-password') {
        result = await auth.updatePassword(password);
        if (!result.ok) return fail(result.error);
        open('account', { email: '', message: 'Password updated!' });
        return { ok: true, user: result.user, completed: true };
      }
      if (view === 'signout') {
        result = await auth.signOut();
        if (!result.ok) return fail(result.error);
        open('account', { email: '', message: 'Signed out. Your save is on this device.' });
        return { ok: true, signedOut: true, completed: true };
      }
      return { ok: false };
    });
  }

  return { getState: () => state, open, back, submit, resend, resendSeconds };
}
