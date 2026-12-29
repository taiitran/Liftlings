import { getSpecies } from '../data/creatures.js';
import { drawLiftling, getLiftlingImage, onLiftlingLoad } from '../world/partnerArt.js';
import { getLiftlingFrontSrc, getLiftlingSilhouetteSrc } from '../data/liftlingSprites.js';
import { esc } from './kit.js';

export const EVO_TIMING = {
  setupMs: 1800,
  flashMs: 2800,
  crossfadeMs: 1400
};

/**
 * Pure, testable state machine for the classic Liftling Evolution Cutscene.
 * States:
 *   'setup' -> 'flash' (or 'crossfade' under prefers-reduced-motion) -> 'reveal' -> 'done'
 *   'setup' / 'flash' / 'crossfade' -> cancel() -> 'cancelled' -> 'done'
 */
export function createEvolutionStateMachine(entry, { reducedMotion = false } = {}) {
  const fromSp = getSpecies(entry?.fromSpeciesId);
  const toSp = getSpecies(entry?.toSpeciesId);
  const partnerName = String(entry?.nickname || fromSp.name).trim() || fromSp.name;

  let phase = 'setup';
  let elapsed = 0;
  let flashProgress = 0;
  let showNewSilhouette = false;
  let flashAlpha = 0;

  function tick(dtMs) {
    const dt = Math.max(0, Number(dtMs) || 0);
    if (phase === 'done' || phase === 'reveal' || phase === 'cancelled') return getState();
    elapsed += dt;

    if (phase === 'setup') {
      if (elapsed >= EVO_TIMING.setupMs) {
        phase = reducedMotion ? 'crossfade' : 'flash';
        elapsed = 0;
      }
    } else if (phase === 'crossfade') {
      flashProgress = Math.min(1, elapsed / EVO_TIMING.crossfadeMs);
      showNewSilhouette = flashProgress >= 0.5;
      flashAlpha = Math.sin(flashProgress * Math.PI) * 0.65;
      if (elapsed >= EVO_TIMING.crossfadeMs) {
        phase = 'reveal';
        elapsed = 0;
        flashAlpha = 0;
      }
    } else if (phase === 'flash') {
      flashProgress = Math.min(1, elapsed / EVO_TIMING.flashMs);
      // Accelerating oscillation swapping old and new pre-baked silhouettes.
      const freq = 2.5 + flashProgress * 12;
      const wave = Math.sin(elapsed * 0.001 * Math.PI * 2 * freq);
      showNewSilhouette = wave >= 0;
      flashAlpha = Math.max(0, flashProgress > 0.85 ? (flashProgress - 0.85) / 0.15 : (Math.abs(wave) > 0.9 ? 0.55 : 0.18 * flashProgress));
      if (elapsed >= EVO_TIMING.flashMs) {
        phase = 'reveal';
        elapsed = 0;
        flashAlpha = 0;
      }
    }
    return getState();
  }

  function cancel() {
    if (phase === 'setup' || phase === 'flash' || phase === 'crossfade') {
      phase = 'cancelled';
      elapsed = 0;
      flashAlpha = 0;
      showNewSilhouette = false;
    }
    return getState();
  }

  function advance() {
    if (phase === 'reveal' || phase === 'cancelled') {
      phase = 'done';
      return getState();
    }
    if (phase === 'setup') {
      phase = reducedMotion ? 'crossfade' : 'flash';
      elapsed = 0;
      return getState();
    }
    return getState();
  }

  function getMessage() {
    if (phase === 'cancelled') {
      return `Huh? ${partnerName} stopped evolving!`;
    }
    if (phase === 'setup' || phase === 'flash' || phase === 'crossfade') {
      return `What? ${partnerName} is evolving!`;
    }
    return `Congratulations! Your ${fromSp.name} evolved into ${toSp.name}!`;
  }

  function getState() {
    const canCancel = phase === 'setup' || phase === 'flash' || phase === 'crossfade';
    const canDismiss = phase === 'reveal' || phase === 'cancelled';
    return {
      phase,
      elapsed,
      flashProgress,
      showNewSilhouette,
      flashAlpha,
      reducedMotion,
      partnerName,
      fromSpecies: fromSp,
      toSpecies: toSp,
      canCancel,
      canDismiss,
      message: getMessage()
    };
  }

  return { tick, cancel, advance, getState };
}

/**
 * Mount the full-screen classic Evolution Cutscene overlay.
 * Uses pure ctx.drawImage() with offline-baked `_silhouette.png` assets (zero getImageData()).
 */
export function mountEvolutionCutscene({
  entry,
  reducedMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  onReveal = () => {},
  onCancel = () => {},
  onComplete = () => {}
}) {
  const sm = createEvolutionStateMachine(entry, { reducedMotion });
  getLiftlingImage(getLiftlingFrontSrc(entry.fromSpeciesId));
  getLiftlingImage(getLiftlingFrontSrc(entry.toSpeciesId));
  getLiftlingImage(getLiftlingSilhouetteSrc(entry.fromSpeciesId));
  getLiftlingImage(getLiftlingSilhouetteSrc(entry.toSpeciesId));

  const overlay = document.createElement('div');
  overlay.className = 'evo-overlay';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', 'Liftling evolution cutscene');
  overlay.innerHTML = `
    <div class="evo-stage">
      <div class="evo-canvas-wrap">
        <canvas id="evo-canvas" width="220" height="220" aria-hidden="true"></canvas>
        <div class="evo-flash" id="evo-flash" aria-hidden="true"></div>
      </div>
      <div class="evo-textbox panel">
        <p class="evo-line" id="evo-line">${esc(sm.getState().message)}</p>
        <div class="evo-controls">
          <button type="button" class="btn sm" id="evo-cancel-btn">Cancel (Esc / B)</button>
          <button type="button" class="btn gold sm" id="evo-next-btn" hidden>Continue ▸</button>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  const canvas = overlay.querySelector('#evo-canvas');
  const ctx = canvas.getContext('2d');
  const flashEl = overlay.querySelector('#evo-flash');
  const lineEl = overlay.querySelector('#evo-line');
  const cancelBtn = overlay.querySelector('#evo-cancel-btn');
  const nextBtn = overlay.querySelector('#evo-next-btn');

  const particles = Array.from({ length: 18 }, (_, i) => ({
    x: ((i * 37) % 190) + 15,
    phase: (i * 0.17) % 1,
    speed: 0.45 + (i % 4) * 0.18,
    size: i % 3 === 0 ? 6 : 4
  }));

  let rafId = null;
  let lastNow = 0;
  let revealed = false;
  let wasCancelled = false;
  let destroyed = false;

  function renderFrame(state, nowSec) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = false;

    const isSwapping = state.phase === 'flash' || state.phase === 'crossfade';
    if (isSwapping || state.phase === 'reveal') {
      const intensity = state.phase === 'reveal' ? 0.5 : (0.55 + state.flashProgress * 0.45);
      for (const p of particles) {
        const yNorm = (p.phase + nowSec * p.speed) % 1;
        const py = Math.round(canvas.height - yNorm * canvas.height);
        const px = Math.round(p.x + Math.sin(nowSec * 3 + p.phase * 10) * 6);
        ctx.fillStyle = yNorm > 0.6 ? `rgba(255,248,185,${intensity})` : `rgba(145,220,255,${intensity * 0.85})`;
        ctx.fillRect(px, py, p.size, p.size);
      }
    }

    if (state.phase === 'setup' || state.phase === 'cancelled') {
      drawLiftling(ctx, state.fromSpecies.id, {
        x: 30, y: 26, size: 160, dir: 'down', motion: true, timeSec: nowSec, reduced: reducedMotion
      });
    } else if (state.phase === 'flash') {
      const targetId = state.showNewSilhouette ? state.toSpecies.id : state.fromSpecies.id;
      const scalePulse = 1 + state.flashProgress * 0.08;
      const size = Math.round(160 * scalePulse);
      const off = Math.round((canvas.width - size) / 2);
      drawLiftling(ctx, targetId, {
        x: off, y: off - 4, size, dir: 'down', silhouette: true, motion: false
      });
    } else if (state.phase === 'crossfade') {
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - state.flashProgress);
      drawLiftling(ctx, state.fromSpecies.id, {
        x: 30, y: 26, size: 160, dir: 'down', silhouette: true
      });
      ctx.globalAlpha = Math.max(0, state.flashProgress);
      drawLiftling(ctx, state.toSpecies.id, {
        x: 30, y: 26, size: 160, dir: 'down', silhouette: true
      });
      ctx.restore();
    } else {
      drawLiftling(ctx, state.toSpecies.id, {
        x: 24, y: 20, size: 172, dir: 'down', motion: true, timeSec: nowSec, reduced: reducedMotion, particles: true
      });
    }

    flashEl.style.opacity = String(state.flashAlpha.toFixed(3));
    if (lineEl.textContent !== state.message) lineEl.textContent = state.message;
    cancelBtn.hidden = !state.canCancel;
    nextBtn.hidden = !state.canDismiss;
  }

  function finish() {
    if (destroyed) return;
    destroy();
    onComplete(entry, { cancelled: wasCancelled });
  }

  function handleCancel() {
    const st = sm.getState();
    if (!st.canCancel || wasCancelled) return;
    wasCancelled = true;
    const next = sm.cancel();
    onCancel(entry);
    renderFrame(next, performance.now() / 1000);
    nextBtn.focus?.();
  }

  function handleAdvance() {
    const next = sm.advance();
    if (next.phase === 'done') finish();
    else renderFrame(next, performance.now() / 1000);
  }

  function onKey(ev) {
    const st = sm.getState();
    if (st.canCancel && (ev.key === 'Escape' || ev.code === 'KeyB' || ev.key === 'b' || ev.key === 'B')) {
      ev.preventDefault();
      ev.stopImmediatePropagation?.();
      handleCancel();
      return;
    }
    if (st.canDismiss && (ev.key === ' ' || ev.key === 'Enter' || ev.key === 'Escape')) {
      ev.preventDefault();
      ev.stopImmediatePropagation?.();
      handleAdvance();
    }
  }

  function loop(now) {
    if (destroyed) return;
    const dt = lastNow ? Math.min(80, now - lastNow) : 16.7;
    lastNow = now;
    const st = sm.tick(dt);
    if (st.phase === 'reveal' && !revealed) {
      revealed = true;
      onReveal(entry);
      nextBtn.focus?.();
    }
    renderFrame(st, now / 1000);
    rafId = requestAnimationFrame(loop);
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    if (rafId != null) cancelAnimationFrame(rafId);
    unsubLoad();
    window.removeEventListener('keydown', onKey, true);
    overlay.remove();
  }

  const unsubLoad = onLiftlingLoad(() => {
    if (!destroyed) renderFrame(sm.getState(), performance.now() / 1000);
  });

  cancelBtn.addEventListener('click', handleCancel);
  nextBtn.addEventListener('click', handleAdvance);
  overlay.addEventListener('click', ev => {
    if (ev.target === nextBtn || ev.target === cancelBtn) return;
    if (sm.getState().canDismiss) handleAdvance();
  });
  window.addEventListener('keydown', onKey, true);
  renderFrame(sm.getState(), performance.now() / 1000);
  rafId = requestAnimationFrame(loop);

  return { destroy, cancel: handleCancel, advance: handleAdvance, getState: () => sm.getState() };
}
