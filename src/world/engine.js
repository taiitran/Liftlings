import {
  TILE_SIZE,
  MAP_PALETTES,
  canMoveTo,
  directionBetween,
  findApproachPath,
  findPath,
  getFacingTile,
  getInteractableAt,
  getNearbyInteractable
} from './maps.js';
import {
  drawCharacter,
  drawEmoteBubble,
  drawFloatingTag,
  drawFollowerPet,
  drawProp,
  drawTile,
  getPetSpriteImage
} from './sprites.js';
import { getLiftlingSpriteImage } from './wildSprites.js';
import { REGION_THEMES } from '../data/plans/cartridge.js';

export function createOverworldEngine({
  canvas,
  map,
  initialPos,
  petIdx = 0,
  petStage = 0,
  leadSpeciesId = null,
  trainerStyle = 'cap',
  trainerAccent = '#277a53',
  clearedCount = 0,
  isBlocked = () => false,
  onMove = () => {},
  onInteract = () => {},
  onNearbyChange = () => {},
  getPeers = () => [],
  getSelfEmote = () => null,
  onPeerClick = () => {}
}) {
  const ctx = canvas.getContext('2d');
  const logicalW = map.cols * TILE_SIZE;
  const logicalH = map.rows * TILE_SIZE;
  canvas.width = logicalW;
  canvas.height = logicalH;
  ctx.imageSmoothingEnabled = false;

  const pal = MAP_PALETTES[map.theme] || MAP_PALETTES.verdant;
  const themeAccent = REGION_THEMES[map.theme]?.accent || '#2f8a57';
  const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

  // Preload pet sprite immediately
  if (leadSpeciesId) getLiftlingSpriteImage(leadSpeciesId, petIdx, petStage);
  else getPetSpriteImage(petIdx, petStage);

  const startX = Number.isInteger(initialPos?.x) && canMoveTo(map, initialPos.x, initialPos.y) ? initialPos.x : map.spawn.x;
  const startY = Number.isInteger(initialPos?.y) && canMoveTo(map, initialPos.x, initialPos.y) ? initialPos.y : map.spawn.y;
  const startDir = initialPos?.dir || map.spawn.dir || 'down';

  const player = {
    x: startX,
    y: startY,
    renderX: startX * TILE_SIZE,
    renderY: startY * TILE_SIZE,
    dir: startDir,
    moving: false,
    moveStart: 0,
    moveFromX: startX,
    moveFromY: startY,
    frame: 0
  };

  // Start follower 1 tile behind trainer if walkable, otherwise on same tile
  const behindDir = startDir === 'up' ? 'down' : startDir === 'down' ? 'up' : startDir === 'left' ? 'right' : 'left';
  const behind = getFacingTile(startX, startY, behindDir);
  const fInitX = canMoveTo(map, behind.x, behind.y) ? behind.x : startX;
  const fInitY = canMoveTo(map, behind.x, behind.y) ? behind.y : startY;

  const follower = {
    x: fInitX,
    y: fInitY,
    renderX: fInitX * TILE_SIZE,
    renderY: fInitY * TILE_SIZE,
    fromX: fInitX,
    fromY: fInitY,
    moving: false,
    moveStart: 0
  };

  const STEP_MS = reduced ? 0 : 145;
  let path = [];
  let pendingInteract = null;
  let targetTile = null;
  let heldDir = null;
  let tick = 0;
  let rafId = null;
  let destroyed = false;
  let paused = false;
  let lastFrameNow = 0;
  let animAccumMs = 0;
  let lastNearbyId = null;

  function emitNearby() {
    const near = getNearbyInteractable(map, player.x, player.y, player.dir);
    const id = near?.id || null;
    if (id !== lastNearbyId) {
      lastNearbyId = id;
      onNearbyChange(near);
    }
    return near;
  }

  function startStep(dx, dy, dir) {
    if (player.moving) return false;
    player.dir = dir;
    const nx = player.x + dx;
    const ny = player.y + dy;
    if (!canMoveTo(map, nx, ny)) {
      onMove(player.x, player.y, player.dir, false);
      emitNearby();
      return false;
    }

    const prevX = player.x;
    const prevY = player.y;

    player.moveFromX = prevX;
    player.moveFromY = prevY;
    player.x = nx;
    player.y = ny;

    follower.fromX = follower.x;
    follower.fromY = follower.y;
    follower.x = prevX;
    follower.y = prevY;

    if (STEP_MS === 0) {
      player.renderX = nx * TILE_SIZE;
      player.renderY = ny * TILE_SIZE;
      player.moving = false;
      player.frame = 0;
      follower.renderX = prevX * TILE_SIZE;
      follower.renderY = prevY * TILE_SIZE;
      follower.moving = false;
      onMove(player.x, player.y, player.dir, true);
      emitNearby();
      return true;
    }

    player.moving = true;
    player.moveStart = performance.now();
    player.frame = player.frame === 1 ? 2 : 1;
    follower.moving = true;
    follower.moveStart = player.moveStart;
    return true;
  }

  function moveDir(dir) {
    if (isBlocked() || destroyed) return false;
    path = [];
    pendingInteract = null;
    targetTile = null;
    if (dir === 'up') return startStep(0, -1, 'up');
    if (dir === 'down') return startStep(0, 1, 'down');
    if (dir === 'left') return startStep(-1, 0, 'left');
    if (dir === 'right') return startStep(1, 0, 'right');
    return false;
  }

  function interact() {
    if (isBlocked() || destroyed) return false;
    const near = getNearbyInteractable(map, player.x, player.y, player.dir);
    if (!near) return false;
    player.dir = directionBetween(player.x, player.y, near.x, near.y);
    onInteract(near);
    return true;
  }

  function handleCanvasTap(ev) {
    if (isBlocked() || destroyed) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const gx = Math.floor(((ev.clientX - rect.left) / rect.width) * map.cols);
    const gy = Math.floor(((ev.clientY - rect.top) / rect.height) * map.rows);
    if (gx < 0 || gy < 0 || gx >= map.cols || gy >= map.rows) return;

    // Check if user tapped a peer Trainer in Grove Plaza
    const peers = getPeers() || [];
    const hitPeer = peers.find(p => Math.round(p.x) === gx && Math.round(p.y) === gy);
    if (hitPeer) {
      onPeerClick(hitPeer);
      return;
    }

    // Check if user tapped an interactable or a prop belonging to one
    let tappedInteract = getInteractableAt(map, gx, gy);
    if (!tappedInteract) {
      // Check Training Hall / Dojo multi-tile roof footprint
      const propHit = (map.props || []).find(p =>
        gx >= p.x && gx < p.x + (p.w || 1) && gy >= p.y && gy < p.y + (p.h || 1)
      );
      if (propHit) {
        tappedInteract = (map.interactables || []).find(it =>
          it.id === propHit.id ||
          (propHit.type === 'dojo' && it.action === 'master') ||
          (propHit.type === 'boat' && (it.action === 'ferry' || it.action === 'return-camp'))
        ) || null;
      }
    }

    if (tappedInteract) {
      const alreadyAt = (tappedInteract.triggerTiles || []).some(t => t.x === player.x && t.y === player.y)
        || (Math.abs(tappedInteract.x - player.x) + Math.abs(tappedInteract.y - player.y) <= 1);
      if (alreadyAt && !player.moving) {
        player.dir = directionBetween(player.x, player.y, tappedInteract.x, tappedInteract.y);
        path = [];
        pendingInteract = null;
        targetTile = null;
        onInteract(tappedInteract);
        return;
      }
      const p = findApproachPath(map, player.x, player.y, tappedInteract);
      if (p) {
        path = p;
        pendingInteract = tappedInteract;
        targetTile = { x: tappedInteract.x, y: tappedInteract.y };
        if (STEP_MS === 0) {
          flushInstantPath();
        }
      }
      return;
    }

    // Otherwise walk to tapped walkable tile
    const p = findPath(map, player.x, player.y, gx, gy);
    if (p && p.length) {
      path = p;
      pendingInteract = null;
      targetTile = { x: gx, y: gy };
      if (STEP_MS === 0) flushInstantPath();
    }
  }

  function flushInstantPath() {
    while (path.length) {
      const next = path.shift();
      const dir = directionBetween(player.x, player.y, next.x, next.y);
      if (!startStep(next.x - player.x, next.y - player.y, dir)) break;
    }
    targetTile = null;
    if (pendingInteract) {
      const target = pendingInteract;
      pendingInteract = null;
      player.dir = directionBetween(player.x, player.y, target.x, target.y);
      onInteract(target);
    }
  }

  function keyToDir(key) {
    switch (key) {
      case 'ArrowUp': case 'w': case 'W': return 'up';
      case 'ArrowDown': case 's': case 'S': return 'down';
      case 'ArrowLeft': case 'a': case 'A': return 'left';
      case 'ArrowRight': case 'd': case 'D': return 'right';
      default: return null;
    }
  }

  function onKeyDown(ev) {
    if (isBlocked() || destroyed) return;
    const tag = ev.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    const dir = keyToDir(ev.key);
    if (dir) {
      ev.preventDefault();
      heldDir = dir;
      if (!player.moving) moveDir(dir);
      return;
    }
    if (ev.key === ' ' || ev.key === 'Enter') {
      if (tag === 'BUTTON' || tag === 'A') return;
      ev.preventDefault();
      interact();
    }
  }

  function onKeyUp(ev) {
    const dir = keyToDir(ev.key);
    if (dir && heldDir === dir) heldDir = null;
  }

  function update(now) {
    if (player.moving) {
      const elapsed = Math.max(0, now - player.moveStart);
      const t = STEP_MS > 0 ? Math.min(1, elapsed / STEP_MS) : 1;
      player.renderX = (player.moveFromX + (player.x - player.moveFromX) * t) * TILE_SIZE;
      player.renderY = (player.moveFromY + (player.y - player.moveFromY) * t) * TILE_SIZE;
      follower.renderX = (follower.fromX + (follower.x - follower.fromX) * t) * TILE_SIZE;
      follower.renderY = (follower.fromY + (follower.y - follower.fromY) * t) * TILE_SIZE;
      if (t >= 1) {
        player.moving = false;
        player.renderX = player.x * TILE_SIZE;
        player.renderY = player.y * TILE_SIZE;
        follower.moving = false;
        follower.renderX = follower.x * TILE_SIZE;
        follower.renderY = follower.y * TILE_SIZE;
        onMove(player.x, player.y, player.dir, true);
        emitNearby();
      }
    }

    if (!player.moving && !isBlocked()) {
      if (path.length) {
        const next = path.shift();
        const dir = directionBetween(player.x, player.y, next.x, next.y);
        if (!startStep(next.x - player.x, next.y - player.y, dir)) {
          path = [];
          pendingInteract = null;
          targetTile = null;
        }
      } else if (pendingInteract) {
        const target = pendingInteract;
        pendingInteract = null;
        targetTile = null;
        player.dir = directionBetween(player.x, player.y, target.x, target.y);
        onInteract(target);
      } else if (heldDir) {
        moveDir(heldDir);
      } else {
        targetTile = null;
        player.frame = 0;
      }
    }
  }

  function draw(now) {
    ctx.imageSmoothingEnabled = false;

    // 1. Tiles
    for (let y = 0; y < map.rows; y++) {
      for (let x = 0; x < map.cols; x++) {
        drawTile(ctx, map.tiles[y][x], x, y, pal, tick, reduced);
      }
    }

    // 2. Tap target indicator
    if (targetTile) {
      const pulse = reduced ? 1 : (0.55 + 0.45 * Math.sin(now / 140));
      ctx.save();
      ctx.strokeStyle = `rgba(255, 224, 96, ${pulse.toFixed(2)})`;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(targetTile.x * TILE_SIZE + 1.5, targetTile.y * TILE_SIZE + 1.5, TILE_SIZE - 3, TILE_SIZE - 3);
      ctx.restore();
    }

    // 3. Draw static ground/building props & Y-sorted entities
    const bob = reduced ? 0 : (Math.floor(tick / 18) % 2 === 0 ? 0 : -1);
    const renderables = [];

    for (const prop of (map.props || [])) {
      if (prop.type === 'rival' || prop.type === 'master') {
        renderables.push({
          sortY: prop.y * TILE_SIZE + 14,
          draw: () => drawCharacter(ctx, prop.x * TILE_SIZE, prop.y * TILE_SIZE, {
            dir: prop.y < player.y ? 'down' : (prop.y > player.y ? 'up' : (prop.x < player.x ? 'right' : 'left')),
            frame: 0,
            variant: prop.type,
            accent: themeAccent
          })
        });
      } else if (prop.type === 'hall' || prop.type === 'dojo') {
        renderables.push({
          sortY: (prop.y + (prop.h || 2) - 1) * TILE_SIZE + 10,
          draw: () => drawProp(ctx, prop, pal, tick, reduced, clearedCount)
        });
      } else {
        renderables.push({
          sortY: prop.y * TILE_SIZE + 12,
          draw: () => drawProp(ctx, prop, pal, tick, reduced, clearedCount)
        });
      }
    }

    // Remote Grove Plaza Trainers & their Lead Liftlings
    const peers = getPeers() || [];
    for (const peer of peers) {
      const pxTile = Math.round(peer.x) * TILE_SIZE;
      const pyTile = Math.round(peer.y) * TILE_SIZE;
      const pPetX = pxTile + (peer.dir === 'right' ? -12 : peer.dir === 'left' ? 12 : -10);
      const pPetY = pyTile + (peer.dir === 'down' ? -4 : 3);
      renderables.push({
        sortY: pPetY + 11,
        draw: () => drawFollowerPet(ctx, pPetX, pPetY, 0, peer.leadStage || 0, bob, peer.leadSpeciesId || 'mossby')
      });
      renderables.push({
        sortY: pyTile + 14,
        draw: () => drawCharacter(ctx, pxTile, pyTile, {
          dir: peer.dir || 'down',
          frame: 0,
          variant: peer.palette || 'peer0'
        })
      });
    }

    // Follower Liftling
    renderables.push({
      sortY: follower.renderY + 13,
      draw: () => drawFollowerPet(ctx, follower.renderX, follower.renderY, petIdx, petStage, bob, leadSpeciesId)
    });

    // Player Trainer
    renderables.push({
      sortY: player.renderY + 14,
      draw: () => drawCharacter(ctx, player.renderX, player.renderY, {
        dir: player.dir,
        frame: player.moving ? player.frame : 0,
        variant: 'trainer',
        headwear: trainerStyle,
        accent: trainerAccent
      })
    });

    renderables.sort((a, b) => a.sortY - b.sortY);
    for (const item of renderables) item.draw();

    // 4. Floating crisp pixel labels on key landmarks/NPCs
    const nearby = getNearbyInteractable(map, player.x, player.y, player.dir);
    for (const it of (map.interactables || [])) {
      const isActive = nearby?.id === it.id;
      drawFloatingTag(ctx, it.x * TILE_SIZE, it.y * TILE_SIZE, it.label, isActive);
    }

    // Peer names & overhead emote bubbles
    for (const peer of peers) {
      const pxTile = Math.round(peer.x) * TILE_SIZE;
      const pyTile = Math.round(peer.y) * TILE_SIZE;
      drawFloatingTag(ctx, pxTile, pyTile, peer.trainerName, false);
      if (peer.emote) drawEmoteBubble(ctx, pxTile, pyTile, peer.emote);
    }
    const selfEmote = getSelfEmote();
    if (selfEmote) {
      drawEmoteBubble(ctx, player.renderX, player.renderY, selfEmote);
    }
  }

  function loop(now) {
    if (destroyed || paused) {
      rafId = null;
      return;
    }
    // Clamp frame delta to avoid runaway animation jumps after tab sleep or phone lock.
    const rawDt = lastFrameNow > 0 ? now - lastFrameNow : 16.7;
    const clampedDt = Math.max(0, Math.min(50, rawDt));
    lastFrameNow = now;
    animAccumMs += clampedDt;
    if (animAccumMs >= 16.7) {
      tick++;
      animAccumMs %= 16.7;
    }
    update(now);
    draw(now);
    rafId = requestAnimationFrame(loop);
  }

  function pause() {
    paused = true;
    heldDir = null;
    if (rafId != null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function resume() {
    if (destroyed) return;
    paused = false;
    lastFrameNow = 0;
    const now = performance.now();
    // Snap any overdue walk step cleanly instead of animating a giant jump.
    if (player.moving && (now - player.moveStart) >= STEP_MS) {
      update(now);
    }
    draw(now);
    if (rafId == null && !(typeof document !== 'undefined' && document.hidden)) {
      rafId = requestAnimationFrame(loop);
    }
  }

  function onVisibilityChange() {
    if (typeof document !== 'undefined' && document.hidden) pause();
    else resume();
  }

  function onPageShow() {
    resume();
  }

  canvas.addEventListener('click', handleCanvasTap);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('pageshow', onPageShow);

  emitNearby();
  draw(performance.now());
  if (!(typeof document !== 'undefined' && document.hidden)) {
    rafId = requestAnimationFrame(loop);
  }

  return {
    moveDir,
    interact,
    pause,
    resume,
    getPosition: () => ({ x: player.x, y: player.y, dir: player.dir }),
    getNearby: () => getNearbyInteractable(map, player.x, player.y, player.dir),
    destroy() {
      destroyed = true;
      paused = true;
      if (rafId != null) cancelAnimationFrame(rafId);
      rafId = null;
      canvas.removeEventListener('click', handleCanvasTap);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pageshow', onPageShow);
    }
  };
}
