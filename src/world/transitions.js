import { canMoveTo, getPortalEntranceAt, HUB_PORTAL_ROUTES, TILE_SIZE as S } from './maps.js';

export function resolvePortalDestination(portalId, save, mapForId) {
  const route = HUB_PORTAL_ROUTES[portalId];
  if (portalId !== 'story-gate' || !save.storyStarted || !save.lastStoryLocation) return route;
  const { mapId, x, y, facing } = save.lastStoryLocation;
  const map = mapForId(mapId);
  if (map && canMoveTo(map, x, y) && !getPortalEntranceAt(map, x, y)) {
    return { ...route, map: mapId, pos: { x, y, dir: facing } };
  }
  return route;
}

export function durationForTransition(effect) {
  return effect === 'warp' ? 560 : 410;
}

export function drawDeparture(ctx, { effect, portal }, x, y, progress, reduced) {
  if (effect === 'door') {
    const cx = (portal.x + .5) * S, base = (portal.y + 1) * S - 8;
    if (portal.direction === 'down') {
      ctx.fillStyle = '#ffd68b55';
      ctx.fillRect(cx - 19, base - 34, 38, 38);
      return;
    }
    ctx.fillStyle = '#f4c572';
    ctx.fillRect(cx - 16, base - 29, 32, 3);
    ctx.fillRect(cx - 16, base - 29, 3, 29);
    ctx.fillRect(cx + 13, base - 29, 3, 29);
    ctx.fillStyle = '#231d2a';
    ctx.fillRect(cx - 13, base - 26, 26, 25);
    ctx.fillStyle = '#ffce7566';
    ctx.fillRect(cx - 13, base - 2, 26, 5);
    return;
  }

  const cx = x + S / 2, cy = y + S * .69;
  const radius = 26 + progress * 9;
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, radius);
  glow.addColorStop(0, '#c4fcf850');
  glow.addColorStop(1, '#64fff000');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
  if (reduced) return;
  for (let ring = 0; ring < 2; ring++) {
    for (let i = 0; i < 16; i++) {
      const angle = i * Math.PI / 8 + progress * 7 * (ring ? -1 : 1);
      const px = Math.round(cx + Math.cos(angle) * (radius - 4 * ring));
      const py = Math.round(cy + Math.sin(angle) * (9 + ring * 3) - 13 * ring);
      ctx.fillStyle = ring ? '#ffe492' : '#6df1ec';
      ctx.fillRect(px, py, i % 4 === 0 ? 5 : 3, i % 4 === 0 ? 4 : 2);
    }
  }
}

export function playWorldWipe({ effect, origin, start, duration }, { swap, done }) {
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const veil = document.createElement('div');
  veil.className = 'world-transition';
  veil.setAttribute('aria-hidden', 'true');
  veil.style.opacity = '0';
  document.body.append(veil);
  let swapped = false;
  let arrival = null;
  let rafId;

  function frame(now) {
    const t = Math.min(1, Math.max(0, (now - start) / duration));
    const closing = t < .58;
    const reveal = closing ? 0 : (t - .58) / .42;
    if (!closing && !swapped) {
      swapped = true;
      arrival = swap();
    }
    if (effect === 'door' && !reduced) {
      const cover = Math.min(1, Math.max(0, (t - .24) / .34));
      const x = closing ? origin.x : arrival?.x ?? innerWidth / 2;
      const y = closing ? origin.y : arrival?.y ?? innerHeight / 2;
      const max = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
      const radius = Math.round(max * (closing ? 1 - cover : reveal));
      veil.style.opacity = '1';
      veil.style.maskImage = radius ? `radial-gradient(circle at ${x}px ${y}px, transparent ${radius}px, #000 ${radius + 1}px)` : 'none';
    } else {
      const ramp = effect === 'warp' && !reduced ? .33 : .07;
      const opacity = closing ? Math.max(0, (t - ramp) / (.58 - ramp)) : 1 - reveal;
      veil.style.opacity = String(opacity);
      if (effect === 'warp') {
        veil.style.backgroundColor = reduced ? '#16343c' : t > .49 && t < .63 ? '#dcfff6' : '#19414c';
      }
    }
    if (t < 1) rafId = requestAnimationFrame(frame);
    else {
      veil.remove();
      done();
    }
  }
  rafId = requestAnimationFrame(frame);
  return () => {
    cancelAnimationFrame(rafId);
    veil.remove();
  };
}
