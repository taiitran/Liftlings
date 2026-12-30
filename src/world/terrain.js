import { MAP_PALETTES, T, TILE_SIZE as S } from './maps.js';
import { landmarkFrame, shadow } from './sprites.js';
import { paintInteriorFloor } from './interiorArt.js';

function rect(ctx, color, x, y, w, h) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), w, h);
}

// Stable texture placement across remounts, resizes and PWA restores.
function noise(x, y, n = 0) {
  const v = Math.sin(371 * x + 239 * y + n * 67) * 8192;
  return v - Math.floor(v);
}

function tiles(map, paint) {
  map.tiles.forEach((row, y) => row.forEach((id, x) => paint(id, x * S, y * S, x, y)));
}

function grass(ctx, x, y, p) {
  rect(ctx, p.grass, x, y, S, S);
  for (let i = 0; i < 19; i++) {
    const a = x + Math.floor(noise(x, y, i) * (S - 8));
    const b = y + Math.floor(noise(y + 3, x, i) * (S - 6));
    rect(ctx, p.grassAlt, a, b + 3, 7, 3);
    if (i % 3) {
      rect(ctx, p.grassHighlight, a, b + 1, 4, 2);
      rect(ctx, p.grassHighlight, a + 5, b - 1, 2, 4);
    }
  }
}

function cobbles(ctx, x, y, p) {
  rect(ctx, p.stoneDark, x, y, S, S);
  for (let j = 0; j < 4; j++) {
    const start = j % 2 ? -12 : 0;
    for (let i = start; i < S; i += 24) {
      const a = x + Math.max(i, 0), b = y + j * 12;
      const w = i < 0 || i > 24 ? 12 : 24;
      rect(ctx, p.stone, a, b + 1, w - 1, 10);
      rect(ctx, '#fffced80', a + 1, b + 1, w - 4, 2);
      if (noise(a,b) > .65) rect(ctx, '#67584628', a + 3, b + 6, 7, 3);
    }
  }
}

function pier(ctx, x, y, p) {
  rect(ctx, p.pierDark, x, y, S, S);
  for (let i = 0; i < 4; i++) {
    const b = y + i * 12;
    rect(ctx, p.pier, x + 1, b, S - 2, 10);
    rect(ctx, '#ffe8a473', x + 2, b, S - 4, 2);
    rect(ctx, p.pierDark, x + 6 + noise(x,b) * 15, b + 5, 17, 1);
    for (const d of [4,40]) rect(ctx, '#5c4136', x + d, b + 4, 3, 3);
  }
}

function trails(ctx, map, p) {
  // Overlap rounded sections before adding grain so adjacent tiles share one rim.
  for (const [radius, color] of [[26, p.pathEdge], [23, p.path]]) {
    tiles(map, (id, x, y, gx, gy) => {
      if (id !== T.PATH) return;
      const a = x + 24, b = y + 24;
      for (let j = -radius; j <= radius; j += 3) {
        const r = Math.round(Math.sqrt(radius ** 2 - j ** 2));
        rect(ctx, color, a - r, b + j, r * 2, 3);
      }
      for (const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        const neighbor = map.tiles[gy + dy]?.[gx + dx];
        if (![T.PATH, T.STONE, T.SAND, T.PIER].includes(neighbor)) continue;
        const offset = neighbor === T.PATH ? S : S / 2;
        const r = radius - Math.floor(noise(x + dx, y + dy) * 3);
        rect(ctx, color, a + Math.min(0, dx * offset) - (dx ? 0 : r),
          b + Math.min(0, dy * offset) - (dy ? 0 : r), dx ? offset : r * 2, dy ? offset : r * 2);
      }
    });
  }
  tiles(map, (id, x, y) => {
    if (id !== T.PATH && id !== T.SAND) return;
    for (let i = 0; i < 9; i++) {
      const a = x + noise(x,y,i) * 38, b = y + noise(y,x + 9,i) * 43;
      rect(ctx, '#97573048', a, b + 2, i % 2 ? 4 : 7, 2);
      rect(ctx, '#fffad897', a + 1, b, i % 2 ? 3 : 5, 2);
    }
  });
}

function grove(ctx, map, atlas, p) {
  tiles(map, (id, x, y, gx, gy) => {
    if (id !== T.TREE) return;
    const pine = (gx + gy) % 3 === 2;
    const tree = landmarkFrame(atlas, pine ? 'pine' : 'tree', p);
    const shrub = landmarkFrame(atlas, 'shrub', p);
    const base = y + S + (gy === 0 ? 12 : 3);
    shadow(ctx, x + 26, base - 7, 77, 22);
    if (tree) ctx.drawImage(tree, x - 19, base - 90, 88, 94);
    if (shrub && (gx + gy) % 2 === 0) ctx.drawImage(shrub, x + 21, base - 24, 42, 33);
  });
}

export function terrainLayer(atlas, map) {
  const p = MAP_PALETTES[map.theme];
  return atlas('ground', map.cols * S, map.rows * S, ctx => {
    if (map.indoor) {
      paintInteriorFloor(ctx, map);
      return;
    }
    tiles(map, (id, x, y, gx, gy) => {
      if (id === T.PIER || id === T.BRIDGE) pier(ctx, x, y, p);
      else if (id === T.STONE) cobbles(ctx, x, y, p);
      else if (id === T.SAND) {
        rect(ctx, p.sand, x, y, S, S);
        if (map.tiles[gy-1]?.[gx] === T.GRASS || map.tiles[gy-1]?.[gx] === T.FLOWER) {
          for (let i = 0; i < S; i += 4) {
            const h = Math.round(6 + 4 * Math.sin((x+i)/15) + noise(x,y,i)*3);
            rect(ctx, p.pathEdge, x + i, y, 4, h + 3);
            rect(ctx, p.grassAlt, x + i, y, 4, h);
          }
        }
      } else if (id === T.WATER) {
        rect(ctx, gy === map.rows - 1 ? p.waterDeep : p.water, x, y, S, S);
        const shore = map.tiles[gy - 1]?.[gx] === T.SAND;
        for (let i = 0; i < S; i += 4) {
          const wave = Math.round(4 * Math.sin((x+i) / 14) + 2 * Math.cos((x+i)/6));
          if (shore) {
            rect(ctx, p.waterLight, x+i, y, 4, 26 + wave);
            rect(ctx, '#fffeee', x+i, y, 4, 12 + wave);
            rect(ctx, p.sand, x+i, y, 4, 7 + wave);
          } else if (gy === map.rows - 1) rect(ctx, p.water, x+i, y, 4, 19 + wave);
        }
        for (let i = 0; i < 10; i++) {
          rect(ctx, '#a8fcff40', x + noise(x,y,i) * 39, y + 15 + noise(y,x+2,i) * 31, 11, 2);
        }
      } else grass(ctx, x, y, p);
    });
    trails(ctx, map, p);
    grove(ctx, map, atlas, p);
  });
}

export function createAmbience(map, p, atlas) {
  if (map.indoor) return () => {};
  const flowers = [], blades = [], ripples = [];
  tiles(map, (id, x, y) => {
    if (id === T.FLOWER) flowers.push([x + 7, y + 3]);
    if (id === T.GRASS && noise(x,y) > .6) blades.push([x + 22, y + 24]);
    if (id === T.WATER) ripples.push([x + 5, y + 21], [x + 23, y + 37]);
  });
  return (ctx, tick, reduced) => {
    const patch = landmarkFrame(atlas, 'flowers', p);
    if (patch) flowers.forEach(([x,y], i) => {
      const sway = reduced ? 0 : Math.round(Math.sin(tick / 24 + i) * 2);
      ctx.drawImage(patch, x + sway, y, 34, 36);
      rect(ctx, i % 2 ? p.flowerA : p.flowerB, x + 33, y + 6, 5, 5);
    });
    blades.forEach(([x,y], i) => {
      const sway = reduced ? 0 : Math.round(Math.sin(tick / 19 + i) * 2);
      rect(ctx, p.grassAlt, x - 4, y + 2, 12, 4);
      rect(ctx, p.treeLight, x - 2, y, 7, 4);
      rect(ctx, p.grassHighlight, x - 4 + sway, y - 3, 4, 5);
      rect(ctx, p.grassHighlight, x + 3 + sway, y - 5, 3, 7);
    });
    ripples.forEach(([x,y], i) => {
      const phase = Math.sin(tick / 22 + i * 7);
      rect(ctx, phase > .6 ? '#fffde6' : '#defaff88', x + phase * 6, y, 12, 2);
      rect(ctx, '#e1ffffad', x + phase * 6 + 10, y - 2, 5, 2);
    });
    if (reduced) return;
    for (let i = 0; i < 14; i++) {
      const x = (i * 233 + tick * (map.theme === 'gale' ? 1.3 : .33)) % (map.cols * S);
      const y = (i * 59 + 390 - (tick * .21) % 390 + 9 * Math.sin(tick / 40 + i)) % 390;
      rect(ctx, p.particle, x, y, map.theme === 'gale' ? 9 : 4, 3);
      if (map.theme === 'starlit' || map.theme === 'cinder') rect(ctx, p.particle, x + 1, y - 2, 2, 7);
    }
  };
}
