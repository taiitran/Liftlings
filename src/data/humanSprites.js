import manifest from './manaSeedManifest.json' with { type: 'json' };
import { ACCENTS, EYES, GEAR, HAIR_COLORS, PANTS, SKIN, appearance } from './wardrobe.js';

export const MANA_SEED_MANIFEST = manifest;
export const CELL = manifest.cell; // 36
export const MANA_SEED_COLS = manifest.cols; // 7 (col 0 = stand, cols 1-6 = walk)
export const MANA_SEED_ROWS = manifest.rows; // 4 (down=0, up=1, right=2, left=3)
export const MANA_SEED_DIRS = manifest.dirs; // { down: 0, up: 1, right: 2, left: 3 }
export const FEET_ANCHOR = manifest.feetAnchor; // { x: 18, y: 34 }
export const NPC_DIRECTIONS = ['down', 'up', 'right', 'left'];
export const HUMAN_SHEET = './sprites/mana-seed/body/peach.png';

export const NPC_FILES = {
  professor: './sprites/mana-seed/npc/tansy_coat.png',
  master: './sprites/mana-seed/npc/master_gi.png',
  captain: './sprites/mana-seed/npc/captain_coat.png'
};

// Tie-break ordering when two layers share the same zPos
const KIND_ORDER = {
  aura: 2,
  bg: 5,
  body: 10,
  eyes: 15,
  legs: 18,
  shoes: 19,
  top: 20,
  extra: 22,
  sash: 24,
  charm: 26,
  back: 30,
  cape: 31,
  scarf: 32,
  hair: 40,
  hairTie: 42,
  beard: 43,
  eyewear: 45,
  hat: 50
};

function safePick(dict, key, fallback) {
  if (!dict) return undefined;
  if (key && Object.hasOwn(dict, key)) return dict[key];
  if (fallback && Object.hasOwn(dict, fallback)) return dict[fallback];
  const first = Object.keys(dict)[0];
  return first ? dict[first] : undefined;
}

export function manaSeedRow(dir) {
  return Object.hasOwn(MANA_SEED_DIRS, dir) ? MANA_SEED_DIRS[dir] : MANA_SEED_DIRS.down;
}

export function manaSeedCol(step = 0) {
  const n = Math.floor(Number(step) || 0);
  if (n <= 0) return 0;
  return 1 + ((n - 1) % (MANA_SEED_COLS - 1));
}

/**
 * Resolve and zPos-sort every active Mana Seed layer strip path for a human character.
 * Handles Trainer, Rival (archetype), unified NPCs, and legacy v1/v9 saves safely.
 * Returns [{ path, zPos, kind }] sorted in exact draw order.
 */
export function resolveManaSeedLayers(rawLook, role) {
  if (role && Object.hasOwn(manifest.npc, role)) {
    return manifest.npc[role].map((layer, index) => ({
      path: layer.path,
      zPos: layer.zPos,
      kind: layer.kind || 'npc',
      _order: index
    })).sort((a, b) => a.zPos - b.zPos || a._order - b._order);
  }

  const isRival = role && ['sprinter', 'lifter', 'monk'].includes(role);
  const look = appearance(rawLook, isRival ? { archetype: role } : undefined);
  const gender = look.gender === 'girl' ? 'girl' : 'boy';
  const skinKey = Object.hasOwn(SKIN, look.skinTone) ? look.skinTone : 'peach';
  const eyeKey = Object.hasOwn(EYES, look.eyeColor) ? look.eyeColor : 'hazel';
  const hairKey = Object.hasOwn(HAIR_COLORS, look.hairColor) ? look.hairColor : 'chestnut';
  const shirtKey = Object.hasOwn(ACCENTS, look.shirtColor) ? look.shirtColor : 'fern';
  const pantsKey = Object.hasOwn(PANTS, look.pantsColor) ? look.pantsColor : 'dusk';
  const accentKey = Object.hasOwn(ACCENTS, look.accentColor) ? look.accentColor : 'fern';

  const layers = [];
  const push = (path, zPos, kind) => {
    if (path) layers.push({ path, zPos, kind, _order: KIND_ORDER[kind] ?? 30 });
  };

  // Base Body & Eye Irises
  const bodyEntry = safePick(manifest.body, skinKey, 'peach');
  push(bodyEntry?.path, bodyEntry?.zPos ?? 10, 'body');

  const eyeEntry = safePick(manifest.eyes, eyeKey, 'hazel');
  push(eyeEntry?.path, eyeEntry?.zPos ?? 15, 'eyes');

  // Outfit: dedicated Rival styles (image_c38e35.jpg) vs Trainer outfits
  if (isRival && manifest.rival && Object.hasOwn(manifest.rival, role)) {
    const r = manifest.rival[role];
    push(safePick(r.bottom, pantsKey, 'dusk'), 18, 'legs');
    const shoePath = typeof r.shoes === 'string' ? r.shoes : safePick(r.shoes, accentKey, 'fern');
    if (shoePath) push(shoePath, 19, 'shoes');
    push(safePick(r.top, shirtKey, 'fern'), 20, 'top');
    if (r.extra) push(r.extra, 22, 'extra');
    if (r.acc) push(safePick(r.acc, accentKey, 'fern'), 24, 'sash');
    if (r.hat) push(safePick(r.hat, accentKey, 'fern'), 48, 'hat');
  } else {
    const outfitId = look.equipped?.outfit || 'jacket';
    const gear = GEAR[outfitId];
    const outfit = safePick(manifest.outfits, gear?.sprite || outfitId, 'jacket');
    const outfitColor = gear?.color || shirtKey;
    if (outfit) {
      push(safePick(outfit.bottom, pantsKey, 'dusk'), outfit.bottomZ ?? 18, 'legs');
      if (outfit.shoes) push(outfit.shoes, outfit.shoesZ ?? 19, 'shoes');
      push(safePick(outfit.top, outfitColor, 'fern'), outfit.topZ ?? 20, 'top');
      if (outfit.extra) push(outfit.extra, outfit.extraZ ?? 22, 'extra');
      if (outfit.sash) push(safePick(outfit.sash, gear?.color || accentKey, 'fern'), outfit.sashZ ?? 24, 'sash');
    }
  }

  // Hair (may include bg layer + fg crown) + optional Acc. Color hair tie (topknot, pony, bun)
  const hairStyleDict = safePick(manifest.hair[gender], look.hairStyle);
  const hairParts = safePick(hairStyleDict, hairKey, 'chestnut') || [];
  for (const part of hairParts) {
    push(part.path, part.zPos, part.zPos < 10 ? 'bg' : 'hair');
  }
  const tiePath = safePick(manifest.hairTie?.[look.hairStyle], accentKey, 'fern');
  if (tiePath) push(tiePath, 42, 'hairTie');

  // Trainer gear (Hat, Face eyewear ABOVE bangs at z=45, Back accessory)
  if (!isRival) {
    const eq = look.equipped || {};
    if (eq.back && eq.back !== 'none') {
      const gear = GEAR[eq.back];
      const sprite = gear?.sprite || eq.back;
      const color = gear?.color || accentKey;
      const b = manifest.back[sprite];
      if (b) {
        if (b.bg && b.fg) {
          push(safePick(b.bg, color, 'fern'), b.bgZ ?? 5, 'bg');
          push(safePick(b.fg, color, 'fern'), b.fgZ ?? 30, sprite === 'cape' ? 'cape' : 'back');
        } else if (b.colors) {
          const kind = sprite === 'aura' ? 'aura' : sprite === 'scarf' ? 'scarf' : sprite === 'charm' ? 'charm' : 'back';
          push(safePick(b.colors, color, 'fern'), b.zPos ?? 30, kind);
        }
      }
    }
    if (eq.eyewear && eq.eyewear !== 'none') {
      const e = manifest.eyewear[eq.eyewear];
      if (e?.path) push(e.path, e.zPos ?? 45, 'eyewear');
    }
    if (eq.hat && eq.hat !== 'none') {
      const gear = GEAR[eq.hat];
      const h = manifest.hat[gear?.sprite || eq.hat];
      if (h?.colors) {
        push(safePick(h.colors, gear?.color || accentKey, 'fern'), h.zPos ?? 50, 'hat');
      } else if (h?.path) {
        push(h.path, h.zPos ?? 50, 'hat');
      }
    }
  }

  return layers.sort((a, b) => a.zPos - b.zPos || a._order - b._order);
}
