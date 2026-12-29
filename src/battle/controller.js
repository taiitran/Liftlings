// Pure, deterministic battle HUD controller & keyboard/virtual-pad state machine.
// Zero DOM dependencies — tested directly in tests/battle-phase6e.test.js.

export const ROOT_MENU_ITEMS = [
  { id: 'fight', label: 'Fight' },
  { id: 'pack', label: 'Pack' },
  { id: 'party', label: 'Party' },
  { id: 'retreat', label: 'Retreat' }
];

export const PACK_ITEMS = ['cloverDew', 'warmTea', 'groveTreat'];

export function mapBattleKeyToInput(key) {
  switch (String(key || '')) {
    case 'ArrowUp':
    case 'w':
    case 'W':
      return 'up';
    case 'ArrowDown':
    case 's':
    case 'S':
      return 'down';
    case 'ArrowLeft':
    case 'a':
    case 'A':
      return 'left';
    case 'ArrowRight':
    case 'd':
    case 'D':
      return 'right';
    case 'Enter':
    case ' ':
    case 'Spacebar':
    case 'z':
    case 'Z':
      return 'confirm';
    case 'Escape':
    case 'x':
    case 'X':
    case 'b':
    case 'B':
      return 'cancel';
    case 'm':
    case 'M':
      return 'menu';
    default:
      return null;
  }
}

/**
 * Compute next cursor index inside a 2-column grid (2×2 root menu / moves, or pack/party list).
 */
export function moveGridCursor(current, dir, count, cols = 2) {
  if (count <= 0) return 0;
  const idx = Math.max(0, Math.min(count - 1, current));
  if (cols <= 1) {
    if (dir === 'up' || dir === 'left') return (idx - 1 + count) % count;
    if (dir === 'down' || dir === 'right') return (idx + 1) % count;
    return idx;
  }
  const row = Math.floor(idx / cols);
  const col = idx % cols;
  if (dir === 'left') {
    const next = col > 0 ? idx - 1 : Math.min(count - 1, row * cols + (cols - 1));
    return next;
  }
  if (dir === 'right') {
    const next = col + 1 < cols && idx + 1 < count ? idx + 1 : row * cols;
    return next;
  }
  if (dir === 'up') {
    const next = idx - cols;
    if (next >= 0) return next;
    const lastRow = Math.floor((count - 1) / cols);
    return Math.min(count - 1, lastRow * cols + col);
  }
  if (dir === 'down') {
    const next = idx + cols;
    if (next < count) return next;
    return Math.min(count - 1, col);
  }
  return idx;
}

/**
 * Parse a battle log line batch into a lightweight animation plan.
 * Returns { playerLunge, enemyLunge, playerHit, enemyHit, element, targetSide }.
 */
export function classifyTurnEvents(logs, playerName, enemyName, moveType = 'Neutral') {
  const joined = (logs || []).join(' ');
  const pUsed = logs?.find(l => l.startsWith(`${playerName} used `));
  const eUsed = logs?.find(l => l.startsWith(`${enemyName} used `));
  const pTook = logs?.find(l => l.includes(`${playerName} took `) && l.includes('damage'));
  const eTook = logs?.find(l => l.includes(`${enemyName} took `) && l.includes('damage'));
  return {
    playerAttacked: !!pUsed,
    enemyAttacked: !!eUsed,
    playerHit: !!pTook,
    enemyHit: !!eTook,
    playerFainted: joined.includes(`${playerName} fainted!`),
    enemyFainted: joined.includes(`${enemyName} fainted!`),
    element: moveType || 'Neutral'
  };
}

export function createTurnSequencer(events = [], preSnapshot = {}, { reducedMotion = false } = {}) {
  const steps = [];
  for (const ev of events || []) {
    if (ev.type === 'move') {
      // 1) Announce "<Attacker> used <Move>!" (readable beat ~500ms)
      steps.push({
        kind: 'announce',
        event: ev,
        message: ev.announceLog,
        durationMs: reducedMotion ? 220 : 500,
        targetPlayerHp: null,
        targetEnemyHp: null
      });
      // 2) Play ONLY this attacker's lunge + elemental FX + target hit-flash + drain ONLY target HP (~450ms)
      if (ev.didHit || ev.recoilTaken || ev.category !== 'Status') {
        steps.push({
          kind: 'animate',
          event: ev,
          message: ev.announceLog,
          durationMs: reducedMotion ? 220 : 480,
          targetPlayerHp: ev.playerHpAfter,
          targetEnemyHp: ev.enemyHpAfter
        });
      }
      // 3) Show damage/effectiveness message (~650ms beat)
      const resLines = (ev.resultLogs || []).filter(l => !l.includes('fainted!'));
      const faintLines = (ev.resultLogs || []).filter(l => l.includes('fainted!'));
      for (const line of resLines) {
        steps.push({
          kind: 'result',
          event: ev,
          message: line,
          durationMs: reducedMotion ? 260 : 650,
          targetPlayerHp: ev.playerHpAfter,
          targetEnemyHp: ev.enemyHpAfter
        });
      }
      // 4) Faint step immediately if target or attacker hit 0 HP
      if (ev.targetFainted || ev.actorFainted) {
        steps.push({
          kind: 'faint',
          event: ev,
          faintSide: ev.targetFainted ? ev.targetSide : ev.actorSide,
          message: faintLines[0] || `${ev.targetFainted ? ev.targetName : ev.actorName} fainted!`,
          durationMs: reducedMotion ? 240 : 620,
          targetPlayerHp: ev.playerHpAfter,
          targetEnemyHp: ev.enemyHpAfter
        });
      }
    } else if (ev.type === 'switch') {
      if (ev.switchKind === 'voluntary') {
        steps.push({
          kind: 'switch-recall',
          event: ev,
          message: ev.announceLog,
          durationMs: reducedMotion ? 160 : 320,
          targetPlayerHp: null,
          targetEnemyHp: null
        });
      }
      steps.push({
        kind: 'switch-sendout',
        side: 'player',
        event: ev,
        message: ev.sendOutLog || ev.announceLog,
        durationMs: reducedMotion ? 180 : 360,
        targetPlayerHp: ev.playerHpAfter,
        targetEnemyHp: ev.enemyHpAfter
      });
    } else if (ev.type === 'enemy-sendout') {
      steps.push({
        kind: 'switch-sendout',
        side: 'enemy',
        event: ev,
        message: ev.announceLog,
        durationMs: reducedMotion ? 180 : 380,
        targetPlayerHp: ev.playerHpAfter,
        targetEnemyHp: ev.enemyHpAfter
      });
    } else if (ev.type === 'befriend') {
      // 1) Parabolic Treat toss from player to wild Liftling
      steps.push({
        kind: 'befriend-toss',
        event: ev,
        message: ev.announceLog,
        durationMs: reducedMotion ? 220 : 520,
        targetPlayerHp: null,
        targetEnemyHp: null
      });
      // 2) Anticipation / wiggle beats (2-3 beats; 1 gentle beat under reduced-motion)
      const beats = reducedMotion ? 1 : Math.max(2, Math.min(3, ev.wiggles || 2));
      for (let b = 0; b < beats; b++) {
        steps.push({
          kind: 'befriend-suspense',
          beatIndex: b,
          beatTotal: beats,
          event: ev,
          message: b === 0 ? `${ev.targetName} sniffed the Treat...` : `...`,
          durationMs: reducedMotion ? 260 : 430,
          targetPlayerHp: null,
          targetEnemyHp: null
        });
      }
      // 3) Success (hearts + stars + shrink into Roster) OR Fail (shake-off)
      steps.push({
        kind: ev.success ? 'befriend-success' : 'befriend-fail',
        event: ev,
        message: ev.resultLogs?.[0] || (ev.success ? `${ev.targetName} joined your Roster!` : `${ev.targetName} stayed wild!`),
        durationMs: reducedMotion ? 300 : (ev.success ? 780 : 580),
        targetPlayerHp: ev.playerHpAfter,
        targetEnemyHp: ev.enemyHpAfter
      });
    } else if (ev.type === 'retreat') {
      steps.push({
        kind: 'retreat',
        event: ev,
        message: ev.announceLog,
        durationMs: reducedMotion ? 200 : 420,
        targetPlayerHp: null,
        targetEnemyHp: null
      });
    } else if (ev.type === 'item' || ev.type === 'status' || ev.type === 'outcome') {
      steps.push({
        kind: ev.type,
        event: ev,
        message: ev.announceLog,
        durationMs: reducedMotion ? 220 : (ev.type === 'outcome' ? 700 : 580),
        targetPlayerHp: ev.playerHpAfter,
        targetEnemyHp: ev.enemyHpAfter
      });
      for (const line of ev.resultLogs || []) {
        steps.push({
          kind: line.includes('fainted!') ? 'faint' : 'result',
          event: ev,
          faintSide: line.includes('fainted!') ? ev.targetSide : null,
          message: line,
          durationMs: reducedMotion ? 240 : 620,
          targetPlayerHp: ev.playerHpAfter,
          targetEnemyHp: ev.enemyHpAfter
        });
      }
    }
  }

  let idx = 0;
  let elapsedMs = 0;
  let playerHpGoal = preSnapshot.playerHpAfter ?? null;
  let enemyHpGoal = preSnapshot.enemyHpAfter ?? null;

  function applyStepGoals() {
    const cur = steps[idx];
    if (!cur) return;
    if (cur.targetPlayerHp != null) playerHpGoal = cur.targetPlayerHp;
    if (cur.targetEnemyHp != null) enemyHpGoal = cur.targetEnemyHp;
  }
  applyStepGoals();

  function current() {
    if (idx >= steps.length) return null;
    const step = steps[idx];
    return {
      ...step,
      index: idx,
      total: steps.length,
      elapsedMs,
      progress: step.durationMs > 0 ? Math.min(1, elapsedMs / step.durationMs) : 1,
      playerHpGoal,
      enemyHpGoal
    };
  }

  function advance() {
    if (idx >= steps.length) return { done: true, step: null };
    idx++;
    elapsedMs = 0;
    applyStepGoals();
    return { done: idx >= steps.length, step: current() };
  }

  function tick(dtMs) {
    if (idx >= steps.length) return { done: true, changed: false, step: null };
    elapsedMs += Math.max(0, Number(dtMs) || 0);
    if (elapsedMs >= steps[idx].durationMs) {
      const res = advance();
      return { done: res.done, changed: true, step: res.step };
    }
    return { done: false, changed: false, step: current() };
  }

  return {
    current,
    advance,
    tick,
    isDone: () => idx >= steps.length,
    getTotalSteps: () => steps.length,
    getDisplayHpGoals: () => ({ playerHpGoal, enemyHpGoal })
  };
}

/**
 * Strictly single-fire faint lifecycle tracker per active battler slot.
 * States: 'alive' -> 'fainting' -> 'fainted'
 * Once triggered for a unit, NO duplicate tick, tap, message, or outcome transition
 * can ever replay the faint animation or pop the sprite back onto the platform.
 */
export function createFaintTracker({
  reducedMotion = false,
  delayMs = 135,
  durationMs = 420,
  sinkPx = 64
} = {}) {
  const actualDelay = reducedMotion ? Math.min(80, delayMs) : delayMs;
  const actualDuration = reducedMotion ? Math.min(260, durationMs) : durationMs;

  const makeEntry = (uid = null) => ({
    unitUid: uid,
    state: 'alive', // 'alive' | 'fainting' | 'fainted'
    progress: 0,
    delayRemainingMs: 0,
    triggerCount: 0
  });

  const slots = {
    player: makeEntry(null),
    enemy: makeEntry(null)
  };

  function resetUnit(side, unitUid, { force = false } = {}) {
    const cur = slots[side];
    if (!cur) return;
    // Never reset if the exact same unit is still on the field (unless force=true for explicit switch/send-out)
    if (!force && unitUid != null && cur.unitUid === unitUid) return;
    slots[side] = makeEntry(unitUid);
  }

  function trigger(side) {
    const entry = slots[side];
    if (!entry || entry.state !== 'alive') return false;
    entry.state = 'fainting';
    entry.progress = 0;
    entry.delayRemainingMs = actualDelay;
    entry.triggerCount += 1;
    return true;
  }

  function tick(side, dtMs) {
    const entry = slots[side];
    if (!entry || entry.state !== 'fainting') return false;
    let rem = Math.max(0, Number(dtMs) || 0);
    if (entry.delayRemainingMs > 0) {
      const used = Math.min(rem, entry.delayRemainingMs);
      entry.delayRemainingMs -= used;
      rem -= used;
    }
    if (rem > 0 && entry.delayRemainingMs <= 0) {
      entry.progress = Math.min(1, entry.progress + rem / Math.max(1, actualDuration));
      if (entry.progress >= 1) {
        entry.state = 'fainted';
        entry.progress = 1;
      }
      return true;
    }
    return false;
  }

  function getRenderState(side) {
    const entry = slots[side];
    if (!entry || entry.state === 'alive') {
      return { state: 'alive', progress: 0, visible: true, alpha: 1, faintY: 0, shadowScale: 1, triggerCount: entry?.triggerCount || 0 };
    }
    if (entry.state === 'fainted') {
      return { state: 'fainted', progress: 1, visible: false, alpha: 0, faintY: sinkPx, shadowScale: 0, triggerCount: entry.triggerCount };
    }
    if (entry.delayRemainingMs > 0) {
      return { state: 'fainting', progress: 0, visible: true, alpha: 1, faintY: 0, shadowScale: 1, triggerCount: entry.triggerCount };
    }
    const p = Math.max(0, Math.min(1, entry.progress));
    const eased = p * p; // smooth ease-in sink
    return {
      state: 'fainting',
      progress: p,
      visible: p < 1,
      alpha: Math.max(0, 1 - p),
      faintY: reducedMotion ? 0 : Math.round(eased * sinkPx),
      shadowScale: Math.max(0, 1 - eased),
      triggerCount: entry.triggerCount
    };
  }

  return {
    resetUnit,
    trigger,
    tick,
    tickAll: dtMs => {
      const p = tick('player', dtMs);
      const e = tick('enemy', dtMs);
      return p || e;
    },
    getState: side => slots[side]?.state || 'alive',
    getProgress: side => slots[side]?.progress || 0,
    getTriggerCount: side => slots[side]?.triggerCount || 0,
    getRenderState
  };
}

/**
 * Pure UI state machine wrapping the battle turn engine.
 * Transitions:
 *   intro -> command <-> moves | party | pack
 *   moves/party/pack -> animating (HP drain + attack sequence) -> command | party (forced switch) | outcome
 */
export function createBattleUIController({
  initialPhase = 'intro',
  initialMessages = [],
  reducedMotion = false
} = {}) {
  let phase = initialPhase; // 'intro' | 'command' | 'moves' | 'party' | 'pack' | 'animating' | 'outcome'
  let cursor = 0;
  let lastRootCursor = 0;
  let msgQueue = initialMessages.slice();
  let currentMsg = msgQueue.shift() || '';
  let shownChars = reducedMotion ? currentMsg.length : 0;
  let afterQueuePhase = 'command';
  let forcedSwitch = false;
  let menuOverlayOpen = false;
  const charRate = reducedMotion ? 10000 : 52; // chars / sec

  function getMsg() {
    return currentMsg;
  }

  function isTyping() {
    return shownChars < currentMsg.length;
  }

  function setMessage(text, { instant = reducedMotion } = {}) {
    currentMsg = String(text || '');
    shownChars = instant ? currentMsg.length : 0;
    msgQueue = [];
  }

  function queueMessages(lines, nextPhase = 'command', { isForcedSwitch = false } = {}) {
    forcedSwitch = !!isForcedSwitch;
    afterQueuePhase = nextPhase;
    const clean = (lines || []).map(l => String(l || '').trim()).filter(Boolean);
    if (!clean.length) {
      phase = nextPhase;
      cursor = 0;
      return getSnapshot();
    }
    msgQueue = clean;
    currentMsg = msgQueue.shift();
    shownChars = reducedMotion ? currentMsg.length : 0;
    if (phase === 'intro' || phase === 'animating') {
      // stay until queue drained
    } else {
      phase = 'animating';
    }
    return getSnapshot();
  }

  function tickTypewriter(dtSec) {
    if (!currentMsg || shownChars >= currentMsg.length) return false;
    shownChars = Math.min(currentMsg.length, shownChars + Math.max(0, dtSec) * charRate);
    return true;
  }

  function finishTypingOrAdvance() {
    if (phase !== 'intro' && phase !== 'animating') return { advanced: false, completed: false };
    if (isTyping()) {
      shownChars = currentMsg.length;
      return { advanced: false, completed: false, finishedTyping: true };
    }
    if (msgQueue.length > 0) {
      currentMsg = msgQueue.shift();
      shownChars = reducedMotion ? currentMsg.length : 0;
      return { advanced: true, completed: false };
    }
    phase = forcedSwitch ? 'party' : afterQueuePhase;
    cursor = phase === 'command' ? lastRootCursor : 0;
    return { advanced: true, completed: true, nextPhase: phase };
  }

  function setPhase(next, { resetCursor = true } = {}) {
    if (phase === 'command' && next !== 'command') lastRootCursor = cursor;
    phase = next;
    if (resetCursor) {
      cursor = next === 'command' ? lastRootCursor : 0;
    }
    return getSnapshot();
  }

  function navigate(dir, itemCount = 4, cols = 2) {
    if (phase === 'command') {
      cursor = moveGridCursor(cursor, dir, 4, 2);
      lastRootCursor = cursor;
    } else if (phase === 'moves') {
      cursor = moveGridCursor(cursor, dir, itemCount, 2);
    } else if (phase === 'pack') {
      cursor = moveGridCursor(cursor, dir, itemCount, 1);
    } else if (phase === 'party') {
      cursor = moveGridCursor(cursor, dir, itemCount, cols);
    }
    return cursor;
  }

  function back() {
    if (menuOverlayOpen) {
      menuOverlayOpen = false;
      return { handled: true, action: 'close-menu' };
    }
    if (phase === 'moves' || phase === 'pack' || (phase === 'party' && !forcedSwitch)) {
      phase = 'command';
      cursor = lastRootCursor;
      return { handled: true, action: 'root' };
    }
    if (phase === 'intro' || phase === 'animating') {
      return { handled: true, action: 'advance', result: finishTypingOrAdvance() };
    }
    return { handled: false };
  }

  function toggleMenuOverlay() {
    menuOverlayOpen = !menuOverlayOpen;
    return menuOverlayOpen;
  }

  function getSnapshot() {
    return {
      phase,
      cursor,
      currentMsg,
      visibleMsg: currentMsg.slice(0, Math.floor(shownChars)),
      isTyping: isTyping(),
      hasMoreMessages: msgQueue.length > 0,
      forcedSwitch,
      menuOverlayOpen
    };
  }

  return {
    getSnapshot,
    getMsg,
    isTyping,
    setMessage,
    queueMessages,
    tickTypewriter,
    finishTypingOrAdvance,
    setPhase,
    navigate,
    back,
    toggleMenuOverlay,
    setCursor: i => { cursor = Math.max(0, i); if (phase === 'command') lastRootCursor = cursor; return cursor; },
    setForcedSwitch: v => { forcedSwitch = !!v; }
  };
}
