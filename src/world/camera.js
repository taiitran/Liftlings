import { TILE_SIZE } from './maps.js';

/** Keep every tile edge aligned to a device pixel, including fractional DPRs. */
export function cameraViewport(width, height, dpr = 1) {
  const ratio = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
  const pixelWidth = Math.max(1, Math.round(width * ratio));
  const pixelHeight = Math.max(1, Math.round(height * ratio));
  const portrait = height > width;
  const targetTileSize = portrait ? width / 12
    : height / (height >= 600 && width >= 1000 ? 16 : 11);
  const tilePixels = Math.max(1, Math.round(targetTileSize * ratio));
  const scale = tilePixels / TILE_SIZE;
  return { width, height, pixelWidth, pixelHeight, scale,
    viewW: pixelWidth / scale, viewH: pixelHeight / scale };
}

export function cameraAxis(position, viewport, mapSize, scale) {
  const offset = viewport >= mapSize ? (mapSize - viewport) / 2
    : Math.max(0, Math.min(mapSize - viewport, position + TILE_SIZE / 2 - viewport / 2));
  return Math.round(offset * scale) / scale;
}

export function screenToWorld(clientX, clientY, rect, viewport, cameraX, cameraY) {
  const x = (clientX - rect.left) * viewport.pixelWidth / rect.width / viewport.scale + cameraX;
  const y = (clientY - rect.top) * viewport.pixelHeight / rect.height / viewport.scale + cameraY;
  return { x, y };
}

export function screenToTile(clientX, clientY, rect, viewport, cameraX, cameraY) {
  const point = screenToWorld(clientX, clientY, rect, viewport, cameraX, cameraY);
  return { x: Math.floor(point.x / TILE_SIZE), y: Math.floor(point.y / TILE_SIZE) };
}

export function worldToScreen(x, y, rect, viewport, cameraX, cameraY) {
  return {
    x: rect.left + (x - cameraX) * viewport.scale * rect.width / viewport.pixelWidth,
    y: rect.top + (y - cameraY) * viewport.scale * rect.height / viewport.pixelHeight
  };
}
