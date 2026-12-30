import {
  TILE_SIZE,
  MAP_PALETTES,
  canMoveTo,
  coachApproach,
  coachMeeting,
  directionBetween,
  findApproachPath,
  findPath,
  getFacingTile,
  getInteractableAt,
  getNearbyInteractable,
  getPortalEntranceAt,
  getWorldTransition,
  getWorkoutInteractionPrompt,
  isCoachCounterCorner,
  HUB_PORTAL_ROUTES
} from './maps.js';
import { dressed, actorFrame, characterFor, createAtlas, drawActor, drawEmoteBubble, drawFloatingTag, drawPlaque, drawPortalPlaque, drawProp, spriteImage } from './sprites.js';
import { drawInteriorProp } from './interiorArt.js';
import { drawDeparture, durationForTransition } from './transitions.js';
import { onDollLoad } from './doll.js';
import { getLiftlingImage, onLiftlingLoad } from './partnerArt.js';
import { createFollowerTrail, findOpenFollowerTile } from './followerTrail.js';
import { createAmbience, terrainLayer } from './terrain.js';
import { LIFTLINGS, SHEETS, plazaTrainer } from '../data/sprites.js';
import { getStarterSpeciesId } from '../data/creatures.js';

export function npcFacing(npc, player, talking = false) {
  const distance = Math.abs(npc.x - player.x) + Math.abs(npc.y - player.y);
  return distance && (distance === 1 || talking)
    ? directionBetween(npc.x, npc.y, player.x, player.y)
    : 'down';
}

export function followerStart(map, x, y, dir) {
  return findOpenFollowerTile(map, x, y, dir);
}

export function createOverworldEngine({
  canvas,
  map,
  initialPos,
  petIdx = 0,
  petStage = 0,
  leadSpeciesId = null,
  trainerAppearance, rivalAppearance, partnerAccessory,
  trainerStyle = 'cap',
  trainerAccent = 'fern',
  rivalArchetype = 'sprinter',
  clearedCount = 0,
  isBlocked = () => false,
  getControlMode = () => 'tap',
  pollGamepad = () => null,
  onMove = () => {},
  onInteract = () => {},
  onTransition = () => {},
  onPartnerInteract = () => {},
  onNearbyChange = () => {},
  onInteractionPrompt = () => {},
  getPeers = () => [],
  getSelfEmote = () => null,
  onPeerClick = () => {}
}) {
  const ctx = canvas.getContext('2d');
  const logicalW = map.cols * TILE_SIZE;
  const logicalH = map.rows * TILE_SIZE;
  let viewW, viewH, zoom, pixelRatio;
  let cameraX = 0;
  let cameraY = 0;
  const centerCamera = (position, viewport, size) => viewport >= size
    ? (size - viewport) / 2
    : Math.max(0, Math.min(size - viewport, position + TILE_SIZE / 2 - viewport / 2));
  function resize() {
    const rect = canvas.getBoundingClientRect();
    pixelRatio = window.devicePixelRatio || 1;
    const width = rect.width || logicalW;
    const height = rect.height || logicalH;
    zoom = Math.max(Math.min(width / logicalW, height / logicalH),
      Math.min(width / (8.8 * TILE_SIZE), height / ((map.indoor ? map.rows : 8) * TILE_SIZE)));
    viewW = width / zoom;
    viewH = height / zoom;
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    ctx.imageSmoothingEnabled = false;
  }
  resize();
  const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize);
  observer?.observe(canvas);
  window.addEventListener('resize', resize);

  const pal = MAP_PALETTES[map.theme] || MAP_PALETTES.verdant;
  const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const atlas = createAtlas();
  const ambience = createAmbience(map, pal, atlas);
  const landmarks = spriteImage(SHEETS.landmarks);
  let partner = dressed(LIFTLINGS[leadSpeciesId] || LIFTLINGS[getStarterSpeciesId(petIdx, petStage)], partnerAccessory);
  const walks = new Map();
  const rival = dressed(characterFor('rival', trainerStyle, trainerAccent, rivalArchetype), rivalAppearance);
  const trainer = dressed(characterFor('trainer', trainerStyle, trainerAccent), trainerAppearance);
  const sources = [landmarks, spriteImage(SHEETS.landmarkVariants), getLiftlingImage(partner.overworld || partner.portrait.src)].filter(Boolean);
  const npcs = new Map();
  for (const prop of map.props) {
    if (['rival', 'master', 'professor', 'captain', 'coach'].includes(prop.type)) {
      const npc = prop.type === 'rival' ? rival : characterFor(prop.type);
      npcs.set(prop, npc);
    }
  }
  let prepared = false;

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

  const trail = createFollowerTrail(map, startX, startY, startDir);
  const fState = trail.getState();
  const follower = {
    dir: fState.dir,
    x: fState.x,
    y: fState.y,
    renderX: fState.x * TILE_SIZE,
    renderY: fState.y * TILE_SIZE,
    fromX: fState.fromX,
    fromY: fState.fromY,
    hopUntil: 0,
    hopStart: 0
  };

  const STEP_MS = 145;
  let path = [];
  let pendingInteract = null;
  let targetTile = null;
  let heldDir = null;
  let touchDir = null;
  let gamepadDir = null;
  let tick = 0;
  let rafId = null;
  let destroyed = false;
  let paused = false;
  let lastFrameNow = 0;
  let animAccumMs = 0;
  let lastNearbyId = null;
  let lastPrompt = null;

  let reactionUntil = 0;
  let reaction = 0;
  let greetingUntil = 0;
  let conversationId = null;
  let departure = null;
  let recoveryUntil = 0;
  let coachVisit = null;

  function finishCoachVisit(target, dir) {
    coachVisit = null;
    map.coach.dir = dir;
    onInteract(target);
  }

  function faceInteraction(target) {
    if (target.id === map.coach?.id) {
      const approach = coachApproach(map.coach, player.x, player.y);
      if (approach) player.dir = approach.dir;
    } else {
      player.dir = directionBetween(player.x, player.y, target.x, target.y);
    }
  }

  function interactWith(target) {
    if (target.entrance) return;
    path = [];
    pendingInteract = targetTile = null;
    if (target.id === map.coach?.id) {
      const coach = map.coach;
      const meeting = coachMeeting(coach, player);
      if (!meeting) return;
      const { x, dir } = meeting;
      clearHeldControls();
      if (motion?.matches || x === coach.x) {
        coach.x = x;
        finishCoachVisit(target, dir);
      } else {
        coachVisit = { target, dir, fromX: coach.x, start: performance.now(), duration: Math.abs(x - coach.x) * 120 };
        coach.dir = x > coach.x ? 'right' : 'left';
        coach.x = x;
      }
      return;
    }
    greetingUntil = performance.now() + 970;
    conversationId = target.id;
    onInteract(target);
  }

  let repeatAfter = 0;
  let stride = 0;

  function facesPartner(dir) {
    const tile = getFacingTile(player.x, player.y, dir);
    return tile.x === follower.x && tile.y === follower.y;
  }

  function nearby() {
    const portal = getWorldTransition(map, player, 'confirm');
    if (portal) return portal;
    const target = getNearbyInteractable(map, player.x, player.y, player.dir);
    const facing = getFacingTile(player.x, player.y, player.dir);
    if (target && (target.faceOnly || getInteractableAt(map, facing.x, facing.y) === target)) return target;
    if (facesPartner(player.dir)) return { id: 'partner', action: 'partner', label: 'Pet' };
    return target;
  }

  function greetPartner() {
    path = [];
    pendingInteract = targetTile = heldDir = null;
    player.dir = directionBetween(player.x, player.y, follower.x, follower.y);
    follower.dir = trail.faceTile(player.x, player.y);
    const now = performance.now();
    follower.hopStart = now;
    follower.hopUntil = now + 460;
    reaction++;
    reactionUntil = now + 1400;
    const emotes = ['heart', 'sparkle', 'note'];
    const emote = emotes[(reaction - 1) % emotes.length];
    onMove(player.x, player.y, player.dir, false);
    onPartnerInteract({ speciesId: partner.id, x: follower.x, y: follower.y, dir: follower.dir, emote });
    emitNearby();
    return true;
  }

  function emitNearby() {
    const near = nearby();
    const id = near?.id || null;
    if (id !== lastNearbyId) {
      lastNearbyId = id;
      onNearbyChange(near);
    }
    return near;
  }

  function syncInteractionPrompt() {
    const prompt = player.moving || departure || coachVisit || isBlocked()
      ? null : getWorkoutInteractionPrompt(map, player);
    if (prompt === lastPrompt) return;
    lastPrompt = prompt;
    onInteractionPrompt(prompt);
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

    reactionUntil = 0;
    const nextF = trail.advance(prevX, prevY, nx, ny, dir);
    follower.dir = nextF.dir;
    follower.fromX = nextF.fromX;
    follower.fromY = nextF.fromY;
    follower.x = nextF.x;
    follower.y = nextF.y;

    if (motion?.matches) {
      player.renderX = nx * TILE_SIZE;
      player.renderY = ny * TILE_SIZE;
      player.moving = false;
      player.frame = 0;
      follower.renderX = follower.x * TILE_SIZE;
      follower.renderY = follower.y * TILE_SIZE;
      finishStep();
      return true;
    }

    player.moving = true;
    player.moveStart = performance.now();
    stride = stride === 1 ? 2 : 1;
    player.frame = stride;
    return true;
  }

  function finishStep() {
    const portal = getWorldTransition(map, player, 'step');
    if (portal && !isBlocked()) {
      depart(portal);
      return;
    }
    onMove(player.x, player.y, player.dir, true);
    emitNearby();
  }

  function depart(portal) {
    path = [];
    pendingInteract = targetTile = null;
    clearHeldControls();
    const effect = HUB_PORTAL_ROUTES[portal.id].effect || 'door';
    departure = { effect, start: performance.now(), duration: durationForTransition(effect), portal };
    onTransition(portal, { ...departure, origin: screenPosition() });
  }

  function screenPosition() {
    const rect = canvas.getBoundingClientRect();
    const x = centerCamera(player.renderX, viewW, logicalW);
    const y = centerCamera(player.renderY, viewH, logicalH);
    return {
      x: rect.left + (player.renderX + .5 * TILE_SIZE - x) * zoom,
      y: rect.top + (player.renderY + .67 * TILE_SIZE - y) * zoom
    };
  }

  function moveDir(dir) {
    if (isBlocked() || destroyed || coachVisit) return false;
    path = [];
    pendingInteract = null;
    targetTile = null;
    if (!player.moving && player.dir !== dir && facesPartner(dir)) {
      player.dir = dir;
      repeatAfter = performance.now() + 175;
      onMove(player.x, player.y, dir, false);
      emitNearby();
      return true;
    }
    if (dir === 'up') return startStep(0, -1, 'up');
    if (dir === 'down') return startStep(0, 1, 'down');
    if (dir === 'left') return startStep(-1, 0, 'left');
    if (dir === 'right') return startStep(1, 0, 'right');
    return false;
  }

  function interact() {
    if (isBlocked() || destroyed || coachVisit) return false;
    if (player.moving) return false;
    if (isCoachCounterCorner(map.coach, getFacingTile(player.x, player.y, player.dir))) return false;
    const near = nearby();
    if (!near || near.action === 'partner') return greetPartner();
    if (near.entrance) {
      return startStep(near.x - player.x, near.y - player.y, player.dir);
    }
    if (near.id !== map.coach?.id) player.dir = directionBetween(player.x, player.y, near.x, near.y);
    interactWith(near);
    return true;
  }

  function handleCanvasTap(ev) {
    if (getControlMode() !== 'tap' || isBlocked() || destroyed || coachVisit) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const tapX = (ev.clientX - rect.left) / zoom + cameraX;
    const tapY = (ev.clientY - rect.top) / zoom + cameraY;
    const gx = Math.floor(tapX / TILE_SIZE);
    const gy = Math.floor(tapY / TILE_SIZE);
    if (gx < 0 || gy < 0 || gx >= map.cols || gy >= map.rows) return;
    path = [];
    pendingInteract = targetTile = null;

    // Check if user tapped a peer Trainer in Grove Plaza
    const peers = getPeers() || [];
    const hitPeer = peers.find(p => Math.round(p.x) === gx && Math.round(p.y) === gy);
    if (hitPeer) {
      onPeerClick(hitPeer);
      return;
    }

    const partnerTop = follower.renderY - (player.y > follower.y ? 14 : 0);
    if ((gx !== player.x || gy !== player.y) && tapX >= follower.renderX && tapX < follower.renderX + TILE_SIZE
      && tapY >= partnerTop && tapY < partnerTop + TILE_SIZE && !getInteractableAt(map, gx, gy)) {
      if (player.moving) pendingInteract = { id: 'partner' };
      else greetPartner();
      return;
    }

    // Check if user tapped an interactable or a prop belonging to one
    let tappedInteract = getInteractableAt(map, gx, gy);
    if (!tappedInteract) {
      // The arch spans the two neighboring border trees.
      tappedInteract = map.interactables.find(it =>
        (it.id === 'plaza-gate' || it.id === 'camp-gate') && gy === it.y && Math.abs(gx - it.x) === 1);
    }
    if (!tappedInteract) {
      // Check Training Hall / Dojo multi-tile roof footprint
      const propHit = (map.props || []).find(p =>
        gx >= p.x && gx < p.x + (p.w || 1) && gy >= p.y && gy < p.y + (p.h || 1)
      );
      if (propHit && !propHit.door) {
        tappedInteract = (map.interactables || []).find(it =>
          !it.entrance && (it.id === propHit.id ||
          (propHit.type === 'dojo' && it.action === 'master') ||
          (propHit.type === 'boat' && (it.action === 'ferry' || it.action === 'return-camp')))
        ) || null;
      }
    }

    if (tappedInteract?.entrance) {
      const p = findPath(map, player.x, player.y, gx, gy);
      if (p?.length) {
        path = p;
        targetTile = { x: gx, y: gy };
        if (motion?.matches && !player.moving) flushInstantPath();
      } else if (!player.moving && getWorldTransition(map, player, 'step') === tappedInteract) {
        depart(tappedInteract);
      }
      return;
    }

    if (tappedInteract) {
      const alreadyAt = tappedInteract.id === map.coach?.id ? coachApproach(map.coach, player.x, player.y)
        : ['up', 'down', 'left', 'right'].some(dir => {
        const tile = getFacingTile(player.x, player.y, dir);
        return getInteractableAt(map, tile.x, tile.y) === tappedInteract;
      }) || (tappedInteract.triggerTiles || []).some(t => t.x === player.x && t.y === player.y);
      if (alreadyAt && !player.moving) {
        faceInteraction(tappedInteract);
        path = [];
        pendingInteract = null;
        targetTile = null;
        interactWith(tappedInteract);
        return;
      }
      const p = findApproachPath(map, player.x, player.y, tappedInteract);
      if (p) {
        path = p;
        pendingInteract = tappedInteract;
        targetTile = { x: tappedInteract.x, y: tappedInteract.y };
        if (motion?.matches && !player.moving) {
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
      if (motion?.matches && !player.moving) flushInstantPath();
    }
  }

  function flushInstantPath() {
    while (path.length && !destroyed && !isBlocked()) {
      const next = path.shift();
      const dir = directionBetween(player.x, player.y, next.x, next.y);
      if (!startStep(next.x - player.x, next.y - player.y, dir)) break;
    }
    targetTile = null;
    if (pendingInteract) {
      const target = pendingInteract;
      pendingInteract = null;
      faceInteraction(target);
      interactWith(target);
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
    if (isBlocked() || destroyed || ev.ctrlKey || ev.metaKey || ev.altKey || ev.target?.isContentEditable) return;
    const tag = ev.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    const dir = keyToDir(ev.key);
    if (dir) {
      ev.preventDefault();
      if (ev.repeat) return;
      if (tag === 'BUTTON' || tag === 'A') ev.target.blur();
      heldDir = dir;
      if (!player.moving) moveDir(dir);
      repeatAfter = Math.max(repeatAfter, performance.now() + 150);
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
    if (coachVisit) {
      if (now - coachVisit.start >= coachVisit.duration || motion?.matches) {
        finishCoachVisit(coachVisit.target, coachVisit.dir);
      }
      return;
    }
    if (player.moving) {
      const elapsed = Math.max(0, now - player.moveStart);
      const t = !motion?.matches ? Math.min(1, elapsed / STEP_MS) : 1;
      player.renderX = (player.moveFromX + (player.x - player.moveFromX) * t) * TILE_SIZE;
      player.renderY = (player.moveFromY + (player.y - player.moveFromY) * t) * TILE_SIZE;
      follower.renderX = (follower.fromX + (follower.x - follower.fromX) * t) * TILE_SIZE;
      follower.renderY = (follower.fromY + (follower.y - follower.fromY) * t) * TILE_SIZE;
      if (t >= 1) {
        player.moving = false;
        player.renderX = player.x * TILE_SIZE;
        player.renderY = player.y * TILE_SIZE;
        follower.renderX = follower.x * TILE_SIZE;
        follower.renderY = follower.y * TILE_SIZE;
        finishStep();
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
        if (target.id === 'partner') greetPartner();
        else {
          faceInteraction(target);
          interactWith(target);
        }
      } else if ((heldDir || touchDir || gamepadDir) && now >= repeatAfter) {
        moveDir(heldDir || touchDir || gamepadDir);
        repeatAfter = now + 145;
      } else {
        targetTile = null;
        player.frame = 0;
      }
    }
  }

  function draw(now) {
    // Intrinsic dimensions can be available before the PNG has decoded. Never
    // cache a transparent first frame while a sheet is still in flight.
    if (!prepared) {
      if (sources.some(image => !image.complete)) return;
      for (const sprite of [partner, trainer]) {
        for (const dir of Object.keys(sprite.facing)) {
          for (const step of [0, 1, 2]) actorFrame(atlas, sprite, dir, step);
        }
      }
      prepared = true;
    }
    const reduced = motion?.matches;
    const scale = zoom * pixelRatio;
    cameraX = Math.round(centerCamera(player.renderX, viewW, logicalW) * scale) / scale;
    cameraY = Math.round(centerCamera(player.renderY, viewH, logicalH) * scale) / scale;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = map.indoor ? '#221f2a' : pal.grassAlt;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, -cameraX * scale, -cameraY * scale);
    ctx.drawImage(terrainLayer(atlas, map), 0, 0);
    ambience(ctx, reduced ? 0 : tick, reduced);

    if (targetTile) {
      ctx.strokeStyle = '#fff19bc4';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse((targetTile.x + 0.5) * TILE_SIZE, (targetTile.y + 0.66) * TILE_SIZE, 16, 9, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    const bob = reduced ? 0 : -2 * (Math.floor(tick / 26) % 2);
    const timeSec = reduced ? 0 : now / 1000;
    const entities = [];
    const actor = (sprite, x, y, dir, frame = 0, offset = 0, anim = null) =>
      entities.push({ y, draw: () => drawActor(ctx, atlas, sprite, x, y, dir, reduced ? 0 : frame, offset, anim) });

    const near = nearby();
    for (const prop of map.props) {
      const y = prop.y * TILE_SIZE;
      const npc = npcs.get(prop);
      if (npc) {
        if (prop === map.coach) {
          const t = coachVisit ? Math.max(0, Math.min(1, (now - coachVisit.start) / coachVisit.duration)) : 1;
          const x = coachVisit ? coachVisit.fromX + (prop.x - coachVisit.fromX) * t : prop.x;
          actor(npc, x * TILE_SIZE, y, prop.dir, t < 1 ? 1 + Math.floor(t * 6) : 0);
        } else {
          const talking = prop.id === conversationId && now < greetingUntil;
          actor(npc, prop.x * TILE_SIZE, y, npcFacing(prop, player, talking));
        }
      } else if (prop.type.startsWith('gym-')) {
        entities.push({
          y: prop.type === 'gym-light' || prop.type === 'gym-exit-mat' ? -1 : y + ((prop.h || 1) - 1) * TILE_SIZE - 1,
          draw: () => drawInteriorProp(ctx, prop)
        });
      } else {
        entities.push({
          y: y + ((prop.h || 1) - 1) * TILE_SIZE - 1,
          draw: () => drawProp(ctx, atlas, prop, pal, reduced ? 0 : tick, clearedCount)
        });
      }
    }

    const peers = getPeers() || [];
    if (walks.size) {
      const present = new Set(peers.map(peer => peer.id));
      for (const id of walks.keys()) if (!present.has(id)) walks.delete(id);
    }
    for (const peer of peers) {
      const tx = Math.round(peer.x) * TILE_SIZE, ty = Math.round(peer.y) * TILE_SIZE;
      let walk = walks.get(peer.id);
      if (!walk || walk.tx !== tx || walk.ty !== ty) {
        const adjacent = walk && Math.abs(walk.tx - tx) + Math.abs(walk.ty - ty) === TILE_SIZE;
        walk = { tx, ty, fromX: adjacent ? walk.tx : tx, fromY: adjacent ? walk.ty : ty,
          start: adjacent ? now : now - STEP_MS, stride: walk?.stride === 1 ? 2 : 1 };
        walks.set(peer.id, walk);
      }
      const t = reduced ? 1 : Math.min(1, (now - walk.start) / STEP_MS);
      const x = walk.x = Math.round(walk.fromX + (tx - walk.fromX) * t);
      const y = walk.y = Math.round(walk.fromY + (ty - walk.fromY) * t);
      const frame = t < .76 ? walk.stride : 0;
      if (!walk.trainer || walk.look !== peer.appearance || walk.species !== peer.leadSpeciesId || walk.item !== peer.partnerAccessory) {
        const pet = Object.hasOwn(LIFTLINGS, peer.leadSpeciesId) ? LIFTLINGS[peer.leadSpeciesId] : LIFTLINGS.mossby;
        walk.look = peer.appearance;
        walk.species = peer.leadSpeciesId;
        walk.item = peer.partnerAccessory;
        walk.trainer = dressed(plazaTrainer(peer.palette), peer.appearance);
        walk.partner = dressed(pet, peer.partnerAccessory);
      }
      const side = peer.dir === 'left' || x < TILE_SIZE ? 1 : -1;
      actor(walk.partner, x + side * 39, y - 8, peer.dir, frame, frame ? 0 : bob);
      actor(walk.trainer, x, y, peer.dir, frame);
    }

    const moveElapsed = now - player.moveStart;
    const moveRatio = Math.min(1, Math.max(0, moveElapsed / STEP_MS));
    // Smoothly cycle LPC walk cols 1-8 across alternating steps (1-4 then 5-8).
    const humanStep = player.moving && moveRatio < .96
      ? 1 + (stride === 1 ? 0 : 4) + Math.min(3, Math.floor(moveRatio * 4))
      : 0;
    const petStep = player.moving && moveElapsed < STEP_MS * .76 ? player.frame : 0;
    const hopOffset = !reduced && now < follower.hopUntil
      ? -Math.round(Math.abs(Math.sin(((now - follower.hopStart) / 230) * Math.PI)) * 11)
      : 0;
    // Offset the feet inside the same tile when the taller trainer would hide the partner.
    const overlap = Math.max(0, (player.renderY - follower.renderY) / TILE_SIZE);
    const petY = follower.renderY - Math.round(overlap * 10);
    const progress = departure ? Math.min(1, (now - departure.start) / (departure.duration * .58)) : 0;
    const warp = departure?.effect === 'warp';
    const lift = warp && !reduced ? -Math.round(Math.sin(progress * Math.PI / 2) * 14) : 0;
    const drift = departure && !warp && !reduced ? Math.min(1, progress * 1.8) : 0;
    const exitVector = getFacingTile(0, 0, player.dir);
    const px = player.renderX + exitVector.x * drift * 10;
    const py = player.renderY + exitVector.y * drift * 10;
    const fx = follower.renderX + (player.renderX - follower.renderX) * drift * .68;
    const fy = petY + (player.renderY - petY) * drift * .68;
    if (departure && !warp) {
      entities.push({ y: departure.portal.y * TILE_SIZE - .5, draw: () => drawDeparture(ctx, departure, px, py, progress, reduced) });
    }
    actor(partner, fx, fy, drift ? player.dir : follower.dir, petStep, 0, {
      timeSec,
      moving: player.moving || drift > 0,
      reduced,
      hopOffset: hopOffset + lift,
      particles: true
    });
    actor(trainer, px, py, player.dir, drift ? Math.min(6, 1 + Math.floor(drift * 5)) : humanStep, lift);
    function drawIndoorPlaques() {
      for (const station of map.interactables) {
        if (station.entrance || !station.label) continue;
        const bottom = station.y * TILE_SIZE - 17;
        const center = (station.x + station.w / 2) * TILE_SIZE;
        drawPlaque(ctx, center, bottom,
          station.label, near?.id === station.id, logicalW);
      }
      if (near?.entrance && !departure) {
        drawPlaque(ctx, (near.x + 1.7) * TILE_SIZE, (near.y + .6) * TILE_SIZE, near.label, true, logicalW);
      }
    }
    entities.sort((a, b) => a.y - b.y);
    for (const item of entities) item.draw();

    for (const prop of map.props) {
      if (!prop.door && prop.id !== 'hub-gate') continue;
      const portal = getPortalEntranceAt(map, prop.door?.x ?? prop.x, prop.door?.y ?? prop.y);
      if (portal) drawPortalPlaque(ctx, prop, portal, near?.id === portal.id, logicalW);
    }
    if (departure && warp) {
      drawDeparture(ctx, departure, px, py + lift, progress, reduced);
      drawDeparture(ctx, departure, fx, fy + lift, progress, reduced);
    }
    if (now < recoveryUntil) {
      drawEmoteBubble(ctx, px, py, 'sparkle');
      drawEmoteBubble(ctx, fx, fy, 'sparkle');
    }

    // Show one contextual prompt, leaving the rest of the world unobscured.
    if (map.indoor === 'lobby') {
      drawIndoorPlaques();
    } else if (!map.indoor && near && !near.entrance && near.action !== 'partner' && !player.moving) {
      // Keep prompts away from both the player and their trailing partner.
      const crowded = [player, follower].some(a => Math.abs(a.x - near.x) <= 1 && a.y <= near.y && near.y - a.y <= 2);
      const side = near.y < 2 || (crowded && near.y >= map.rows - 2);
      const below = !side && crowded;
      const labelX = near.x + (side ? (near.x > map.cols / 2 ? -2 : 2) : 0);
      const labelY = (near.y + (side ? 1.2 : below ? 2 : 0)) * TILE_SIZE - (below || side ? 0 : 7);
      drawFloatingTag(ctx, labelX * TILE_SIZE, labelY, near.label, true);
    }
    for (const peer of peers) {
      const { x, y } = walks.get(peer.id);
      drawFloatingTag(ctx, x, y, peer.trainerName);
      if (peer.emote) drawEmoteBubble(ctx, x, y - 32, peer.emote);
    }
    if (now < reactionUntil) {
      const shift = follower.x === player.x && follower.y > player.y ? 40 : 0;
      const emotes = ['heart', 'sparkle', 'note'];
      drawEmoteBubble(ctx, follower.renderX + shift, petY + 4 + hopOffset, emotes[(reaction - 1) % emotes.length]);
    } else if (now < greetingUntil && now >= recoveryUntil) {
      drawEmoteBubble(ctx, player.renderX, player.renderY, 'alert');
    }
    const selfEmote = getSelfEmote();
    if (selfEmote) drawEmoteBubble(ctx, player.renderX, player.renderY, selfEmote);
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
    tick += Math.floor(animAccumMs / (1000 / 60));
    animAccumMs %= 1000 / 60;
    const nextDir = pollGamepad();
    if (nextDir && nextDir !== gamepadDir && !isBlocked()) moveDir(nextDir);
    gamepadDir = nextDir;
    if (destroyed) return;
    update(now);
    if (destroyed) return;
    draw(now);
    if (map.indoor === 'gym') syncInteractionPrompt();
    rafId = requestAnimationFrame(loop);
  }

  function pause() {
    paused = true;
    heldDir = touchDir = gamepadDir = null;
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

  const unsubscribeDoll = onDollLoad(() => {
    if (!destroyed && !paused) draw(performance.now());
  });
  const unsubscribeLiftling = onLiftlingLoad(() => {
    if (!destroyed && !paused) draw(performance.now());
  });
  canvas.addEventListener('click', handleCanvasTap);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', clearHeldControls);
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('pageshow', onPageShow);

  emitNearby();
  draw(performance.now());
  if (!(typeof document !== 'undefined' && document.hidden)) {
    rafId = requestAnimationFrame(loop);
  }

  function setPartner({ speciesId, accessory } = {}) {
    const base = (speciesId && LIFTLINGS[speciesId]) ? LIFTLINGS[speciesId] : partner;
    partner = dressed(base, accessory ?? partner.look);
    getLiftlingImage(partner.overworld || partner.portrait.src);
    if (!destroyed && !paused) draw(performance.now());
  }

  function clearHeldControls() {
    heldDir = touchDir = gamepadDir = null;
  }

  return {
    moveDir,
    cancelNavigation() {
      path = [];
      pendingInteract = targetTile = null;
      clearHeldControls();
    },
    setTouchDirection(dir) {
      if (dir && dir !== touchDir) {
        moveDir(dir);
        repeatAfter = performance.now() + STEP_MS;
      }
      touchDir = dir;
    },
    interact,
    pause,
    resume,
    setPartner,
    isEntering: () => Boolean(coachVisit) || (player.moving && Boolean(getWorldTransition(map, player, 'step'))),
    screenPosition,
    celebrateRecovery() {
      recoveryUntil = performance.now() + 950;
    },
    triggerPartnerEmote: () => (!destroyed && !paused ? greetPartner() : false),
    getPosition: () => ({ x: player.x, y: player.y, dir: player.dir }),
    getNearby: nearby,
    getFollower: () => ({ x: follower.x, y: follower.y, dir: follower.dir, id: partner.id }),
    destroy() {
      destroyed = true;
      paused = true;
      if (rafId != null) cancelAnimationFrame(rafId);
      rafId = null;
      unsubscribeDoll();
      unsubscribeLiftling();
      observer?.disconnect();
      window.removeEventListener('resize', resize);
      canvas.removeEventListener('click', handleCanvasTap);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearHeldControls);
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pageshow', onPageShow);
    }
  };
}
