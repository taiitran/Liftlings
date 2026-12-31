import assert from 'node:assert/strict';
import test from 'node:test';
import { cameraAxis, cameraViewport, screenToTile, worldToScreen } from '../src/world/camera.js';
import { TILE_SIZE } from '../src/world/maps.js';

test('responsive camera targets the requested visible spans and aligns tile edges', () => {
  for (const [width, height, axis, min, max] of [
    [1440, 900, 'viewH', 15, 17], [1920, 1080, 'viewH', 15, 17],
    [1024, 640, 'viewH', 15, 17], [844, 390, 'viewH', 10, 12],
    [390, 844, 'viewW', 11, 13]
  ]) for (const dpr of [1, 1.25, 2, 3]) {
    const camera = cameraViewport(width, height, dpr);
    assert.ok(camera[axis] / TILE_SIZE >= min && camera[axis] / TILE_SIZE <= max);
    assert.ok(Math.abs(camera.scale * TILE_SIZE - Math.round(camera.scale * TILE_SIZE)) < 1e-9);
  }
});

test('camera centers small maps and clamps to larger map boundaries', () => {
  const camera = cameraViewport(1440, 900, 2);
  const scale = camera.scale;
  const centered = cameraAxis(100, camera.viewH, 10 * TILE_SIZE, scale);
  assert.ok(Math.abs(centered - (10 * TILE_SIZE - camera.viewH) / 2) <= 0.5 / scale);
  assert.equal(cameraAxis(-500, camera.viewH, 30 * TILE_SIZE, scale), 0);
  assert.ok(Math.abs(cameraAxis(5000, camera.viewH, 30 * TILE_SIZE, scale) - (30 * TILE_SIZE - camera.viewH)) <= 0.5 / scale);
});

test('screen-to-tile inverts the rendered transform across aspect ratios and fractional DPRs', () => {
  for (const [width, height] of [[1440,900], [1024,640], [844,390], [390,844]]) {
    for (const dpr of [1, 1.25, 2]) {
      const viewport = cameraViewport(width, height, dpr);
      const rect = { left: 17, top: 31, width, height };
      const x = cameraAxis(7 * TILE_SIZE, viewport.viewW, 16 * TILE_SIZE, viewport.scale);
      const y = cameraAxis(8 * TILE_SIZE, viewport.viewH, 16 * TILE_SIZE, viewport.scale);
      for (const [col, row] of [[0,0], [7,8], [15,15]]) {
        const point = worldToScreen((col + .5) * TILE_SIZE, (row + .5) * TILE_SIZE, rect, viewport, x, y);
        assert.deepEqual(screenToTile(point.x, point.y, rect, viewport, x, y), { x: col, y: row });
      }
    }
  }
});
