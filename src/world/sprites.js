import { T, TILE_SIZE } from './maps.js';
import { getLiftlingSpriteImage } from './wildSprites.js';

const petImageCache = new Map();

export function getPetSpriteImage(petIdx, stage = 0) {
  if (petIdx == null || typeof Image === 'undefined') return null;
  const key = `${stage}${petIdx}`;
  if (petImageCache.has(key)) return petImageCache.get(key);
  const img = new Image();
  img.src = `./${key}.png`;
  petImageCache.set(key, img);
  return img;
}

function px(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

export function drawTile(ctx, tileId, gx, gy, pal, tick = 0, reduced = false) {
  const x = gx * TILE_SIZE;
  const y = gy * TILE_SIZE;
  const alt = (gx + gy) % 2 === 0;

  // Base ground
  px(ctx, x, y, 16, 16, alt ? pal.grass : pal.grassAlt);

  switch (tileId) {
    case T.GRASS: {
      if ((gx * 7 + gy * 13) % 5 === 0) {
        px(ctx, x + 3, y + 5, 1, 2, pal.grassHighlight);
        px(ctx, x + 4, y + 6, 1, 1, pal.grassHighlight);
      }
      if ((gx * 3 + gy * 11) % 7 === 0) {
        px(ctx, x + 11, y + 10, 1, 2, pal.grassHighlight);
        px(ctx, x + 12, y + 11, 1, 1, pal.grassHighlight);
      }
      break;
    }
    case T.FLOWER: {
      const fx = x + ((gx * 5) % 6) + 3;
      const fy = y + ((gy * 7) % 6) + 4;
      const c = (gx + gy) % 2 === 0 ? pal.flowerA : pal.flowerB;
      px(ctx, fx, fy, 2, 2, c);
      px(ctx, fx + 1, fy - 1, 1, 1, c);
      px(ctx, fx + 5, fy + 3, 2, 2, (gx % 2 === 0) ? pal.flowerB : pal.flowerA);
      px(ctx, fx + 1, fy + 2, 1, 2, pal.treeLight);
      break;
    }
    case T.PATH: {
      px(ctx, x, y, 16, 16, pal.path);
      px(ctx, x, y, 16, 1, pal.pathEdge);
      px(ctx, x, y + 15, 16, 1, pal.pathEdge);
      if ((gx + gy) % 2 === 0) {
        px(ctx, x + 3, y + 4, 2, 1, pal.pathEdge);
        px(ctx, x + 11, y + 11, 2, 1, pal.pathEdge);
      } else {
        px(ctx, x + 7, y + 8, 2, 1, '#fff3cf');
      }
      break;
    }
    case T.SAND: {
      px(ctx, x, y, 16, 16, pal.sand);
      px(ctx, x + 2, y + 4, 2, 1, pal.pathEdge);
      px(ctx, x + 10, y + 10, 3, 1, pal.pathEdge);
      px(ctx, x, y + 15, 16, 1, '#c9b079');
      break;
    }
    case T.STONE: {
      px(ctx, x, y, 16, 16, pal.stone);
      px(ctx, x, y, 16, 1, '#e1e6e8');
      px(ctx, x, y + 15, 16, 1, pal.stoneDark);
      px(ctx, x + 8, y, 1, 8, pal.stoneDark);
      px(ctx, x, y + 8, 16, 1, pal.stoneDark);
      px(ctx, x + 3, y + 8, 1, 8, pal.stoneDark);
      px(ctx, x + 13, y + 8, 1, 8, pal.stoneDark);
      break;
    }
    case T.WATER: {
      px(ctx, x, y, 16, 16, pal.water);
      const shift = reduced ? 0 : Math.floor((tick / 28) + gx + gy) % 4;
      px(ctx, x + 2 + shift, y + 4, 5, 1, pal.waterLight);
      px(ctx, x + 9 - shift, y + 11, 4, 1, pal.waterLight);
      px(ctx, x, y + 15, 16, 1, pal.waterDeep);
      break;
    }
    case T.PIER: {
      px(ctx, x, y, 16, 16, pal.pier);
      for (let py = 0; py < 16; py += 4) {
        px(ctx, x, y + py + 3, 16, 1, pal.pierDark);
      }
      px(ctx, x, y, 1, 16, pal.pierDark);
      px(ctx, x + 15, y, 1, 16, pal.pierDark);
      px(ctx, x + 2, y + 1, 1, 1, '#d1a478');
      px(ctx, x + 13, y + 9, 1, 1, '#d1a478');
      break;
    }
    case T.TREE: {
      // Shadow
      px(ctx, x + 2, y + 13, 12, 3, 'rgba(18,32,26,0.28)');
      // Trunk
      px(ctx, x + 6, y + 10, 4, 5, pal.trunk);
      px(ctx, x + 7, y + 11, 1, 4, '#4e301c');
      // Canopy
      px(ctx, x + 2, y + 3, 12, 8, pal.treeDark);
      px(ctx, x + 3, y + 1, 10, 9, pal.treeLeaf);
      px(ctx, x + 1, y + 4, 14, 5, pal.treeLeaf);
      px(ctx, x + 4, y + 2, 4, 3, pal.treeLight);
      px(ctx, x + 9, y + 4, 3, 2, pal.treeLight);
      px(ctx, x + 3, y + 8, 10, 2, pal.treeDark);
      break;
    }
    case T.WALL: {
      // Drawn over by building props; fallback wall color
      px(ctx, x, y, 16, 16, pal.wallShadow);
      break;
    }
    default:
      break;
  }
}

export function drawBuilding(ctx, prop, pal, tick = 0, reduced = false) {
  const x = prop.x * TILE_SIZE;
  const y = prop.y * TILE_SIZE;
  const w = (prop.w || 4) * TILE_SIZE;
  const h = (prop.h || 2) * TILE_SIZE;
  const isDojo = prop.type === 'dojo';

  const rMain = isDojo ? pal.dojoRoof : pal.roof;
  const rLight = isDojo ? pal.dojoRoofLight : pal.roofLight;
  const rDark = isDojo ? pal.dojoRoofDark : pal.roofDark;

  // Ground shadow
  px(ctx, x - 1, y + h - 2, w + 2, 4, 'rgba(18,28,38,0.25)');

  // Walls
  px(ctx, x + 2, y + 12, w - 4, h - 12, pal.wall);
  px(ctx, x + 2, y + h - 3, w - 4, 3, pal.wallShadow);
  // Outline
  px(ctx, x + 1, y + 12, 1, h - 12, '#172738');
  px(ctx, x + w - 2, y + 12, 1, h - 12, '#172738');
  px(ctx, x + 1, y + h - 1, w - 2, 1, '#172738');

  // Roof
  px(ctx, x, y + 2, w, 12, rDark);
  px(ctx, x + 1, y + 1, w - 2, 10, rMain);
  px(ctx, x + 2, y, w - 4, 4, rLight);
  // Roof shingles
  for (let sx = 4; sx < w - 4; sx += 8) {
    px(ctx, x + sx, y + 7, 4, 2, rDark);
    px(ctx, x + sx + 2, y + 3, 4, 1, rLight);
  }
  // Roof outline
  px(ctx, x, y + 13, w, 1, '#172738');

  // Door
  const doorX = x + Math.floor(w / 2) - 5;
  px(ctx, doorX - 1, y + h - 12, 12, 12, '#172738');
  px(ctx, doorX, y + h - 11, 10, 11, isDojo ? '#2a3d4f' : '#734a2b');
  px(ctx, doorX + 1, y + h - 10, 3, 9, isDojo ? '#45617a' : '#96653d');
  px(ctx, doorX + 7, y + h - 6, 2, 2, '#ffd859');

  // Windows
  const glow = !reduced && (Math.floor(tick / 45) % 2 === 0) ? '#ffeaa0' : '#ffdb70';
  px(ctx, x + 6, y + 18, 9, 8, '#172738');
  px(ctx, x + 7, y + 19, 7, 6, glow);
  px(ctx, x + 10, y + 19, 1, 6, '#172738');

  px(ctx, x + w - 15, y + 18, 9, 8, '#172738');
  px(ctx, x + w - 14, y + 19, 7, 6, glow);
  px(ctx, x + w - 11, y + 19, 1, 6, '#172738');

  // Crest emblem on roof center
  const cx = x + Math.floor(w / 2);
  if (isDojo) {
    // Golden badge emblem
    px(ctx, cx - 5, y + 2, 10, 9, '#172738');
    px(ctx, cx - 4, y + 3, 8, 7, '#ffcf48');
    px(ctx, cx - 2, y + 5, 4, 3, '#fff6b8');
  } else {
    // Dumbbell crest for Training Hall
    px(ctx, cx - 6, y + 4, 12, 6, '#172738');
    px(ctx, cx - 5, y + 5, 3, 4, '#ffd244');
    px(ctx, cx + 2, y + 5, 3, 4, '#ffd244');
    px(ctx, cx - 2, y + 6, 4, 2, '#fff5a6');
  }
}

export function drawProp(ctx, prop, pal, tick = 0, reduced = false, clearedCount = 0) {
  if (prop.type === 'hall' || prop.type === 'dojo') {
    drawBuilding(ctx, prop, pal, tick, reduced);
    return;
  }
  const x = prop.x * TILE_SIZE;
  const y = prop.y * TILE_SIZE;

  switch (prop.type) {
    case 'board': {
      // Wooden signpost / Dojo Board
      px(ctx, x + 3, y + 13, 10, 2, 'rgba(0,0,0,0.22)');
      px(ctx, x + 3, y + 10, 2, 5, '#59371f');
      px(ctx, x + 11, y + 10, 2, 5, '#59371f');
      px(ctx, x + 1, y + 2, 14, 10, '#172738');
      px(ctx, x + 2, y + 3, 12, 8, '#a67449');
      px(ctx, x + 3, y + 4, 10, 6, '#fff5d6');
      px(ctx, x + 4, y + 5, 3, 2, '#d45a38');
      px(ctx, x + 8, y + 5, 4, 1, '#3b5875');
      px(ctx, x + 4, y + 8, 8, 1, '#3b5875');
      break;
    }
    case 'table': {
      // Meadow Match card table
      px(ctx, x + 1, y + 12, 14, 3, 'rgba(0,0,0,0.2)');
      px(ctx, x + 2, y + 9, 2, 5, '#59371f');
      px(ctx, x + 12, y + 9, 2, 5, '#59371f');
      px(ctx, x + 1, y + 4, 14, 7, '#172738');
      px(ctx, x + 2, y + 5, 12, 5, '#2f8a57');
      // Little cards on table
      px(ctx, x + 4, y + 6, 3, 3, '#fff9e4');
      px(ctx, x + 9, y + 6, 3, 3, '#ffcf48');
      px(ctx, x + 5, y + 7, 1, 1, '#e45b51');
      break;
    }
    case 'campfire': {
      const f = reduced ? 0 : Math.floor(tick / 10) % 3;
      px(ctx, x + 2, y + 9, 12, 5, 'rgba(0,0,0,0.24)');
      // Stones
      px(ctx, x + 3, y + 11, 2, 2, '#7d858c');
      px(ctx, x + 11, y + 11, 2, 2, '#7d858c');
      px(ctx, x + 6, y + 12, 4, 2, '#9aa3ab');
      // Logs
      px(ctx, x + 4, y + 10, 8, 2, '#59371f');
      // Flame
      px(ctx, x + 5, y + 5 + (f === 1 ? 1 : 0), 6, 6, '#e85b2c');
      px(ctx, x + 6, y + 4 + (f === 2 ? 1 : 0), 4, 6, '#ffa229');
      px(ctx, x + 7, y + 7, 2, 3, '#fff29c');
      break;
    }
    case 'lantern': {
      const glow = reduced ? '#ffe78f' : (Math.floor(tick / 20) % 2 === 0 ? '#fff3a8' : '#ffd15c');
      px(ctx, x + 7, y + 6, 2, 9, '#3e2c22');
      px(ctx, x + 5, y + 2, 6, 6, '#172738');
      px(ctx, x + 6, y + 3, 4, 4, glow);
      break;
    }
    case 'trophy': {
      px(ctx, x + 3, y + 13, 10, 2, 'rgba(0,0,0,0.22)');
      px(ctx, x + 5, y + 11, 6, 3, '#6e472b');
      px(ctx, x + 6, y + 9, 4, 2, '#4a311e');
      // Golden banner / cup
      px(ctx, x + 4, y + 2, 8, 7, '#172738');
      px(ctx, x + 5, y + 3, 6, 5, clearedCount > 0 ? '#ffcf48' : '#a8b5bf');
      px(ctx, x + 6, y + 4, 2, 2, clearedCount > 0 ? '#fff6bd' : '#d5dde3');
      break;
    }
    case 'wild-sign': {
      px(ctx, x + 4, y + 13, 8, 2, 'rgba(0,0,0,0.2)');
      px(ctx, x + 7, y + 9, 2, 6, '#5c3c24');
      px(ctx, x + 2, y + 2, 12, 8, '#172738');
      px(ctx, x + 3, y + 3, 10, 6, '#2f8a57');
      // Paw icon
      px(ctx, x + 6, y + 6, 4, 2, '#fff9e4');
      px(ctx, x + 5, y + 4, 1, 1, '#fff9e4');
      px(ctx, x + 7, y + 4, 2, 1, '#fff9e4');
      px(ctx, x + 10, y + 4, 1, 1, '#fff9e4');
      break;
    }
    case 'boat': {
      const bob = reduced ? 0 : (Math.floor(tick / 30) % 2 === 0 ? 0 : 1);
      px(ctx, x - 4, y + 5 + bob, 24, 9, '#172738');
      px(ctx, x - 3, y + 6 + bob, 22, 7, '#8f5b34');
      px(ctx, x - 2, y + 7 + bob, 20, 4, '#b87c4b');
      // Deck bench & sail post
      px(ctx, x + 1, y + 7 + bob, 14, 2, '#e6cc9c');
      px(ctx, x + 7, y - 4 + bob, 2, 11, '#4f321e');
      // Crisp cream sail
      px(ctx, x + 9, y - 4 + bob, 8, 7, '#172738');
      px(ctx, x + 9, y - 3 + bob, 7, 5, '#fff9e4');
      px(ctx, x + 11, y - 1 + bob, 3, 1, '#ffcf48');
      break;
    }
    case 'decor-lantern-post': {
      const glow = reduced ? '#ffe78f' : (Math.floor(tick / 18) % 2 === 0 ? '#fff5b0' : '#ffcf54');
      px(ctx, x + 7, y + 4, 2, 11, '#3e2c22');
      px(ctx, x + 5, y + 13, 6, 2, 'rgba(0,0,0,0.22)');
      px(ctx, x + 4, y + 0, 8, 6, '#172738');
      px(ctx, x + 5, y + 1, 6, 4, glow);
      px(ctx, x + 6, y + 1, 4, 1, '#fffdf0');
      break;
    }
    case 'decor-clover-bench': {
      px(ctx, x + 1, y + 12, 14, 2, 'rgba(0,0,0,0.2)');
      px(ctx, x + 2, y + 10, 2, 4, '#59371f');
      px(ctx, x + 12, y + 10, 2, 4, '#59371f');
      px(ctx, x + 1, y + 6, 14, 5, '#172738');
      px(ctx, x + 2, y + 7, 12, 3, '#b87c4b');
      px(ctx, x + 2, y + 5, 12, 2, '#966035');
      // Little clover cushion
      px(ctx, x + 4, y + 7, 3, 2, '#64c24a');
      px(ctx, x + 9, y + 7, 3, 2, '#64c24a');
      break;
    }
    case 'decor-stepping-stones': {
      px(ctx, x + 2, y + 3, 5, 4, '#9aa3ab');
      px(ctx, x + 3, y + 3, 3, 2, '#cbd4dc');
      px(ctx, x + 9, y + 5, 5, 4, '#9aa3ab');
      px(ctx, x + 10, y + 5, 3, 2, '#cbd4dc');
      px(ctx, x + 4, y + 10, 6, 4, '#8d969e');
      px(ctx, x + 5, y + 10, 4, 2, '#c5ced6');
      px(ctx, x + 2, y + 8, 2, 2, '#5cb54e');
      break;
    }
    case 'decor-dumbbell-rack': {
      px(ctx, x + 2, y + 12, 12, 2, 'rgba(0,0,0,0.22)');
      px(ctx, x + 2, y + 5, 2, 9, '#59371f');
      px(ctx, x + 12, y + 5, 2, 9, '#59371f');
      px(ctx, x + 3, y + 7, 10, 2, '#a67449');
      px(ctx, x + 3, y + 11, 10, 2, '#a67449');
      // Wooden dumbbells
      px(ctx, x + 4, y + 4, 2, 4, '#6e472b');
      px(ctx, x + 10, y + 4, 2, 4, '#6e472b');
      px(ctx, x + 6, y + 5, 4, 1, '#ffd244');
      px(ctx, x + 4, y + 9, 2, 3, '#6e472b');
      px(ctx, x + 10, y + 9, 2, 3, '#6e472b');
      px(ctx, x + 6, y + 10, 4, 1, '#ffd244');
      break;
    }
    case 'decor-starlit-banner': {
      const wave = reduced ? 0 : (Math.floor(tick / 20) % 2 === 0 ? 0 : 1);
      px(ctx, x + 7, y + 2, 2, 13, '#4a311e');
      px(ctx, x + 3, y + 1, 10, 7, '#172738');
      px(ctx, x + 4, y + 2, 8, 5, '#6c52bd');
      px(ctx, x + 7 + wave, y + 3, 2, 3, '#ffe885');
      px(ctx, x + 6 + wave, y + 4, 4, 1, '#ffe885');
      break;
    }
    case 'decor-cozy-tent': {
      px(ctx, x + 1, y + 12, 14, 3, 'rgba(0,0,0,0.22)');
      px(ctx, x + 2, y + 5, 12, 9, '#172738');
      px(ctx, x + 3, y + 6, 10, 7, '#fff2cc');
      px(ctx, x + 5, y + 3, 6, 4, '#e45b51');
      px(ctx, x + 7, y + 2, 2, 2, '#ffcf48');
      px(ctx, x + 6, y + 9, 4, 4, '#2a3d4f');
      px(ctx, x + 3, y + 6, 2, 7, '#e45b51');
      px(ctx, x + 11, y + 6, 2, 7, '#e45b51');
      break;
    }
    case 'plaza-gate': {
      // Wooden & golden arch leading between Grove Camp and Grove Plaza
      px(ctx, x + 0, y + 2, 3, 14, '#59371f');
      px(ctx, x + 13, y + 2, 3, 14, '#59371f');
      px(ctx, x - 1, y + 0, 18, 5, '#172738');
      px(ctx, x + 0, y + 1, 16, 3, '#c84b3e');
      px(ctx, x + 5, y + 1, 6, 3, '#ffcf48');
      break;
    }
    case 'fountain': {
      const ripple = reduced ? 0 : Math.floor(tick / 14) % 2;
      px(ctx, x + 1, y + 12, 30, 4, 'rgba(15,28,38,0.25)');
      px(ctx, x + 1, y + 3, 30, 11, '#172738');
      px(ctx, x + 2, y + 4, 28, 9, '#c7cfd6');
      px(ctx, x + 4, y + 6, 24, 5, '#3b9be0');
      px(ctx, x + 6 + ripple, y + 7, 6, 2, '#9fe3ff');
      px(ctx, x + 18 - ripple, y + 8, 6, 1, '#9fe3ff');
      // Center spout
      px(ctx, x + 14, y + 0, 4, 8, '#e6edf2');
      px(ctx, x + 12, y - 2 + ripple, 8, 2, '#bfefff');
      px(ctx, x + 15, y - 3, 2, 2, '#ffffff');
      break;
    }
    case 'raid-shrine': {
      const typeColors = {
        Leaf: ['#43b557', '#b8ffbe'],
        Fire: ['#e85b2c', '#ffd98a'],
        Water: ['#2f90e0', '#b5ecff'],
        Stone: ['#8a7c66', '#e8d8b8'],
        Gale: ['#40a8a8', '#c4fff6'],
        Glow: ['#9a63e8', '#f1d6ff']
      };
      const [cMain, cGlow] = typeColors[prop.titanType] || typeColors.Leaf;
      const bob = reduced ? 0 : (Math.floor(tick / 16) % 2 === 0 ? 0 : -1);
      px(ctx, x + 1, y + 11, 30, 5, 'rgba(15,25,38,0.32)');
      // Stone dais
      px(ctx, x + 2, y + 6, 28, 9, '#172738');
      px(ctx, x + 3, y + 7, 26, 7, '#a8b0b8');
      px(ctx, x + 5, y + 8, 22, 4, '#dce2e8');
      // Floating elemental Titan crystal
      px(ctx, x + 11, y - 6 + bob, 10, 14, '#172738');
      px(ctx, x + 12, y - 5 + bob, 8, 12, cMain);
      px(ctx, x + 14, y - 4 + bob, 3, 7, cGlow);
      px(ctx, x + 15, y + 3 + bob, 2, 2, '#ffffff');
      break;
    }
    case 'guild-board': {
      px(ctx, x + 3, y + 13, 10, 2, 'rgba(0,0,0,0.22)');
      px(ctx, x + 3, y + 10, 2, 5, '#59371f');
      px(ctx, x + 11, y + 10, 2, 5, '#59371f');
      px(ctx, x + 1, y + 1, 14, 11, '#172738');
      px(ctx, x + 2, y + 2, 12, 9, '#2b6cb0');
      px(ctx, x + 3, y + 3, 10, 7, '#eef6ff');
      px(ctx, x + 5, y + 4, 6, 2, '#ffcf48');
      px(ctx, x + 4, y + 7, 8, 1, '#2b6cb0');
      break;
    }
    default:
      break;
  }
}

export function drawCharacter(ctx, wx, wy, { dir = 'down', frame = 0, variant = 'trainer', accent = '#2e9e68', headwear = 'cap' }) {
  const x = Math.round(wx);
  const y = Math.round(wy);
  const step = frame === 1 ? -1 : frame === 2 ? 1 : 0;

  const styles = {
    trainer: {
      cap: accent,
      capLight: '#fff1c2',
      hair: '#3e2723',
      skin: '#f8d2ae',
      coat: '#fff4d4',
      trim: accent,
      pants: '#2c4c70',
      bag: '#c47b39'
    },
    rival: {
      cap: '#c94338',
      capLight: '#ff7d61',
      hair: '#1f2638',
      skin: '#eec099',
      coat: '#2a3c59',
      trim: '#ffcf48',
      pants: '#1a2433',
      bag: '#455b7a'
    },
    master: {
      cap: accent,
      capLight: '#ffcf48',
      hair: '#2b2436',
      skin: '#f0c7a4',
      coat: '#f5efe0',
      trim: accent,
      pants: '#263047',
      bag: '#ffcf48'
    },
    peer0: {
      cap: '#3a7bd5',
      capLight: '#7ab6ff',
      hair: '#4a3525',
      skin: '#f3cfa8',
      coat: '#f0f7ff',
      trim: '#3a7bd5',
      pants: '#253959',
      bag: '#9c6a3e'
    },
    peer1: {
      cap: '#8c52c9',
      capLight: '#cba3ff',
      hair: '#261e30',
      skin: '#e0b38e',
      coat: '#faf3ff',
      trim: '#8c52c9',
      pants: '#2d2542',
      bag: '#c98838'
    },
    peer2: {
      cap: '#d97a26',
      capLight: '#ffc166',
      hair: '#3b2416',
      skin: '#f7d5b5',
      coat: '#fff9ed',
      trim: '#d97a26',
      pants: '#2c4252',
      bag: '#6b472d'
    },
    peer3: {
      cap: '#20969a',
      capLight: '#7be0e3',
      hair: '#1e2c30',
      skin: '#cfa17c',
      coat: '#f0fffe',
      trim: '#20969a',
      pants: '#1c3b40',
      bag: '#8f603b'
    }
  };
  const s = styles[variant] || styles.trainer;

  // Ground shadow
  px(ctx, x + 3, y + 13, 10, 3, 'rgba(15,25,35,0.32)');

  // Boots / legs (animated)
  px(ctx, x + 4, y + 12 + (step > 0 ? 1 : 0), 3, 3, '#172738');
  px(ctx, x + 9, y + 12 + (step < 0 ? 1 : 0), 3, 3, '#172738');
  px(ctx, x + 5, y + 11, 2, 2, s.pants);
  px(ctx, x + 9, y + 11, 2, 2, s.pants);

  // Torso / jacket
  px(ctx, x + 3, y + 7, 10, 5, '#172738');
  px(ctx, x + 4, y + 8, 8, 3, s.coat);
  if (dir === 'up') {
    // Backpack when facing away
    px(ctx, x + 5, y + 7, 6, 4, s.bag);
  } else {
    px(ctx, x + 6, y + 8, 4, 2, s.trim);
  }

  // Head
  px(ctx, x + 3, y + 1, 10, 7, '#172738');
  px(ctx, x + 4, y + 2, 8, 5, s.hair);

  if (dir !== 'up') {
    px(ctx, x + 4, y + 4, 8, 3, s.skin);
    // Eyes based on facing direction
    if (dir === 'down') {
      px(ctx, x + 5, y + 5, 1, 2, '#172738');
      px(ctx, x + 10, y + 5, 1, 2, '#172738');
    } else if (dir === 'left') {
      px(ctx, x + 4, y + 5, 1, 2, '#172738');
      px(ctx, x + 7, y + 5, 1, 2, '#172738');
    } else if (dir === 'right') {
      px(ctx, x + 8, y + 5, 1, 2, '#172738');
      px(ctx, x + 11, y + 5, 1, 2, '#172738');
    }
  }

  // Hat / headband / crown
  if (variant === 'trainer' && headwear === 'band') {
    px(ctx, x + 4, y + 3, 8, 1, s.cap);
  } else if (variant === 'trainer' && headwear === 'tuft') {
    px(ctx, x + 5, y + 0, 2, 2, s.hair);
    px(ctx, x + 8, y - 1, 2, 3, s.hair);
  } else if (variant === 'trainer') {
    px(ctx, x + 3, y + 0, 10, 3, '#172738');
    px(ctx, x + 4, y + 1, 8, 2, s.cap);
    px(ctx, x + 5, y + 1, 4, 1, s.capLight);
    if (dir === 'down') px(ctx, x + 4, y + 3, 8, 1, s.capLight);
  } else if (variant === 'rival') {
    // Spiky hair + sporty headband
    px(ctx, x + 3, y + 0, 3, 2, s.hair);
    px(ctx, x + 7, y - 1, 3, 3, s.hair);
    px(ctx, x + 11, y + 0, 2, 2, s.hair);
    px(ctx, x + 4, y + 3, 8, 1, s.cap);
  } else {
    // Dojo Master golden headband
    px(ctx, x + 4, y + 3, 8, 1, '#ffcf48');
    px(ctx, x + 3, y + 1, 10, 2, s.hair);
  }
}

export function drawFollowerPet(ctx, wx, wy, petIdx, stage = 0, bob = 0, leadSpeciesId = null) {
  const x = Math.round(wx);
  const y = Math.round(wy);
  // Shadow
  px(ctx, x + 3, y + 13, 10, 3, 'rgba(15,25,35,0.28)');

  const img = leadSpeciesId
    ? getLiftlingSpriteImage(leadSpeciesId, petIdx, stage)
    : getPetSpriteImage(petIdx, stage);
  if (img && img.complete && img.naturalWidth > 0) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, x, y - 2 + bob, 16, 16);
    return;
  }

  // Crisp pixel fallback while image loads
  const colors = ['#55c452', '#ff7b3b', '#3cb6ff'];
  px(ctx, x + 4, y + 4 + bob, 8, 8, '#172738');
  px(ctx, x + 5, y + 5 + bob, 6, 6, colors[petIdx ?? 0] || colors[0]);
}

export function drawFloatingTag(ctx, wx, wy, label, active = false) {
  ctx.save();
  ctx.font = 'bold 6px monospace';
  const text = String(label || '');
  const tw = Math.ceil(ctx.measureText(text).width) + 6;
  const x = Math.round(wx + 8 - tw / 2);
  const y = Math.round(wy - 9);

  px(ctx, x, y, tw, 8, active ? '#ffcf48' : 'rgba(255,249,228,0.92)');
  ctx.strokeStyle = '#172738';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, tw - 1, 7);

  ctx.fillStyle = '#172738';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillText(text, x + tw / 2, y + 4.5);
  ctx.restore();
}

export function drawEmoteBubble(ctx, wx, wy, emoteId) {
  const symbols = { wave: '👋', cheer: '🎉', flex: '💪', heart: '♥', rest: '🍵' };
  const sym = symbols[emoteId] || '✨';
  const x = Math.round(wx + 1);
  const y = Math.round(wy - 18);
  ctx.save();
  px(ctx, x, y, 14, 11, '#fffef8');
  ctx.strokeStyle = '#172738';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, 13, 10);
  px(ctx, x + 6, y + 11, 2, 2, '#fffef8');
  ctx.font = '7px sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillStyle = emoteId === 'heart' ? '#d93d4c' : '#172738';
  ctx.fillText(sym, x + 7, y + 6);
  ctx.restore();
}
