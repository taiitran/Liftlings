/**
 * Pure, testable PWA state helpers and browser controller.
 * - Never auto-reloads or skips waiting during an active workout or battle.
 * - Captures beforeinstallprompt for an optional Install App button.
 * - Tracks offline status and iOS Safari "Add to Home Screen" hint.
 */

export function isActivityBlockingUpdate({ activeWorkoutId = null, battleActive = false } = {}) {
  return activeWorkoutId != null || battleActive === true;
}

export function shouldShowUpdateBanner({ updateReady = false, activeWorkoutId = null, battleActive = false } = {}) {
  return Boolean(updateReady) && !isActivityBlockingUpdate({ activeWorkoutId, battleActive });
}

export function isIosSafari(userAgent = '', platform = '', maxTouchPoints = 0) {
  const ua = String(userAgent || '');
  const isIosDevice = /iPad|iPhone|iPod/i.test(ua) || (platform === 'MacIntel' && maxTouchPoints > 1);
  if (!isIosDevice) return false;
  // Exclude non-Safari iOS shells that cannot show Safari's Add to Home Screen flow cleanly
  if (/CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo/i.test(ua)) return false;
  return /Safari/i.test(ua);
}

export function isStandaloneDisplay(win = globalThis.window, nav = globalThis.navigator) {
  if (nav?.standalone === true) return true;
  if (win?.matchMedia?.('(display-mode: standalone)')?.matches) return true;
  return false;
}

export function computeRestRemaining(restEndMs, nowMs = Date.now()) {
  const end = Number(restEndMs) || 0;
  if (end <= 0) return 0;
  return Math.max(0, Math.ceil((end - nowMs) / 1000));
}

export function formatRestClock(seconds) {
  const n = Math.max(0, Math.floor(Number(seconds) || 0));
  return 'Rest ' + Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0');
}

export function createPwaController({
  win = globalThis.window,
  nav = globalThis.navigator,
  swUrl = './sw.js',
  isProd = false,
  isBusy = () => false,
  onChange = () => {}
} = {}) {
  let deferredPrompt = null;
  let waitingWorker = null;
  let registration = null;
  let reloadingForUpdate = false;

  const state = {
    isOffline: nav ? nav.onLine === false : false,
    updateReady: false,
    swReady: false,
    canInstall: false,
    isStandalone: isStandaloneDisplay(win, nav),
    showIosHint: false
  };

  function refreshIosHint() {
    state.isStandalone = isStandaloneDisplay(win, nav);
    state.showIosHint = !state.isStandalone && !state.canInstall && isIosSafari(
      nav?.userAgent || '',
      nav?.platform || '',
      nav?.maxTouchPoints || 0
    );
  }
  refreshIosHint();

  function emit() {
    refreshIosHint();
    onChange(getState());
  }

  function getState() {
    return {
      isOffline: state.isOffline,
      updateReady: state.updateReady,
      swReady: state.swReady,
      canInstall: state.canInstall,
      isStandalone: state.isStandalone,
      showIosHint: state.showIosHint,
      updateVisible: shouldShowUpdateBanner({
        updateReady: state.updateReady,
        activeWorkoutId: isBusy() ? 'busy' : null,
        battleActive: false
      })
    };
  }

  function markWaiting(worker) {
    if (!worker) return;
    waitingWorker = worker;
    state.updateReady = true;
    emit();
  }

  function onOnline() {
    state.isOffline = false;
    emit();
  }

  function onOffline() {
    state.isOffline = true;
    emit();
  }

  function onBeforeInstallPrompt(ev) {
    ev.preventDefault();
    deferredPrompt = ev;
    state.canInstall = true;
    emit();
  }

  function onAppInstalled() {
    deferredPrompt = null;
    state.canInstall = false;
    state.isStandalone = true;
    state.showIosHint = false;
    emit();
  }

  function onControllerChange() {
    if (!reloadingForUpdate) return;
    reloadingForUpdate = false;
    win?.location?.reload?.();
  }

  async function register() {
    if (!isProd || !nav?.serviceWorker?.register) return null;
    try {
      registration = await nav.serviceWorker.register(swUrl, { updateViaCache: 'none' });
      if (registration.active) {
        state.swReady = true;
        emit();
      }
      if (registration.waiting && nav.serviceWorker.controller) {
        markWaiting(registration.waiting);
      }
      registration.addEventListener?.('updatefound', () => {
        const next = registration.installing;
        if (!next) return;
        next.addEventListener('statechange', () => {
          if (next.state === 'activated') {
            state.swReady = true;
            emit();
          } else if (next.state === 'installed' && nav.serviceWorker.controller) {
            markWaiting(next);
          }
        });
      });
      return registration;
    } catch {
      return null;
    }
  }

  function applyUpdate() {
    if (!waitingWorker || !state.updateReady) return { ok: false, reason: 'no-update' };
    if (isBusy()) return { ok: false, reason: 'busy' };
    reloadingForUpdate = true;
    try {
      waitingWorker.postMessage({ type: 'SKIP_WAITING' });
      return { ok: true };
    } catch {
      reloadingForUpdate = false;
      return { ok: false, reason: 'post-failed' };
    }
  }

  async function promptInstall() {
    if (!deferredPrompt) return { outcome: 'unavailable' };
    const promptEvent = deferredPrompt;
    deferredPrompt = null;
    state.canInstall = false;
    emit();
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      return choice || { outcome: 'dismissed' };
    } catch {
      return { outcome: 'error' };
    }
  }

  function init() {
    if (win?.addEventListener) {
      win.addEventListener('online', onOnline);
      win.addEventListener('offline', onOffline);
      win.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      win.addEventListener('appinstalled', onAppInstalled);
    }
    if (nav?.serviceWorker?.addEventListener) {
      nav.serviceWorker.addEventListener('controllerchange', onControllerChange);
    }
    register();
    emit();
  }

  function destroy() {
    if (win?.removeEventListener) {
      win.removeEventListener('online', onOnline);
      win.removeEventListener('offline', onOffline);
      win.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      win.removeEventListener('appinstalled', onAppInstalled);
    }
    if (nav?.serviceWorker?.removeEventListener) {
      nav.serviceWorker.removeEventListener('controllerchange', onControllerChange);
    }
  }

  function checkForUpdate() {
    return registration?.update?.().catch(() => null) || Promise.resolve(null);
  }

  return {
    init,
    destroy,
    getState,
    shouldShowUpdate: () => getState().updateVisible,
    applyUpdate,
    promptInstall,
    checkForUpdate,
    // Expose for tests
    _setWaitingForTest: markWaiting
  };
}
