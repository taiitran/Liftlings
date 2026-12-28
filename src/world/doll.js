import { appearance } from '../data/wardrobe.js';
import { CELL, compositeDoll, materialPalette } from '../data/humanSprites.js';
import compiledLayers from '../data/humanLayers.json' with { type: 'json' };

export { paintPartner } from './partnerArt.js';

const layers = new Map();

// Use authored indices directly. Canvas readbacks can alter RGB values under
// browser fingerprinting protection, even when the source asset is lossless.
export function humanLayer(id) {
  if (layers.has(id)) return layers.get(id);
  const entry = Object.hasOwn(compiledLayers, id) && compiledLayers[id];
  if (!entry) return undefined;
  let layer;
  try {
    const [offset, encoded] = entry;
    const indices = Uint8Array.from(atob(encoded), byte => byte.charCodeAt(0));
    layer = new Uint8Array(CELL * CELL);
    layer.set(indices, offset);
  } catch {
    // Invalid generated data is treated as a missing layer and cached.
    layer = undefined;
  }
  layers.set(id, layer);
  return layer;
}

export function paintDoll(ctx, actor, dir, step) {
  const look = appearance(actor.look, actor);
  const palette = materialPalette(look);
  const pixels = compositeDoll(humanLayer, look, actor.archetype, dir, step);
  const frame = ctx.createImageData(CELL, CELL);
  for (let i = 0; i < pixels.length; i++) frame.data.set(palette[pixels[i]], i * 4);
  ctx.imageSmoothingEnabled = false;
  ctx.putImageData(frame, 0, 0);
}
