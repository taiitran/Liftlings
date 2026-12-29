// Pure pixel-art 16:9 battle stage renderer (Gen-5 / PokéRogue aesthetic).
// Uses ONLY ctx.drawImage(), ctx.fillRect(), ctx.ellipse(), and globalAlpha.
// ZERO ctx.getImageData() calls — 100% immune to Brave Shields canvas farbling.

import { getLiftlingSpriteMeta } from '../data/liftlingSprites.js';
import { computeMotionTransform, getLiftlingImage } from '../world/partnerArt.js';

export const STAGE_W = 480;
export const STAGE_H = 270;

export const ENEMY_ANCHOR = { cx: 344, footY: 146, box: 108 };
export const PLAYER_ANCHOR = { cx: 132, footY: 244, box: 136 };

export const BIOME_PALETTES = {
  grove: {
    id: 'grove',
    label: 'Grove Field',
    skyTop: '#3e84b8',
    skyMid: '#7bc1e3',
    skyLow: '#c9eecf',
    cloud: '#f2f9f7',
    cloudShade: '#c6e2e6',
    hillFar: '#4c8f6e',
    hillNear: '#3b7352',
    treeDark: '#234a39',
    treeMid: '#316546',
    fieldA: '#5ea453',
    fieldB: '#4f9147',
    fieldEdge: '#7bc066',
    platTop: '#90cf6d',
    platMid: '#68a64d',
    platRim: '#d2f0a1',
    platSide: '#6d573e',
    platShadow: 'rgba(19, 44, 24, 0.42)'
  },
  dojo: {
    id: 'dojo',
    label: 'Dojo Floor',
    skyTop: '#352736',
    skyMid: '#583f4d',
    skyLow: '#a37158',
    cloud: '#f2d9b8',
    cloudShade: '#cfa27e',
    hillFar: '#6b473d',
    hillNear: '#4d322c',
    treeDark: '#2c1d1f',
    treeMid: '#49302e',
    fieldA: '#b48b5d',
    fieldB: '#9e764d',
    fieldEdge: '#d4b383',
    platTop: '#e0c597',
    platMid: '#bc9a69',
    platRim: '#f7e6bf',
    platSide: '#5b4232',
    platShadow: 'rgba(31, 18, 14, 0.44)'
  },
  coast: {
    id: 'coast',
    label: 'Coastal Arena',
    skyTop: '#2468a8',
    skyMid: '#59ace0',
    skyLow: '#b5eaf2',
    cloud: '#f6fcff',
    cloudShade: '#cbe4f2',
    hillFar: '#277ba3',
    hillNear: '#1e6288',
    treeDark: '#1b506e',
    treeMid: '#317996',
    fieldA: '#3ca3ba',
    fieldB: '#318ea6',
    fieldEdge: '#9fe3eb',
    platTop: '#ead7a5',
    platMid: '#cfb67e',
    platRim: '#fff2cf',
    platSide: '#8c744c',
    platShadow: 'rgba(17, 51, 70, 0.36)'
  },
  shrine: {
    id: 'shrine',
    label: 'Shrine Arena',
    skyTop: '#1d2647',
    skyMid: '#374878',
    skyLow: '#6f87ad',
    cloud: '#b8cbe3',
    cloudShade: '#7a92b5',
    hillFar: '#2a3959',
    hillNear: '#1e2c45',
    treeDark: '#141f36',
    treeMid: '#233352',
    fieldA: '#4c616e',
    fieldB: '#3f525e',
    fieldEdge: '#7e9ba3',
    platTop: '#8aa09a',
    platMid: '#687d7a',
    platRim: '#c7dbd1',
    platSide: '#3a4654',
    platShadow: 'rgba(10, 14, 28, 0.48)'
  }
};

export const EFFECT_PALETTES = {
  Leaf:    ['#8ef056', '#46ab3c', '#e6ffb8'],
  Fire:    ['#ff6d2e', '#ffbf3b', '#fff5b8'],
  Water:   ['#3eb4ff', '#1e6ed4', '#d9f6ff'],
  Stone:   ['#c7b08a', '#7c6b50', '#f0e7d5'],
  Gale:    ['#6ee8de', '#2fa19f', '#e8fffe'],
  Glow:    ['#c98cff', '#7e48d1', '#fff7ba'],
  Neutral: ['#ffffff', '#ffdf7e', '#cfd8e3']
};

export function pickBattleBiome(battleState, regionTheme = 'verdant') {
  const ctxBiome = battleState?.context?.biome;
  if (ctxBiome && Object.hasOwn(BIOME_PALETTES, ctxBiome)) return ctxBiome;
  if (battleState?.mode === 'dojo') return 'dojo';
  if (battleState?.mode === 'arena' || battleState?.context?.isArena || battleState?.mode === 'raid' || battleState?.mode === 'colosseum') return 'shrine';
  const t = String(regionTheme || '').toLowerCase();
  if (t.includes('coast') || t.includes('gale') || t.includes('tide')) return 'coast';
  if (t.includes('cinder') || t.includes('ember') || t.includes('dojo')) return 'dojo';
  return 'grove';
}

/**
 * Resolve the battle sprite URL from public/sprites/liftlings/manifest.json.
 * - Enemy Liftling ALWAYS uses `<id>_front.png`.
 * - Player Liftling uses `<id>_back.png` (Phase 6D.2 baked back sprites),
 *   falling back to `_front.png` strictly if `_back.png` is missing.
 */
export function resolveBattleSpriteSrc(speciesId, side = 'enemy') {
  const meta = getLiftlingSpriteMeta(speciesId);
  if (side === 'player') {
    return meta.back || meta.front;
  }
  return meta.front;
}

export function hpZoneColor(ratio) {
  if (ratio <= 0.2) return 'low';
  if (ratio <= 0.5) return 'mid';
  return 'high';
}

function drawRoundedEllipse(ctx, cx, cy, rx, ry, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(Math.round(cx), Math.round(cy), Math.round(rx), Math.round(ry), 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawBackdrop(ctx, biome, timeSec, reduced) {
  const p = BIOME_PALETTES[biome] || BIOME_PALETTES.grove;
  const drift = reduced ? 0 : Math.floor((timeSec * 4) % (STAGE_W + 90));

  // Sky bands (crisp pixel gradient steps)
  const skyBands = [
    [0, 34, p.skyTop],
    [34, 30, p.skyMid],
    [64, 34, p.skyLow]
  ];
  for (const [y, h, c] of skyBands) {
    ctx.fillStyle = c;
    ctx.fillRect(0, y, STAGE_W, h);
  }
  // Subtle dithering line between sky bands
  ctx.fillStyle = p.skyMid;
  for (let x = 0; x < STAGE_W; x += 6) ctx.fillRect(x, 32, 3, 2);
  ctx.fillStyle = p.skyLow;
  for (let x = 2; x < STAGE_W; x += 6) ctx.fillRect(x, 62, 3, 2);

  // Drifting pixel clouds (or subtle lanterns for dojo/shrine)
  if (biome === 'dojo') {
    // Timber pillars + glowing wall lanterns
    ctx.fillStyle = p.treeDark;
    for (const px of [24, 152, 328, 444]) {
      ctx.fillRect(px, 0, 12, 108);
    }
    ctx.fillStyle = p.cloudShade;
    ctx.fillRect(0, 74, STAGE_W, 3);
    for (const lx of [92, 240, 390]) {
      const sway = reduced ? 0 : Math.round(Math.sin(timeSec * 1.8 + lx) * 1.2);
      ctx.fillStyle = '#2d1c1e';
      ctx.fillRect(lx + 4, 0, 2, 20);
      ctx.fillStyle = '#e86f38';
      ctx.fillRect(lx + sway - 3, 20, 16, 18);
      ctx.fillStyle = '#ffd57a';
      ctx.fillRect(lx + sway, 23, 10, 12);
      ctx.fillStyle = '#2d1c1e';
      ctx.fillRect(lx + sway - 2, 18, 14, 3);
      ctx.fillRect(lx + sway - 2, 38, 14, 3);
    }
  } else {
    const clouds = [
      { x: 40, y: 18, w: 58 },
      { x: 210, y: 26, w: 72 },
      { x: 372, y: 15, w: 52 }
    ];
    for (const cl of clouds) {
      const cx = ((cl.x - drift + STAGE_W + 90) % (STAGE_W + 90)) - 45;
      ctx.fillStyle = p.cloudShade;
      ctx.fillRect(cx + 2, cl.y + 8, cl.w, 6);
      ctx.fillStyle = p.cloud;
      ctx.fillRect(cx, cl.y + 4, cl.w, 6);
      ctx.fillRect(cx + 10, cl.y, cl.w - 20, 6);
      ctx.fillRect(cx + 18, cl.y - 3, Math.max(12, cl.w - 38), 4);
    }
    if (biome === 'shrine') {
      // Twinkling night stars
      for (let i = 0; i < 16; i++) {
        const sx = (i * 59 + 19) % STAGE_W;
        const sy = (i * 23 + 7) % 54;
        const alpha = reduced ? 0.8 : 0.45 + 0.55 * Math.abs(Math.sin(timeSec * 1.9 + i));
        ctx.fillStyle = `rgba(255,244,186,${alpha.toFixed(2)})`;
        ctx.fillRect(sx, sy, i % 3 === 0 ? 3 : 2, i % 3 === 0 ? 3 : 2);
      }
    }
  }

  // Far horizon silhouette hills / waves
  ctx.fillStyle = p.hillFar;
  ctx.fillRect(0, 82, STAGE_W, 24);
  for (let x = 0; x < STAGE_W; x += 28) {
    const h = 8 + ((x * 13) % 14);
    ctx.fillRect(x, 82 - h, 30, h);
  }

  // Midground treeline / coastal ridge
  ctx.fillStyle = p.hillNear;
  ctx.fillRect(0, 94, STAGE_W, 22);
  if (biome === 'grove') {
    for (let x = 6; x < STAGE_W; x += 22) {
      const h = 14 + ((x * 7) % 12);
      ctx.fillStyle = p.treeDark;
      ctx.fillRect(x, 96 - h, 18, h);
      ctx.fillStyle = p.treeMid;
      ctx.fillRect(x + 2, 96 - h + 2, 12, h - 6);
    }
  } else if (biome === 'coast') {
    // Shimmering ocean stripes
    ctx.fillStyle = '#9fe3eb';
    const waveOff = reduced ? 0 : Math.floor((timeSec * 12) % 24);
    for (let x = -24; x < STAGE_W + 24; x += 36) {
      ctx.fillRect(x + waveOff, 102, 16, 2);
      ctx.fillRect(x + 18 - waveOff, 110, 12, 2);
    }
  }

  // Ground field with crisp depth stripes
  ctx.fillStyle = p.fieldEdge;
  ctx.fillRect(0, 112, STAGE_W, 4);
  let y = 116;
  let bandH = 12;
  let alt = false;
  while (y < STAGE_H) {
    ctx.fillStyle = alt ? p.fieldB : p.fieldA;
    ctx.fillRect(0, y, STAGE_W, bandH);
    y += bandH;
    bandH = Math.min(28, bandH + 4);
    alt = !alt;
  }

  // Subtle decorative grass tufts / shrine pavers
  if (biome === 'grove') {
    ctx.fillStyle = '#3f783b';
    for (const [tx, ty] of [[42, 134], [218, 128], [418, 178], [268, 224], [64, 174]]) {
      ctx.fillRect(tx, ty, 3, 5);
      ctx.fillRect(tx + 4, ty + 2, 3, 3);
      ctx.fillRect(tx - 3, ty + 2, 2, 3);
    }
  } else if (biome === 'dojo') {
    // Crisp tatami seam lines
    ctx.fillStyle = '#6f5137';
    for (let lx = 0; lx < STAGE_W; lx += 80) {
      ctx.fillRect(lx, 116, 2, STAGE_H - 116);
    }
  }
}

function drawPlatform(ctx, cx, footY, rx, ry, biome) {
  const p = BIOME_PALETTES[biome] || BIOME_PALETTES.grove;
  // Drop shadow under platform rim
  drawRoundedEllipse(ctx, cx, footY + 7, rx + 2, ry + 1, p.platSide);
  drawRoundedEllipse(ctx, cx, footY + 1, rx + 4, ry + 2, p.platRim);
  drawRoundedEllipse(ctx, cx, footY, rx, ry, p.platMid);
  drawRoundedEllipse(ctx, cx, footY - 2, rx * 0.84, ry * 0.72, p.platTop);
}

function drawBattleSprite(ctx, unit, side, {
  slideX = 0,
  lungeX = 0,
  lungeY = 0,
  shakeX = 0,
  faintY = 0,
  faintState = 'alive',
  shadowScale = 1,
  scaleX = 1,
  scaleY = 1,
  alpha = 1,
  hidden = false,
  timeSec = 0,
  reduced = false
}) {
  // Completely skip rendering both sprite AND shadow once fainted or caught
  if (!unit || hidden || faintState === 'fainted' || alpha <= 0 || scaleX <= 0.01 || scaleY <= 0.01) return false;
  const meta = getLiftlingSpriteMeta(unit.speciesId);
  const src = resolveBattleSpriteSrc(unit.speciesId, side);
  const img = getLiftlingImage(src);
  const anchor = side === 'enemy' ? ENEMY_ANCHOR : PLAYER_ANCHOR;
  const cx = Math.round(anchor.cx + slideX);
  const footY = Math.round(anchor.footY);

  const isFainting = faintState === 'fainting' || faintY > 0;
  const xf = computeMotionTransform(meta.motionProfile, timeSec + (side === 'enemy' ? 0.9 : 0), {
    reduced: reduced || unit.fainted || isFainting
  });

  // Grounded elliptical shadow on the platform (shrinks & fades strictly in sync while fainting)
  if (alpha > 0.02 && shadowScale > 0.02) {
    const shRx = Math.round((side === 'enemy' ? 30 : 38) * xf.shadowScale * shadowScale * Math.min(1.2, Math.abs(scaleX)));
    const shRy = Math.round((side === 'enemy' ? 8 : 10) * xf.shadowScale * shadowScale * Math.min(1.2, Math.abs(scaleY)));
    ctx.save();
    ctx.globalAlpha = Math.max(0, alpha * shadowScale);
    drawRoundedEllipse(ctx, cx + lungeX, footY + 1, Math.max(1, shRx), Math.max(1, shRy), 'rgba(15, 23, 35, 0.36)');
    ctx.restore();
  }

  if (!img || !img.complete || !img.naturalWidth) {
    return false;
  }

  const rawW = img.naturalWidth || meta.width || 64;
  const rawH = img.naturalHeight || meta.height || 64;
  const maxDim = Math.max(1, rawW, rawH);
  // Crisp framing inside platform box so tall & wide sprites never clip HUD plates
  const fitScale = anchor.box / maxDim;
  const drawW = Math.max(1, Math.round(rawW * fitScale));
  const drawH = Math.max(1, Math.round(rawH * fitScale));

  ctx.save();
  // Clip cleanly at the platform's baseline while fainting so the sprite sinks behind the floor
  if (isFainting) {
    ctx.beginPath();
    ctx.rect(0, 0, STAGE_W, footY + 4);
    ctx.clip();
  }
  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.translate(
    Math.round(cx + lungeX + shakeX + xf.offsetX),
    Math.round(footY + lungeY + faintY + xf.offsetY)
  );
  ctx.scale(xf.scaleX * scaleX, xf.scaleY * scaleY);
  ctx.drawImage(img, -Math.round(drawW / 2), -drawH, drawW, drawH);
  ctx.restore();
  return true;
}

function drawPixelHeart(ctx, cx, cy, size, color) {
  const s = Math.max(1, Math.round(size));
  const x = Math.round(cx);
  const y = Math.round(cy);
  ctx.fillStyle = color;
  ctx.fillRect(x - s * 2, y - s, s * 2, s * 2);
  ctx.fillRect(x + s, y - s, s * 2, s * 2);
  ctx.fillRect(x - s * 3, y, s * 6, s * 2);
  ctx.fillRect(x - s * 2, y + s * 2, s * 4, s);
  ctx.fillRect(x - s, y + s * 3, s * 2, s);
}

function drawBattleFx(ctx, fx) {
  if (!fx) return;
  const p = Math.max(0, Math.min(1, fx.progress || 0));
  ctx.save();

  if (fx.type === 'treat-toss') {
    // Smooth parabolic arc from player platform to wild enemy platform
    const x = Math.round(PLAYER_ANCHOR.cx + 12 + (ENEMY_ANCHOR.cx - PLAYER_ANCHOR.cx - 12) * p);
    const baseLine = (PLAYER_ANCHOR.footY - 46) + ((ENEMY_ANCHOR.footY - 40) - (PLAYER_ANCHOR.footY - 46)) * p;
    const arc = Math.sin(p * Math.PI) * 96;
    const y = Math.round(baseLine - arc);
    // Warm golden treat glow + crisp pixel berry-biscuit
    ctx.globalAlpha = 0.38;
    drawRoundedEllipse(ctx, x, y, 10, 10, '#ffe88a');
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#4a2614';
    ctx.fillRect(x - 6, y - 6, 12, 12);
    ctx.fillStyle = '#f2b144';
    ctx.fillRect(x - 5, y - 5, 10, 10);
    ctx.fillStyle = '#ffe594';
    ctx.fillRect(x - 4, y - 4, 6, 4);
    ctx.fillStyle = '#e85d75';
    ctx.fillRect(x - 2, y + 1, 4, 3);
  } else if (fx.type === 'treat-suspense') {
    // Warm rising sparkles & soft aura around the wild Liftling
    const cx = ENEMY_ANCHOR.cx;
    const cy = ENEMY_ANCHOR.footY - 40;
    for (let i = 0; i < 6; i++) {
      const ang = (Math.PI * 2 * i) / 6 + p * Math.PI * 1.5;
      const rad = 32 + Math.sin(p * Math.PI) * 14;
      const sx = Math.round(cx + Math.cos(ang) * rad);
      const sy = Math.round(cy + Math.sin(ang) * (rad * 0.55) - p * 12);
      ctx.globalAlpha = 0.4 + 0.6 * Math.sin(p * Math.PI);
      ctx.fillStyle = i % 2 === 0 ? '#ffe88a' : '#ffb8d4';
      ctx.fillRect(sx - 2, sy - 2, 4, 4);
    }
  } else if (fx.type === 'treat-success') {
    // Burst of pixel hearts + stars rising above the caught wild Liftling
    const cx = ENEMY_ANCHOR.cx;
    const cy = ENEMY_ANCHOR.footY - 44;
    ctx.globalAlpha = Math.max(0, 1 - p * 0.85);
    for (let i = 0; i < 5; i++) {
      const dx = (i - 2) * 20;
      const dy = -p * (26 + (i % 3) * 18) - Math.abs(i - 2) * 4;
      drawPixelHeart(ctx, cx + dx, cy + dy, i === 2 ? 2.4 : 1.7, i % 2 === 0 ? '#ff6f9c' : '#ffcf5c');
    }
    for (let i = 0; i < 10; i++) {
      const ang = (Math.PI * 2 * i) / 10;
      const rad = 12 + p * 54;
      const sx = Math.round(cx + Math.cos(ang) * rad);
      const sy = Math.round(cy + Math.sin(ang) * rad * 0.72);
      ctx.fillStyle = i % 2 === 0 ? '#fff6bd' : '#ff9bc0';
      ctx.fillRect(sx - 2, sy - 2, 4, 4);
    }
  } else if (fx.type === 'sendout-burst') {
    const anchor = fx.side === 'enemy' ? ENEMY_ANCHOR : PLAYER_ANCHOR;
    const cx = anchor.cx;
    const cy = anchor.footY - 12;
    const rad = Math.round(14 + p * 58);
    ctx.globalAlpha = Math.max(0, (1 - p) * 0.85);
    ctx.strokeStyle = '#fff5b8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rad, Math.round(rad * 0.35), 0, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const ang = (Math.PI * 2 * i) / 8 + p * 0.8;
      const sx = Math.round(cx + Math.cos(ang) * (rad * 0.9));
      const sy = Math.round(cy - p * 36 + Math.sin(ang) * 10);
      ctx.fillStyle = i % 2 === 0 ? '#ffffff' : '#ffe082';
      ctx.fillRect(sx - 2, sy - 2, 4, 4);
    }
  } else if (fx.type === 'retreat-dust') {
    // 3 crisp pixel dust puffs on lower-left platform as partner dashes left
    const puffs = [
      { x: PLAYER_ANCHOR.cx - 8, y: PLAYER_ANCHOR.footY - 8, s: 12 },
      { x: PLAYER_ANCHOR.cx - 32, y: PLAYER_ANCHOR.footY - 14, s: 15 },
      { x: PLAYER_ANCHOR.cx - 56, y: PLAYER_ANCHOR.footY - 10, s: 11 }
    ];
    for (let i = 0; i < puffs.length; i++) {
      const pf = puffs[i];
      const lp = Math.max(0, Math.min(1, p * 1.3 - i * 0.14));
      if (lp <= 0) continue;
      ctx.globalAlpha = Math.max(0, (1 - lp) * 0.85);
      const r = Math.round(pf.s * (0.5 + lp * 0.7));
      drawRoundedEllipse(ctx, pf.x - lp * 10, pf.y - lp * 12, r, Math.round(r * 0.7), '#e8eef5');
    }
  }

  ctx.restore();
}

function drawImpactParticles(ctx, effect) {
  if (!effect || effect.progress <= 0 || effect.progress >= 1) return;
  const palette = EFFECT_PALETTES[effect.element] || EFFECT_PALETTES.Neutral;
  const target = effect.targetSide === 'player' ? PLAYER_ANCHOR : ENEMY_ANCHOR;
  const originX = target.cx;
  const originY = target.footY - Math.round(target.box * 0.42);
  const p = effect.progress;
  const ease = 1 - (1 - p) * (1 - p);
  const count = 14;

  ctx.save();
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + (effect.seed || 0);
    const radius = (8 + (i % 3) * 14) * ease + (effect.element === 'Gale' ? 14 * ease : 0);
    const px = Math.round(originX + Math.cos(angle) * radius * (effect.element === 'Gale' ? 1.45 : 1));
    const py = Math.round(
      originY
      + Math.sin(angle) * radius * 0.85
      + (effect.element === 'Water' ? p * p * 18 : 0)
      - (effect.element === 'Fire' || effect.element === 'Glow' ? p * 20 : 0)
    );
    const size = Math.max(2, Math.round((1 - p * 0.55) * (i % 2 === 0 ? 7 : 5)));
    ctx.globalAlpha = Math.max(0, 1 - p * p);
    ctx.fillStyle = palette[i % palette.length];
    if (effect.element === 'Leaf') {
      ctx.fillRect(px, py, size + 2, Math.max(2, size - 2));
    } else if (effect.element === 'Gale') {
      ctx.fillRect(px - 4, py, size + 8, 2);
    } else {
      ctx.fillRect(px - Math.floor(size / 2), py - Math.floor(size / 2), size, size);
    }
  }
  // Core impact flash burst (pure fillRect cross, zero getImageData)
  if (p < 0.45) {
    const flash = (0.45 - p) / 0.45;
    ctx.globalAlpha = flash * 0.85;
    ctx.fillStyle = palette[2];
    const r = Math.round(18 * flash + 4);
    ctx.fillRect(originX - r, originY - 3, r * 2, 6);
    ctx.fillRect(originX - 3, originY - r, 6, r * 2);
  }
  ctx.restore();
}

/**
 * Render one complete 480×270 frame of the PokéRogue-style battle stage.
 */
export function renderBattleStageFrame(ctx, {
  biome = 'grove',
  playerUnit = null,
  enemyUnit = null,
  timeSec = 0,
  reduced = false,
  anim = null
} = {}) {
  ctx.imageSmoothingEnabled = false;
  drawBackdrop(ctx, biome, timeSec, reduced);

  const introSlide = anim?.introSlide ?? 0; // 1 -> 0
  const enemySlideX = Math.round(-210 * introSlide);
  const playerSlideX = Math.round(210 * introSlide);

  // Platforms slide in slightly with units during intro
  drawPlatform(ctx, ENEMY_ANCHOR.cx + enemySlideX, ENEMY_ANCHOR.footY, 64, 15, biome);
  drawPlatform(ctx, PLAYER_ANCHOR.cx + playerSlideX, PLAYER_ANCHOR.footY, 82, 19, biome);

  const enemyState = anim?.enemy || {};
  const playerState = anim?.player || {};

  // Draw enemy first (back-to-front painter's order), then player
  drawBattleSprite(ctx, enemyUnit, 'enemy', {
    slideX: enemySlideX + (enemyState.offsetX || 0),
    lungeX: enemyState.lungeX || 0,
    lungeY: enemyState.lungeY || 0,
    shakeX: enemyState.shakeX || 0,
    faintY: enemyState.faintY || 0,
    faintState: enemyState.faintState || (enemyUnit?.fainted ? 'fainted' : 'alive'),
    shadowScale: enemyState.shadowScale ?? 1,
    scaleX: enemyState.scaleX ?? 1,
    scaleY: enemyState.scaleY ?? 1,
    alpha: enemyState.alpha ?? (enemyUnit?.fainted ? 0 : 1),
    hidden: !!enemyState.hidden,
    timeSec,
    reduced
  });

  drawBattleSprite(ctx, playerUnit, 'player', {
    slideX: playerSlideX + (playerState.offsetX || 0),
    lungeX: playerState.lungeX || 0,
    lungeY: playerState.lungeY || 0,
    shakeX: playerState.shakeX || 0,
    faintY: playerState.faintY || 0,
    faintState: playerState.faintState || (playerUnit?.fainted ? 'fainted' : 'alive'),
    shadowScale: playerState.shadowScale ?? 1,
    scaleX: playerState.scaleX ?? 1,
    scaleY: playerState.scaleY ?? 1,
    alpha: playerState.alpha ?? (playerUnit?.fainted ? 0 : 1),
    hidden: !!playerState.hidden,
    timeSec,
    reduced
  });

  if (anim?.effect) {
    drawImpactParticles(ctx, anim.effect);
  }
  if (anim?.fx) {
    drawBattleFx(ctx, anim.fx);
  }
  if (anim?.fadeAlpha > 0) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, anim.fadeAlpha));
    ctx.fillStyle = '#0d1018';
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);
    ctx.restore();
  }
}
