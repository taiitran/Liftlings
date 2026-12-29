import { getLiftlingSpriteMeta } from '../data/liftlingSprites.js';

const ink = '#261119';
const gold = ['#8f3e19', '#f7b32b', '#fff3a1'];
const steel = ['#3b415c', '#8ea6ba', '#e6f8ff'];
const red = ['#7e1b33', '#e23e46', '#ff8e6b'];

const ELEMENT_PARTICLES = {
  Leaf:  ['#8ae65c', '#d9f0b2'],
  Fire:  ['#ff8838', '#ffe375'],
  Water: ['#56c7ff', '#d6f4ff'],
  Stone: ['#ccb58a', '#efe6d5'],
  Gale:  ['#72e0d6', '#e0faf8'],
  Glow:  ['#c996ff', '#fff6bd']
};

// Async image cache with listener notification so canvases never cache incomplete draws.
const imageCache = new Map();
const loadListeners = new Set();

function notifyLiftlingLoaded() {
  for (const fn of loadListeners) {
    try { fn(); } catch { /* listener errors must not break caching */ }
  }
}

export function onLiftlingLoad(listener) {
  loadListeners.add(listener);
  return () => loadListeners.delete(listener);
}

export function getLiftlingImage(src) {
  if (!src) return null;
  if (imageCache.has(src)) return imageCache.get(src);
  if (typeof Image === 'undefined') return null;
  const img = new Image();
  img.addEventListener?.('load', notifyLiftlingLoaded, { once: true });
  img.addEventListener?.('error', notifyLiftlingLoaded, { once: true });
  img.src = src;
  imageCache.set(src, img);
  return img;
}

// Integer scanlines keep outlines crisp at native resolution, including curves.
function brush(ctx) {
  const rect = (x, y, w, h, c) => {
    ctx.fillStyle = c;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  };
  function gem(x, y, w, h, palette) {
    for (let row = -h; row <= h; row++) {
      const r = Math.round(Math.sqrt(1 - (row / (h + .2)) ** 2) * w);
      rect(x - r, y + row, r * 2 + 1, 1, ink);
      if (Math.abs(row) < h) {
        rect(x - r + 1, y + row, r * 2 - 1, 1, palette[row >= h * .4 ? 0 : 1]);
        if (row < 0) rect(x - r + 2, y + row, Math.max(1, r - 1), 1, palette[2]);
      }
    }
  }
  function sparkle(x, y) {
    rect(x - 1, y - 4, 3, 9, gold[1]);
    rect(x - 4, y - 1, 9, 3, gold[1]);
    rect(x - 1, y - 1, 3, 3, '#fffbe1');
  }
  function crown(x, y) {
    for (const dx of [-7, 0, 7]) {
      const top = y + (dx ? 3 : 1);
      gem(x + dx, top + 4, 3, 5, gold);
      rect(x + dx - 1, top, 2, 3, gold[2]);
    }
    rect(x - 10, y + 7, 21, 6, ink);
    rect(x - 9, y + 8, 19, 3, gold[1]);
    rect(x - 8, y + 8, 17, 1, gold[2]);
    gem(x, y + 9, 3, 3, red);
  }
  function goggles(x, y, side) {
    rect(side ? x : x - 10, y - 1, side ? 15 : 21, 2, ink);
    for (const dx of side ? [0] : [-10, 10]) {
      gem(x + dx, y, 10, 9, gold);
      gem(x + dx, y, 8, 7, ['#1e1d40', '#38375a', '#82dcf4']);
      rect(x + dx - 2, y - 2, 2, 2, '#fff');
    }
  }
  return { rect, gem, crown, sparkle, goggles };
}

// Front and profile eye centers, neck height and forepaw height inside a 96px cell.
// Rear accessories use the centered nape instead of the face.
export const FIT = {
  // Starter lines
  mossby:      [48,46,66,88, 46,46,66,88],
  mossbell:    [48,42,62,88, 46,42,62,88],
  grovecrest:  [48,38,58,88, 46,38,58,88],
  cinder:      [48,44,64,88, 46,44,64,88],
  flintuff:    [48,40,60,88, 46,40,60,88],
  solram:      [48,36,56,88, 46,36,56,88],
  ripplet:     [48,45,65,88, 46,45,65,88],
  tideroll:    [48,41,60,88, 46,41,60,88],
  oceara:      [48,37,56,88, 46,37,56,88],
  // Existing wild families
  dewkit:      [48,48,66,88, 46,48,66,88],
  dewmellow:   [48,44,62,88, 46,44,62,88],
  thornip:     [48,48,67,88, 46,48,67,88],
  bramblet:    [48,42,62,88, 46,42,62,88],
  baskit:      [48,46,64,88, 46,46,64,88],
  sunscutt:    [48,42,60,88, 46,42,60,88],
  plumbit:     [48,46,65,88, 46,46,65,88],
  pebblord:    [48,42,62,88, 46,42,62,88],
  breezow:     [48,46,64,88, 46,46,64,88],
  galewing:    [48,40,58,88, 46,40,58,88],
  lumashell:   [48,46,65,88, 46,46,65,88],
  lumaspire:   [48,42,60,88, 46,42,60,88],
  // New 3-stage families
  sproutdrake: [48,46,64,88, 46,46,64,88],
  fernwyrm:    [48,42,60,88, 46,42,60,88],
  sylvancrest: [48,38,56,88, 46,38,56,88],
  emberling:   [48,47,65,88, 46,47,65,88],
  pyreplume:   [48,42,60,88, 46,42,60,88],
  solarwing:   [48,38,56,88, 46,38,56,88],
  rivetkit:    [48,46,64,88, 46,46,64,88],
  ironscale:   [48,42,60,88, 46,42,60,88],
  ferricrest:  [48,37,55,88, 46,37,55,88],
  mossimp:     [48,46,65,88, 46,46,65,88],
  briarkin:    [48,42,61,88, 46,42,61,88],
  thornarch:   [48,37,56,88, 46,37,56,88],
  duskgrub:    [48,48,66,88, 46,48,66,88],
  veilpupa:    [48,45,63,88, 46,45,63,88],
  starflutter: [48,40,58,88, 46,40,58,88]
};

export function getPartnerFit(speciesId) {
  if (speciesId && Object.hasOwn(FIT, speciesId)) return FIT[speciesId];
  return [48, 44, 63, 88, 46, 44, 63, 88];
}

export function paintPartner(ctx, speciesId, item, dir) {
  if (!item || item === 'none') return;
  const rear = dir === 'up', side = dir === 'left';
  const fit = getPartnerFit(speciesId);
  const i = side ? 4 : 0;
  const x = rear ? 48 : fit[i], eye = fit[i + 1], neck = fit[i + 2], feet = fit[i + 3];
  const { rect, gem, crown, sparkle, goggles } = brush(ctx);
  const head = Math.max(4, eye - 24);
  if (item === 'tiny') crown(Math.max(12, Math.min(84, x)), Math.max(0, head - 14));
  if (item === 'goggles') {
    if (rear) gem(x, eye - 6, 18, 3, ['#35243a', '#85442a', '#d18e48']);
    else goggles(x, eye - 5, side);
  }
  if (item === 'ribbon') {
    const cx = rear ? x : x + 9;
    gem(cx - 6, head + 8, 6, 5, red);
    gem(cx + 6, head + 8, 6, 5, red);
    gem(cx, head + 8, 3, 4, gold);
  }
  if (item === 'cuffs') {
    for (const dx of side ? [-8, 12] : [-12, 12]) {
      gem(x + dx, feet - 5, 5, 4, steel);
      rect(x + dx - 1, feet - 7, 3, 4, gold[1]);
    }
  }
  if (item === 'bandana' || item === 'star') {
    const cloth = item === 'star' ? ['#31315f', '#6049c5', '#bc9ffe'] : red;
    const cx = x + (side ? 4 : 0);
    gem(cx, neck, 14, 4, cloth);
    for (let j = 0; j < 10; j++) {
      const mid = cx + (side ? -4 : 0);
      rect(mid - 9 + j, neck + j, 19 - j * 2, 1, ink);
      if (j < 8) rect(mid - 7 + j, neck + j, 15 - j * 2, 1, cloth[j > 5 ? 0 : 1]);
    }
    gem(cx + 12, neck + 2, 5, 3, cloth);
    if (item === 'star') sparkle(cx, neck + 3);
  }
}

/**
 * Compute lively, species-specific idle & walking motion transforms.
 * Pure math — safe for headless tests and reduced-motion accessibility.
 */
export function computeMotionTransform(profile = 'bouncy', timeSec = 0, { moving = false, reduced = false } = {}) {
  if (reduced) {
    return { offsetX: 0, offsetY: 0, scaleX: 1, scaleY: 1, shadowScale: 1, particleAlpha: 0 };
  }
  if (moving) {
    const phase = timeSec * 12;
    const hop = Math.abs(Math.sin(phase));
    return {
      offsetX: 0,
      offsetY: -Math.round(hop * 6),
      scaleX: 1 + (1 - hop) * 0.06,
      scaleY: 1 - (1 - hop) * 0.05 + hop * 0.04,
      shadowScale: 1 - hop * 0.22,
      particleAlpha: 0.45
    };
  }
  switch (profile) {
    case 'float': {
      const s = Math.sin(timeSec * 2.4);
      return {
        offsetX: Math.round(Math.cos(timeSec * 1.2) * 1.2),
        offsetY: Math.round(-4 + s * 3.5),
        scaleX: 1 - s * 0.02,
        scaleY: 1 + s * 0.025,
        shadowScale: 0.86 + s * 0.14,
        particleAlpha: 0.85
      };
    }
    case 'grounded': {
      const s = Math.sin(timeSec * 1.9);
      return {
        offsetX: 0,
        offsetY: 0,
        scaleX: 1 + s * 0.032,
        scaleY: 1 - s * 0.028,
        shadowScale: 1 + s * 0.04,
        particleAlpha: 0.4
      };
    }
    case 'flutter': {
      const s = Math.sin(timeSec * 5.2);
      return {
        offsetX: Math.round(Math.sin(timeSec * 2.6) * 1.5),
        offsetY: Math.round(-2.5 + s * 2.2),
        scaleX: 1 - s * 0.035,
        scaleY: 1 + s * 0.035,
        shadowScale: 0.9 + s * 0.1,
        particleAlpha: 0.75
      };
    }
    case 'stride': {
      const s = Math.sin(timeSec * 3.1);
      return {
        offsetX: 0,
        offsetY: Math.round(-Math.max(0, s) * 2.2),
        scaleX: 1 + (1 - Math.abs(s)) * 0.025,
        scaleY: 1 - (1 - Math.abs(s)) * 0.02,
        shadowScale: 1 - Math.max(0, s) * 0.08,
        particleAlpha: 0.55
      };
    }
    case 'bouncy':
    default: {
      const s = Math.abs(Math.sin(timeSec * 3.3));
      return {
        offsetX: 0,
        offsetY: -Math.round(s * 3.5),
        scaleX: 1 + (1 - s) * 0.045,
        scaleY: 1 - (1 - s) * 0.04,
        shadowScale: 1 - s * 0.14,
        particleAlpha: 0.6
      };
    }
  }
}

/**
 * Draw subtle pixel-art elemental ambient particles around a Liftling.
 * Pure ctx.fillRect() — zero getImageData() calls.
 */
export function drawElementParticles(ctx, element, cx, bottomY, size, timeSec) {
  const palette = ELEMENT_PARTICLES[element] || ELEMENT_PARTICLES.Leaf;
  const p1 = (timeSec * 0.55) % 1;
  const p2 = (timeSec * 0.55 + 0.5) % 1;
  const dot = Math.max(2, Math.round(size / 24));
  const drawDot = (phase, side, color) => {
    const px = Math.round(cx + side * (size * 0.34) + Math.sin(phase * Math.PI * 2) * dot * 1.4);
    const py = Math.round(bottomY - size * (0.2 + phase * 0.72));
    ctx.fillStyle = color;
    ctx.fillRect(px, py, dot, dot);
  };
  drawDot(p1, -1, palette[0]);
  drawDot(p2, 1, palette[1]);
}

/**
 * Resolve the sprite source for the overworld Following Partner.
 * Reserves `<id>_back.png` strictly for Phase 6E battles — never uses cropped
 * battle bust back sprites in the overworld. When a custom 4-direction `overworld`
 * sheet is present in manifest.json, it automatically takes priority.
 */
export function getOverworldPartnerSrc(speciesId, dir = 'down') {
  void dir;
  const meta = getLiftlingSpriteMeta(speciesId);
  return meta.overworld || meta.front;
}

/**
 * Pure ctx.drawImage() renderer for Liftlings loaded from public/sprites/liftlings/manifest.json.
 * ZERO ctx.getImageData() calls — safe under Brave Shields farbling.
 *
 * Returns true if the sprite image was loaded and rendered; false if still loading.
 */
export function drawLiftling(ctx, speciesId, {
  x = 0,
  y = 0,
  size = 64,
  dir = 'down',
  accessory = 'none',
  silhouette = false,
  motion = false,
  moving = false,
  timeSec = 0,
  reduced = false,
  particles = false
} = {}) {
  const meta = getLiftlingSpriteMeta(speciesId);
  const src = silhouette ? meta.silhouette : getOverworldPartnerSrc(speciesId, dir);
  const img = getLiftlingImage(src);
  if (!img || !img.complete || !img.naturalWidth) return false;

  const flip = !silhouette && !meta.overworld && dir === 'right';
  const rawW = meta.width;
  const rawH = meta.height;
  const maxDim = Math.max(1, rawW, rawH);
  // Fit comfortably inside the target box with crisp bottom-center feet anchor.
  const fitScale = (size * 0.9) / maxDim;
  const drawW = Math.max(1, Math.round(rawW * fitScale));
  const drawH = Math.max(1, Math.round(rawH * fitScale));

  const xf = motion
    ? computeMotionTransform(meta.motionProfile, timeSec, { moving, reduced })
    : { offsetX: 0, offsetY: 0, scaleX: 1, scaleY: 1, shadowScale: 1, particleAlpha: 0 };

  const cx = Math.round(x + size / 2 + xf.offsetX);
  const bottomY = Math.round(y + size - Math.max(2, Math.round(size * 0.04)) + xf.offsetY);

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(cx, bottomY);
  ctx.scale((flip ? -1 : 1) * xf.scaleX, xf.scaleY);
  ctx.drawImage(img, -Math.round(drawW / 2), -drawH, drawW, drawH);
  ctx.restore();

  if (!silhouette && accessory && accessory !== 'none') {
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    const accScale = size / 96;
    ctx.translate(Math.round(x + xf.offsetX), Math.round(y + xf.offsetY));
    ctx.scale(accScale * xf.scaleX, accScale * xf.scaleY);
    if (flip) {
      ctx.translate(96, 0);
      ctx.scale(-1, 1);
    }
    paintPartner(ctx, meta.id, accessory, flip ? 'left' : (dir === 'up' ? 'down' : dir));
    ctx.restore();
  }

  if (particles && !silhouette && !reduced && xf.particleAlpha > 0) {
    drawElementParticles(ctx, meta.element, cx, bottomY, size, timeSec);
  }
  return true;
}

/**
 * Draw a 2-frame menu strip icon via pure ctx.drawImage().
 */
export function drawLiftlingMenuIcon(ctx, speciesId, x, y, size = 32, frameIdx = 0) {
  const meta = getLiftlingSpriteMeta(speciesId);
  const img = getLiftlingImage(meta.menu);
  if (!img || !img.complete || !img.naturalWidth) return false;
  const fw = meta.menuFrameSize?.width || 24;
  const fh = meta.menuFrameSize?.height || 24;
  const count = meta.frames?.menu || 2;
  const col = Math.abs(Math.floor(frameIdx)) % count;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, col * fw, 0, fw, fh, Math.round(x), Math.round(y), Math.round(size), Math.round(size));
  return true;
}
