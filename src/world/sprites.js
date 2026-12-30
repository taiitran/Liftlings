import { paintDoll, paintPartner } from './doll.js';
import { computeMotionTransform, drawLiftling, getLiftlingImage } from './partnerArt.js';
import { CHARACTERS, LANDMARKS, SHEETS, trainerSprite } from '../data/sprites.js';
import { MAP_COLS, MAP_PALETTES, TILE_SIZE as S } from './maps.js';

const images = new Map();

export function spriteImage(src) {
  if (!images.has(src)) {
    const img = new Image();
    img.src = src;
    images.set(src, img);
  }
  return images.get(src);
}

export function buffer(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  return ctx;
}

// Keep the cache scoped to the map lifetime, including its region and active party.
export function createAtlas(limit = 512) {
  const cache = new Map();
  return (key, width, height, paint) => {
    if (!cache.has(key)) {
      const ctx = buffer(width, height);
      const result = paint(ctx);
      if (result === false) return null;
      if (cache.size >= limit) cache.delete(cache.keys().next().value);
      cache.set(key, ctx.canvas);
    }
    return cache.get(key);
  };
}

export function shadow(ctx, x, y, width, height) {
  ctx.fillStyle = '#18264445';
  ctx.beginPath();
  ctx.ellipse(Math.round(x), Math.round(y), width / 2, height / 2, 0, 0, 2 * Math.PI);
  ctx.fill();
}

export function characterFor(role, style, accent, archetype) {
  if (role === 'trainer') return trainerSprite(style, accent);
  if (role === 'coach') return trainerSprite('band', 'ember');
  if (role === 'rival') return CHARACTERS[archetype] || CHARACTERS.sprinter;
  if (role === 'professor') return CHARACTERS.professor;
  if (role === 'captain') return CHARACTERS.captain;
  return CHARACTERS.master;
}

export function dressed(actor, look) {
  return look && look !== 'none' ? { ...actor, look, cacheId: actor.id + JSON.stringify(look) } : actor;
}

export function actorFrame(atlas, actor, dir, step = 0) {
  const cell = actor.facing[dir] || actor.facing.down;
  const id = actor.cacheId || actor.id;
  const isHuman = actor.row != null;
  const key = 'human:' + id + ':' + dir + ':' + step;
  if (isHuman) return atlas(key, cell.size, cell.size, ctx => paintDoll(ctx, actor, dir, step));

  // Swappable Liftling manifest sprites (pure ctx.drawImage(), zero getImageData()).
  if (actor.artSource && !actor.overworld) {
    const img = getLiftlingImage(cell.src);
    if (!img || !img.complete || !img.naturalWidth) return null;
    return atlas('liftling:' + id + ':' + dir + ':' + step, cell.size, cell.size, ctx => {
      const ok = drawLiftling(ctx, actor.id, {
        x: 0,
        y: 0,
        size: cell.size,
        dir,
        accessory: actor.look || 'none',
        motion: step > 0,
        moving: step > 0,
        timeSec: step * 0.2
      });
      return ok ? undefined : false;
    });
  }

  const img = spriteImage(cell.src);
  if (!img.complete || !img.naturalWidth) return null;
  let { size, x, y, flip } = cell;
  let source = img;
  if (actor.look) {
    const face = flip ? 'left' : dir;
    source = atlas('layers:' + id + face, size, size, ctx => {
      ctx.drawImage(img, x, y, size, size, 0, 0, size, size);
      paintPartner(ctx, actor.id, actor.look, face);
    });
    if (!step && !flip) return source;
    x = y = 0;
  }
  return atlas('actor:' + id + dir + step, size, size, ctx => {
    if (flip) {
      ctx.translate(size, 0);
      ctx.scale(-1, 1);
    }
    if (!step) {
      ctx.drawImage(source, x, y, size, size, 0, 0, size, size);
      return;
    }
    // Alternate the planted foot and the raised foot under a two-pixel body lift.
    const hips = Math.round(size * .83);
    const half = size / 2;
    const stride = dir === 'left' || dir === 'right' ? 2 : 0;
    ctx.drawImage(source, x, y, size, hips, 0, -2, size, hips);
    for (let side = 0; side < 2; side++) {
      const lift = side === step - 1;
      const foot = side * half;
      ctx.drawImage(source, x + foot, y + hips, half, size - hips,
        foot + (lift ? -stride : stride), hips - 2, half, size - hips + (lift ? -2 : 2));
    }
  });
}

export function drawActor(ctx, atlas, actor, wx, wy, dir, frame, bob = 0, anim = null) {
  const partner = actor.row == null;
  if (partner && actor.artSource && !actor.overworld) {
    // Normalize placeholder full-body partner size to ~0.75-0.85x Mana Seed Trainer height.
    const size = 46;
    const x = Math.round(wx) + S / 2;
    const base = Math.max(size, Math.round(wy) + S - 2);
    const timeSec = anim?.timeSec ?? 0;
    const moving = anim?.moving ?? frame > 0;
    const reduced = anim?.reduced ?? false;
    const hopOffset = anim?.hopOffset ?? 0;
    const xf = computeMotionTransform(actor.motionProfile, timeSec, { moving, reduced });
    shadow(ctx, x, base - 2, Math.round(32 * xf.shadowScale), Math.round(9 * Math.max(0.7, xf.shadowScale)));
    const ok = drawLiftling(ctx, actor.id, {
      x: x - size / 2,
      y: base - size + hopOffset + (reduced ? 0 : bob * 0.35),
      size,
      dir,
      accessory: actor.look || 'none',
      motion: true,
      moving,
      timeSec,
      reduced,
      particles: !moving && !!anim?.particles
    });
    if (ok) return;
  }
  const image = actorFrame(atlas, actor, dir, frame);
  if (!image) return;
  const size = partner ? 48 : 64;
  const x = Math.round(wx) + S / 2, base = Math.max(size, Math.round(wy) + S - 3);
  shadow(ctx, x, base - 3, partner ? 38 : 30, 10);
  // Mana Seed stand feet sit at y=34 in the 36px cell; nudge down 3px onto the ground shadow.
  const footOffset = partner ? 0 : 3;
  ctx.drawImage(image, x - size / 2, base - size + footOffset + bob, size, size);
}

const propSizes = {
  hall: [184, 140], dojo: [184, 140], 'plaza-gate': [94, 64], boat: [87, 72],
  board: [62, 59], table: [64, 58], trophy: [52, 56], campfire: [44, 45],
  fountain: [100, 83], lantern: [32, 40], 'decor-cozy-tent': [75, 64],
  'decor-clover-bench': [60, 52], 'decor-dumbbell-rack': [56, 46],
  'decor-starlit-banner': [54, 60], 'raid-shrine': [98, 92], 'guild-board': [60, 58]
};
const propAliases = {
  'decor-lantern-post': 'lantern'
};

const terrainVariants = ['tree', 'pine', 'shrub'];
const shrineVariants = ['Leaf', 'Fire', 'Water', 'Stone', 'Gale', 'Glow'];

export function landmarkFrame(atlas, type, pal, phase = 0) {
  const key = propAliases[type] || type;
  const cell = LANDMARKS[key];
  if (!cell) return null;
  const treeIndex = terrainVariants.indexOf(key);
  const isShrine = key === 'raid-shrine';
  const variant = treeIndex >= 0 || isShrine;
  const row = isShrine ? Object.keys(MAP_PALETTES).length : Object.values(MAP_PALETTES).indexOf(pal);
  const col = isShrine ? shrineVariants.indexOf(phase) : treeIndex;
  const img = spriteImage(variant ? SHEETS.landmarkVariants : SHEETS.landmarks);
  if (!img.complete || !img.naturalWidth) return null;
  const { size, x, y } = cell;
  return atlas('prop:' + key + ':' + (variant ? row + ':' + col : phase), size, size, ctx => {
    if (key === 'campfire') {
      const lift = [0, 7, 3, 10][phase];
      ctx.drawImage(img, x, y, size, 80, 0, 10 - lift, size, 70 + lift);
      ctx.drawImage(img, x, y + 80, size, 48, 0, 80, size, 48);
    } else {
      const sx = variant ? Math.max(0, isShrine && col < 0 ? 2 : col) * size : x;
      const sy = variant ? Math.max(0, row) * size : y;
      ctx.drawImage(img, sx, sy, size, size, 0, 0, size, size);
    }
  });
}

function propPlacement(prop) {
  const { type } = prop;
  const x = prop.door ? (prop.door.x + .5) * S : prop.x * S + (prop.w || 1) * S / 2;
  const base = (prop.y + (prop.h || 1)) * S - 3;
  const [w, h] = prop.artSize || propSizes[propAliases[type] || type] || [52, 48];
  return { x, base, w, h };
}

export function drawProp(ctx, atlas, prop, pal, tick, clearedCount) {
  const { type } = prop;
  const { x, base, w, h } = propPlacement(prop);
  const phase = Math.floor(tick / 8) % 4;
  const top = Math.max(0, base - h) + (type === 'boat' ? Math.floor(phase / 2) * 2 : 0);
  if (type !== 'decor-stepping-stones') shadow(ctx, x, base - 3, w * .92, 14);
  if (type === 'campfire') {
    ctx.fillStyle = '#ffd45d48';
    ctx.beginPath();
    ctx.arc(x, base - 14, 28 + phase * 2, 0, 2 * Math.PI);
    ctx.fill();
    ctx.fillStyle = '#ffe583';
    ctx.fillRect(x - 6 + phase * 3, top - phase * 4, 3, 4);
  }
  const variant = type === 'campfire' ? phase : type === 'raid-shrine' ? prop.titanType : 0;
  const img = landmarkFrame(atlas, type, pal, variant);
  if (img) ctx.drawImage(img, Math.round(x - w / 2), top, w, h);
  if (type === 'trophy' && clearedCount) {
    ctx.fillStyle = '#fff7c2';
    ctx.fillRect(x - 15, top + 5, 11, 3);
    ctx.fillRect(x - 11, top + 1, 3, 11);
  }
}

export function drawPlaque(ctx, x, bottom, label, active, mapWidth) {
  ctx.save();
  ctx.font = '10px bit, monospace';
  const w = Math.ceil(ctx.measureText(label).width) + 12;
  const left = Math.min(mapWidth - w - 2, Math.max(2, Math.round(x - w / 2)));
  const y = Math.max(2, Math.round(bottom - 17));
  ctx.fillStyle = '#27232c';
  ctx.fillRect(left + 2, y, w - 4, 17);
  ctx.fillRect(left, y + 2, w, 13);
  ctx.fillStyle = active ? '#bd8b53' : '#63504b';
  ctx.fillRect(left + 2, y + 2, w - 4, 13);
  ctx.fillStyle = '#332d34';
  ctx.fillRect(left + 3, y + 4, w - 6, 10);
  ctx.fillStyle = active ? '#fff2ba' : '#eee0c8';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillText(label, left + Math.floor(w / 2), y + 9);
  ctx.restore();
}

export function drawPortalPlaque(ctx, prop, portal, active, mapWidth) {
  const { x, base, h } = propPlacement(prop);
  drawPlaque(ctx, x, base - h - 5, portal.label, active, mapWidth);
}

export function drawFloatingTag(ctx, wx, wy, label, active = false) {
  ctx.save();
  ctx.font = '20px bit, monospace';
  const text = String(label).slice(0, 20);
  const w = Math.ceil(ctx.measureText(text).width) + 20;
  const x = Math.min(MAP_COLS * S - w - 3, Math.max(3, Math.round(wx + S / 2 - w / 2)));
  const y = Math.max(3, Math.round(wy - 48));
  ctx.fillStyle = '#222437';
  ctx.fillRect(x, y, w, 30);
  ctx.fillStyle = active ? '#ffdc69' : '#fffae7';
  ctx.fillRect(x + 3, y + 3, w - 6, 23);
  ctx.fillStyle = '#21213a';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillText(text, x + w / 2, y + 15);
  ctx.restore();
}

export function drawEmoteBubble(ctx, wx, wy, emoteId) {
  if (['heart', 'sparkle', 'sweat', 'alert', 'note'].includes(emoteId)) {
    const x = Math.round(wx + S / 2), y = Math.max(2, Math.round(wy - 48));
    ctx.fillStyle = '#362238';
    ctx.fillRect(x - 18, y, 36, 29);
    ctx.fillRect(x - 4, y + 29, 8, 5);
    ctx.fillStyle = '#fffaeb';
    ctx.fillRect(x - 15, y + 3, 30, 23);
    if (emoteId === 'note') {
      ctx.fillStyle = '#2b7de0';
      ctx.fillRect(x - 4, y + 7, 11, 3);
      ctx.fillRect(x - 4, y + 7, 3, 12);
      ctx.fillRect(x + 4, y + 7, 3, 10);
      ctx.fillRect(x - 8, y + 17, 6, 5);
      ctx.fillRect(x + 1, y + 15, 6, 5);
      return;
    }
    if (emoteId === 'alert') {
      ctx.fillStyle = '#d53132';
      ctx.fillRect(x - 3, y + 6, 6, 10);
      ctx.fillRect(x - 3, y + 19, 6, 4);
      return;
    }
    if (emoteId === 'sparkle' || emoteId === 'sweat') {
      const sparkle = emoteId === 'sparkle';
      ctx.fillStyle = sparkle ? '#f2a423' : '#228acf';
      const rows = sparkle ? [1, 2, 3, 6, 10, 6, 3, 2, 1] : [1, 2, 3, 4, 5, 6, 6, 5, 3];
      rows.forEach((w, i) => ctx.fillRect(x - w, y + 6 + 2 * i, 2 * w, 2));
      ctx.fillStyle = sparkle ? '#fff694' : '#9fedff';
      ctx.fillRect(x - 3, y + 13, 3, 5);
      return;
    }
    ctx.fillStyle = '#ed3f61';
    ctx.fillRect(x - 9, y + 7, 7, 4);
    ctx.fillRect(x + 2, y + 7, 7, 4);
    for (let i = 0; i < 4; i++) ctx.fillRect(x - 11 + i * 3, y + 10 + i * 3, 22 - i * 6, 4);
    return;
  }
  const symbols = { wave: '👋', cheer: '🎉', flex: '💪', rest: '🍵' };
  drawFloatingTag(ctx, wx, wy, symbols[emoteId] || '✦', true);
}
