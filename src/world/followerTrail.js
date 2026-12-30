import { canMoveTo, directionBetween, getFacingTile, getPortalEntranceAt } from './maps.js';

const BEHIND = { up: 'down', down: 'up', left: 'right', right: 'left' };

export function findOpenFollowerTile(map, x, y, dir = 'down') {
  for (const d of [BEHIND[dir] || 'up', 'right', 'left', 'down', 'up']) {
    const tile = getFacingTile(x, y, d);
    if (canMoveTo(map, tile.x, tile.y) && !getPortalEntranceAt(map, tile.x, tile.y)) return tile;
  }
  return { x, y };
}

/**
 * Lightweight HGSS-style breadcrumb trail for the Following Partner.
 * Tracks the Trainer's exact tile history so the partner smoothly trails
 * 1 tile behind across turns without overlapping the Trainer or snagging on walls.
 */
export function createFollowerTrail(map, startX, startY, startDir = 'down', { maxHistory = 64, leashDist = 4 } = {}) {
  const init = findOpenFollowerTile(map, startX, startY, startDir);
  let history = [{ x: startX, y: startY, dir: startDir }];
  let current = {
    x: init.x,
    y: init.y,
    fromX: init.x,
    fromY: init.y,
    dir: directionBetween(init.x, init.y, startX, startY)
  };

  function snapTo(tx, ty, tdir = 'down') {
    const open = findOpenFollowerTile(map, tx, ty, tdir);
    history = [{ x: tx, y: ty, dir: tdir }];
    current = {
      x: open.x,
      y: open.y,
      fromX: open.x,
      fromY: open.y,
      dir: directionBetween(open.x, open.y, tx, ty)
    };
    return { ...current };
  }

  function advance(prevX, prevY, nextX, nextY, nextDir) {
    history.push({ x: nextX, y: nextY, dir: nextDir });
    if (history.length > maxHistory) history = history.slice(-maxHistory);

    const prevDist = Math.abs(current.x - nextX) + Math.abs(current.y - nextY);
    if (prevDist > leashDist) {
      return snapTo(nextX, nextY, nextDir);
    }

    // Prefer the exact tile the Trainer just vacated when walkable and distinct from next tile.
    let target = { x: prevX, y: prevY };
    if ((target.x === nextX && target.y === nextY) || !canMoveTo(map, target.x, target.y)) {
      const candidate = history.length >= 2 ? history[history.length - 2] : null;
      if (candidate && (candidate.x !== nextX || candidate.y !== nextY) && canMoveTo(map, candidate.x, candidate.y)) {
        target = { x: candidate.x, y: candidate.y };
      } else {
        target = findOpenFollowerTile(map, nextX, nextY, nextDir);
      }
    }

    const fromX = current.x;
    const fromY = current.y;
    const dir = (fromX !== target.x || fromY !== target.y)
      ? directionBetween(fromX, fromY, target.x, target.y)
      : directionBetween(target.x, target.y, nextX, nextY);

    current = {
      x: target.x,
      y: target.y,
      fromX,
      fromY,
      dir
    };
    return { ...current };
  }

  function faceTile(tx, ty) {
    if (tx !== current.x || ty !== current.y) {
      current.dir = directionBetween(current.x, current.y, tx, ty);
    }
    return current.dir;
  }

  return {
    advance,
    snapTo,
    faceTile,
    getState: () => ({ ...current }),
    getHistory: () => history.slice()
  };
}
