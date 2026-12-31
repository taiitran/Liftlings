import { CELL, manaSeedCol } from '../data/humanSprites.js';
import { GEAR } from '../data/wardrobe.js';

const PIXELS = [
  '.....o.....',
  'o...oho...o',
  'ho..hgh..oh',
  'oghggrgghgo',
  '.ogcgggcgo.',
  '.ohhhhhho.',
  '..ooooooo..'
];
const COLORS = { o: '#b45309', g: '#facc15', h: '#fef08a', r: '#e34c65', c: '#39cbd6' };
export const CROWN_WIDTH = PIXELS[0].length;
export const CROWN_HEIGHT = PIXELS.length;

export function drawGoldCrown(ctx, x, y, scale = 1) {
  for (const [row, pixels] of PIXELS.entries()) {
    for (const [col, pixel] of [...pixels].entries()) {
      if (pixel === '.') continue;
      ctx.fillStyle = COLORS[pixel];
      ctx.fillRect(x + col * scale, y + row * scale, scale, scale);
    }
  }
}

const HAIR_TOP = { fade: 5, spikes: 2, topknot: 0, part: 3, fringe: 4, pixie: 3, pony: 3, bob: 4, straight: 4, bun: 1 };
const HAT_TOP = { cap: 2, beanie: 3, ears: 1, helm: 2, crown: 2 };

export function drawTrainerCrown(ctx, center, cellY, cellSize, look, dir, step) {
  // Anchor to the imported Mana Seed strips. Front/back frames shift the head
  // laterally by one source pixel while profile frames only move vertically.
  const col = manaSeedCol(step);
  const profile = dir === 'left' || dir === 'right';
  const bob = Number(profile ? col === 3 || col === 6 : col === 1 || col === 4);
  const sway = profile ? 0 : (dir === 'up' ? -1 : 1)
    * (col === 1 || col === 2 ? -1 : col === 4 || col === 5 ? 1 : 0);
  const hat = look?.equipped?.hat;
  const hair = HAIR_TOP[look?.hairStyle] ?? HAIR_TOP.spikes;
  const top = Math.min(hair, HAT_TOP[GEAR[hat]?.sprite || hat] ?? CELL);
  const scale = 2;
  const pixel = cellSize / CELL;
  drawGoldCrown(ctx, Math.round(center + sway * pixel - CROWN_WIDTH * scale / 2),
    Math.round(cellY + (top + bob) * pixel + 1 - CROWN_HEIGHT * scale), scale);
}

export function renderGoldCrown() {
  return `<canvas class="daily-gold-crown" data-daily-crown width="${CROWN_WIDTH}" height="${CROWN_HEIGHT}"
    role="img" aria-label="Crown of the Day" title="Crown of the Day" hidden></canvas>`;
}
