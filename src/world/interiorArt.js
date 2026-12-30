import { T, TILE_SIZE as S } from './maps.js';

function rect(ctx, color, x, y, width, height) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), width, height);
}

export function paintInteriorFloor(ctx, map) {
  const gym = map.indoor === 'gym';
  for (const [gy, row] of map.tiles.entries()) {
    for (const [gx, tile] of row.entries()) {
      const x = gx * S, y = gy * S;
      if (tile === T.WALL) {
        rect(ctx, '#221f2a', x, y, S, S);
        if (gy === 0 || (gym && gy === 1 && gx > 0 && gx < map.cols - 1)) {
          rect(ctx, gym ? '#62444a' : '#244c50', x, y + 8, S, 35);
          rect(ctx, gym ? '#79544f' : '#326568', x + 1, y + 9, S - 2, 25);
          rect(ctx, '#b4815d', x, y + 36, S, 3);
          rect(ctx, '#382631', x, y + 40, S, 8);
        }
        continue;
      }
      const alternate = (gx + gy) % 2;
      rect(ctx, '#222530', x, y, S, S);
      rect(ctx, gym ? (alternate ? '#3a4049' : '#353b44') : (alternate ? '#293e48' : '#2e4550'), x + 1, y + 1, S - 1, S - 1);
      for (let i = 0; i < 9; i++) {
        rect(ctx, i % 3 ? '#ffffff0f' : '#15152242', x + 3 + (gx * 11 + gy * 3 + i * 13) % 42,
          y + 3 + (gy * 17 + gx * 5 + i * 19) % 42, 2, 2);
      }
    }
  }
  if (!gym) {
    for (const [x, y, width, height, color] of [
      [5, 1, 5, 4, '#2f6767'],
      [1, 5, 5, 4, '#3b5a56'],
      [10, 5, 5, 4, '#316b67'],
      [11, 1, 3, 2, '#585a46']
    ]) {
      const left = x * S + 4, top = y * S + 4;
      const w = width * S - 8, h = height * S - 8;
      rect(ctx, '#ae8d57', left, top, w, h);
      rect(ctx, color, left + 3, top + 3, w - 6, h - 6);
      for (const dx of [5, w - 13]) {
        for (const dy of [5, h - 13]) rect(ctx, '#e1b96d', left + dx, top + dy, 8, 8);
      }
    }
    return;
  }

  // The runner and reception floor are centered on the entrance tile.
  const center = (map.spawn.x + .5) * S;
  for (const [x, y, width, height] of [
    [center - 19, 2 * S, 38, 7 * S],
    [center - 2.5 * S, 4 * S, 5 * S, 3 * S + 14]
  ]) {
    rect(ctx, '#414d51', x, y, width, height);
    rect(ctx, '#4a5759', x + 3, y + 2, width - 6, height - 4);
  }
  const mat = { x: 10 * S + 7, y: 2 * S + 3, w: 5 * S - 15, h: 7 * S - 8 };
  rect(ctx, '#1c222b', mat.x, mat.y, mat.w, mat.h);
  rect(ctx, '#5b676d', mat.x + 3, mat.y + 3, mat.w - 6, mat.h - 6);
  rect(ctx, '#30373f', mat.x + 6, mat.y + 6, mat.w - 12, mat.h - 12);
  for (let y = mat.y + S; y < mat.y + mat.h - 9; y += S) {
    rect(ctx, '#252c34', mat.x + 6, y, mat.w - 12, 1);
    rect(ctx, '#3a424a', mat.x + 6, y + 1, mat.w - 12, 1);
  }
}

export function drawInteriorProp(ctx, prop) {
  const x = prop.x * S, y = prop.y * S;
  const w = prop.w * S;
  const fill = (color, dx, dy, width, height) => rect(ctx, color, x + dx, y + dy, width, height);
  const steel = '#9bb1b6', dark = '#202530', brass = '#e1a95b', wood = '#9c654d';
  switch (prop.type) {
    case 'gym-light': {
      const glow = ctx.createRadialGradient(x + 24, y + 31, 4, x + 24, y + 31, 90);
      glow.addColorStop(0, '#ffba6447');
      glow.addColorStop(1, '#ffba6400');
      fill(glow, -65, 7, 178, 114);
      fill(dark, 11, 21, 26, 10);
      fill(brass, 13, 22, 22, 6);
      fill('#fff1af', 17, 24, 14, 4);
      break;
    }
    case 'gym-plant':
      fill(dark, 11, 34, 26, 8);
      fill(wood, 15, 27, 18, 13);
      fill(brass, 13, 26, 22, 4);
      fill('#305846', 10, 12, 28, 14);
      fill('#639768', 19, 6, 9, 19);
      fill('#8bb36a', 12, 12, 9, 6);
      fill('#528961', 28, 15, 7, 7);
      break;
    case 'gym-counter':
    case 'gym-counter-back':
      fill(dark, 2, 16, w - 4, 31);
      fill(wood, 4, 11, w - 8, 31);
      fill('#d4986b', 4, 11, w - 8, 8);
      fill('#704b43', 9, 26, w - 18, 11);
      fill('#e5caa2', 18, 13, 24, 4);
      fill('#e5caa2', w - 36, 13, 17, 4);
      if (prop.type === 'gym-counter-back') {
        fill('#553e39', 35, 6, 24, 15);
        fill('#f0ddad', 38, 5, 18, 13);
        fill(steel, 44, 3, 7, 4);
        fill(dark, w - 67, 1, 26, 17);
        fill('#4b928d', w - 64, 3, 20, 11);
        fill(dark, w - 57, 17, 6, 4);
        fill('#e6c388', w - 30, 7, 8, 10);
        fill('#faf1cd', w - 31, 6, 10, 3);
      }
      break;
    case 'gym-counter-side':
      fill(dark, 2, 0, w - 4, S + 15);
      fill(wood, 4, 0, w - 8, S + 15);
      fill('#d4986b', 4, 0, 7, S + 15);
      fill('#704b43', w - 10, 0, 6, S + 15);
      break;
    case 'gym-counter-gate':
      fill('#63483f', 14, 0, 17, 8);
      fill(brass, 18, 3, 9, 6);
      fill('#63483f', 15, S - 5, 16, 16);
      fill(brass, 19, S - 3, 8, 6);
      fill(dark, 17, 3, 15, 44);
      fill(wood, 18, 5, 11, 39);
      fill('#d4986b', 18, 5, 3, 39);
      fill(brass, 19, 7, 9, 5);
      fill(brass, 20, 37, 7, 4);
      break;
    case 'gym-board':
    case 'gym-terminal': {
      const board = prop.type === 'gym-board';
      fill(dark, 8, -10, w - 16, 49);
      fill(board ? wood : steel, 11, -13, w - 22, 42);
      fill(board ? '#50403d' : '#17323a', 15, -9, w - 30, 33);
      for (let i = 0; i < 3; i++) {
        fill(board ? '#edcd88' : '#4dbeb4', 20 + 20 * i, 0, board ? 13 : 10, board ? 17 : 8 + 5 * i);
        fill(board ? '#9a6657' : '#91f3cb', 22 + 20 * i, 3, 5, 2);
      }
      fill(dark, 16, 31, 8, 13);
      fill(dark, w - 24, 31, 8, 13);
      break;
    }
    case 'gym-rack':
      for (const post of [17, w - 27]) {
        fill(dark, post - 4, 19, 18, 72);
        fill(steel, post, 11, 8, 68);
        for (let hole = 24; hole < 77; hole += 9) fill(dark, post + 2, hole, 3, 3);
        fill(steel, post - 8, 78, 24, 6);
      }
      fill(dark, 14, 9, w - 28, 9);
      fill(steel, 17, 10, w - 34, 4);
      fill('#dce4dc', 9, 41, w - 18, 5);
      for (const plate of [13, 25, w - 33, w - 21]) {
        fill('#854551', plate, 30, 8, 25);
        fill(brass, plate + 2, 33, 3, 6);
      }
      fill('#526b6f', w / 2 - 12, 55, 24, 32);
      fill('#79a293', w / 2 - 12, 55, 24, 4);
      break;
    case 'gym-cardio':
      fill(dark, 2, 1, w - 4, 44);
      fill(steel, 5, 4, w - 10, 36);
      fill('#485460', 9, 13, w - 18, 24);
      for (let i = 16; i < 37; i += 5) fill('#37424e', 9, i, w - 18, 2);
      fill(dark, 7, -10, w - 14, 13);
      fill('#64bfaf', 11, -8, w - 22, 7);
      break;
    case 'gym-bench':
    case 'gym-recovery':
      fill(dark, 9, 20, w - 18, 26);
      fill(steel, 12, 32, 6, 14);
      fill(steel, w - 18, 32, 6, 14);
      fill('#51867b', 8, 20, w - 16, 14);
      fill('#89b29b', 8, 20, w - 16, 4);
      if (prop.type === 'gym-recovery') {
        fill(steel, 13, 3, 20, 29);
        fill('#78c7d9', 15, -9, 16, 16);
        fill('#b8e3de', 18, -7, 4, 11);
        fill('#f4d99e', 44, 16, 23, 9);
      }
      break;
    case 'gym-trophy-case':
      fill(dark, 4, 12, 40, 34);
      fill('#669897', 7, 14, 34, 22);
      fill('#31565e', 10, 16, 28, 18);
      fill(brass, 15, 2, 18, 7);
      fill('#ffedaa', 18, 0, 12, 13);
      fill(brass, 20, 12, 8, 7);
      fill(brass, 16, 19, 16, 4);
      fill('#d2b274', 7, 34, 34, 4);
      fill(wood, 10, 38, 28, 6);
      break;
    case 'gym-chalk':
      fill(dark, 17, 31, 14, 14);
      fill(steel, 21, 16, 6, 22);
      fill('#825f59', 10, 11, 28, 11);
      fill('#e2dcca', 12, 10, 24, 5);
      break;
    case 'gym-exit-mat':
      fill(dark, 2, 0, 44, 44);
      fill('#805056', 4, 1, 40, 41);
      fill(brass, 8, 4, 32, 2);
      fill(brass, 8, 36, 32, 2);
      fill('#fbe1a4', 22, 13, 4, 11);
      fill('#fbe1a4', 17, 20, 14, 4);
      fill('#fbe1a4', 20, 24, 8, 3);
      fill('#fbe1a4', 22, 27, 4, 2);
      break;
  }
}
