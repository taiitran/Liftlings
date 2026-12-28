import { CELL, manaSeedCol, manaSeedRow, resolveManaSeedLayers } from '../data/humanSprites.js';

export { paintPartner } from './partnerArt.js';

const imageCache = new Map();
const loadListeners = new Set();

function notifyLoaded() {
  for (const fn of loadListeners) {
    try { fn(); } catch { /* listener errors must not break image caching */ }
  }
}

export function onDollLoad(listener) {
  loadListeners.add(listener);
  return () => loadListeners.delete(listener);
}

function getLayerImage(src) {
  if (imageCache.has(src)) return imageCache.get(src);
  if (typeof Image === 'undefined') return null;
  const img = new Image();
  img.addEventListener?.('load', notifyLoaded, { once: true });
  img.addEventListener?.('error', notifyLoaded, { once: true });
  img.src = src;
  imageCache.set(src, img);
  return img;
}

/**
 * Pure layered Mana Seed Demo 2.0 renderer.
 * Draws real artist-drawn 36×36 strips in strict zPos order via ctx.drawImage() ONLY.
 * Zero ctx.getImageData() readbacks — safe under Brave Shields farbling.
 *
 * Returns true if every active layer was loaded and painted.
 * Returns false if any layer is still loading (callers MUST NOT cache partial frames).
 */
export function paintDoll(ctx, actor, dir = 'down', step = 0) {
  const role = actor?.npc ? actor.id : actor?.archetype;
  const layers = resolveManaSeedLayers(actor?.look, role);
  const images = [];
  let ready = true;
  for (const layer of layers) {
    const img = getLayerImage(layer.path);
    if (!img || !img.complete || !img.naturalWidth) {
      ready = false;
      continue;
    }
    images.push(img);
  }
  if (!ready || !images.length) return false;

  const sx = manaSeedCol(step) * CELL;
  const sy = manaSeedRow(dir) * CELL;
  ctx.imageSmoothingEnabled = false;
  if (typeof ctx.clearRect === 'function') ctx.clearRect(0, 0, CELL, CELL);
  for (const img of images) {
    ctx.drawImage(img, sx, sy, CELL, CELL, 0, 0, CELL, CELL);
  }
  return true;
}
