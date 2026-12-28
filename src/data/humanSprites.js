import manifest from './lpcManifest.json' with { type: 'json' };
import { ACCENTS, EYES, HAIR_COLORS, PANTS, SKIN, appearance } from './wardrobe.js';

export const LPC_MANIFEST = manifest;
export const CELL = manifest.cell; // 64
export const LPC_COLS = manifest.cols; // 9 (col 0 = idle, cols 1-8 = walk)
export const LPC_ROWS = manifest.rows; // 4 (up=0, left=1, down=2, right=3)
export const LPC_DIRS = manifest.dirs; // { up: 0, left: 1, down: 2, right: 3 }
export const NPC_DIRECTIONS = ['down', 'up', 'left', 'right'];
export const HUMAN_SHEET = './sprites/lpc/body/boy/peach.png';

export const NPC_FILES = {
  professor: './sprites/lpc/npc/tansy_coat.png',
  master: './sprites/lpc/npc/master_gi.png',
  captain: './sprites/lpc/npc/captain_coat.png'
};

// Tie-break ordering when two LPC layers share the exact same zPos
// (e.g., hair z=120 renders underneath hat/bandana z=120).
const KIND_ORDER = {
  bg: 0,
  body: 10,
  shoes: 15,
  legs: 20,
  under: 30,
  top: 40,
  sash: 50,
  cape: 60,
  back: 70,
  head: 80,
  eyes: 85,
  eyewear: 90,
  hair: 100,
  hat: 110
};

function safePick(dict, key, fallback) {
  if (!dict) return undefined;
  if (key && Object.hasOwn(dict, key)) return dict[key];
  if (fallback && Object.hasOwn(dict, fallback)) return dict[fallback];
  const first = Object.keys(dict)[0];
  return first ? dict[first] : undefined;
}

export function lpcRow(dir) {
  return Object.hasOwn(LPC_DIRS, dir) ? LPC_DIRS[dir] : LPC_DIRS.down;
}

export function lpcCol(step = 0) {
  const n = Math.floor(Number(step) || 0);
  if (n <= 0) return 0;
  return 1 + ((n - 1) % (LPC_COLS - 1));
}

/**
 * Resolve and zPos-sort every active LPC layer sheet path for a human character.
 * Handles Trainer, Rival (archetype), unified NPCs, and legacy v1/v9 saves safely.
 * Returns [{ path, zPos, kind }] sorted in exact draw order.
 */
export function resolveLpcLayers(rawLook, role) {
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
    if (path) layers.push({ path, zPos, kind, _order: KIND_ORDER[kind] ?? 50 });
  };

  // Body & Head & Eyes
  const bodyEntry = safePick(manifest.body[gender], skinKey, 'peach');
  push(bodyEntry?.path, bodyEntry?.zPos ?? 10, 'body');

  const headEntry = safePick(manifest.head[gender], skinKey, 'peach');
  push(headEntry?.path, headEntry?.zPos ?? 100, 'head');

  const eyeEntry = safePick(manifest.eyes, eyeKey, 'hazel');
  push(eyeEntry?.path, eyeEntry?.zPos ?? 101, 'eyes');

  // Hair (may include bg + fg layers such as ponytail)
  const hairStyleDict = safePick(manifest.hair[gender], look.hairStyle);
  const hairParts = safePick(hairStyleDict, hairKey, 'chestnut') || [];
  for (const part of hairParts) {
    push(part.path, part.zPos, part.zPos < 10 ? 'bg' : 'hair');
  }

  // Outfit (Trainer uniform or Rival archetype)
  const outfitId = isRival ? role : (look.equipped?.outfit || 'jacket');
  const outfit = safePick(manifest.outfits[gender], outfitId, 'jacket');
  let wearsCape = false;
  if (outfit) {
    // Legs
    if (outfit.legsStatic) {
      push(outfit.legsStatic, 20, 'legs');
    } else {
      const legPool = manifest.pants[gender]?.[outfit.legs || 'long'] || manifest.pants[gender]?.long;
      push(safePick(legPool, pantsKey, 'dusk'), 20, 'legs');
    }
    // Shoes
    const shoePath = safePick(manifest.shoes[gender], outfit.shoes || 'basic', 'basic');
    push(shoePath, outfit.shoesZ ?? 15, 'shoes');
    // Optional undershirt (e.g. collared jacket / tabard)
    if (outfit.baseUnder) push(outfit.baseUnder, 35, 'under');
    // Top
    if (outfit.topStatic) {
      push(outfit.topStatic, outfit.topZ ?? 60, 'top');
    } else if (outfit.top) {
      push(safePick(outfit.top, shirtKey, 'fern'), outfit.topZ ?? 35, 'top');
    }
    // Optional sash (Dojo Gi / Dojo Monk)
    if (outfit.sash) {
      push(safePick(outfit.sash, accentKey, 'fern'), outfit.sashZ ?? 65, 'sash');
    }
    if (outfit.cape) wearsCape = true;
  }

  // Trainer gear (hat, eyewear, back)
  if (!isRival) {
    const eq = look.equipped || {};
    if (eq.back === 'cape') wearsCape = true;
    if (wearsCape) {
      const c = manifest.back.cape;
      push(safePick(c.bg, accentKey, 'fern'), c.bgZ ?? 5, 'bg');
      push(safePick(c.fg, accentKey, 'fern'), c.fgZ ?? 85, 'cape');
    }
    if (eq.back && eq.back !== 'none' && eq.back !== 'cape') {
      const b = manifest.back[eq.back];
      if (b) {
        if (b.colors) push(safePick(b.colors, accentKey, 'fern'), b.zPos, 'back');
        else if (b[gender]) {
          const entry = b[gender];
          push(typeof entry === 'string' ? entry : safePick(entry, accentKey, 'fern'), b.zPos, 'back');
        }
      }
    }
    if (eq.eyewear && eq.eyewear !== 'none') {
      const e = manifest.eyewear[eq.eyewear];
      if (e?.path) push(e.path, e.zPos, 'eyewear');
    }
    if (eq.hat && eq.hat !== 'none') {
      const h = manifest.hat[eq.hat];
      if (h) {
        if (h.colors) push(safePick(h.colors, accentKey, 'fern'), h.zPos, 'hat');
        else if (h.bg && h.fg) {
          push(safePick(h.bg, accentKey, 'fern'), h.bgZ ?? 8, 'bg');
          push(safePick(h.fg, accentKey, 'fern'), h.fgZ ?? 130, 'hat');
        } else if (h[gender]) {
          push(h[gender], h.zPos, 'hat');
        } else if (h.path) {
          push(h.path, h.zPos, 'hat');
        }
      }
    }
  } else if (wearsCape) {
    const c = manifest.back.cape;
    push(safePick(c.bg, accentKey, 'fern'), c.bgZ ?? 5, 'bg');
    push(safePick(c.fg, accentKey, 'fern'), c.fgZ ?? 85, 'cape');
  }

  return layers.sort((a, b) => a.zPos - b.zPos || a._order - b._order);
}
