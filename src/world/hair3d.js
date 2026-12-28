// Original 3D volumetric pixel-art hair generator for Liftlings (64x64 grid).
// Uses true spherical crown lighting, organic domed tops (no flat >5px bars),
// directional strand clustering, root/part grooves, curved highlight halos,
// and deep nape shadows. Uses ONLY hair keys (1..9) and outline (#), plus
// accColors (A..F) exclusively for hair ties & ribbons — zero swatch bleed.

const INK = '#261119';

function makeGrid() {
  return new Uint8Array(64 * 64); // 0=empty, 1=hair, 2=partGroove, 3=frontLock, 4=tie
}

function set(g, x, y, v = 1) {
  x = Math.round(x);
  y = Math.round(y);
  if (x >= 0 && x < 64 && y >= 0 && y < 64) g[y * 64 + x] = v;
}

function ellipse(g, cx, cy, rx, ry, v = 1) {
  const x0 = Math.floor(cx - rx - 1), x1 = Math.ceil(cx + rx + 1);
  const y0 = Math.floor(cy - ry - 1), y1 = Math.ceil(cy + ry + 1);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = (x - cx) / rx, dy = (y - cy) / ry;
      if (dx * dx + dy * dy <= 1.0) set(g, x, y, v);
    }
  }
}

// Capsule / tapered strand sweeping from (x0,y0) to (x1,y1) with optional curve bend.
function strand(g, x0, y0, cx, cy, x1, y1, r0, r1, v = 1) {
  const steps = Math.max(24, Math.ceil((Math.hypot(cx - x0, cy - y0) + Math.hypot(x1 - cx, y1 - cy)) * 2.5));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    const x = u * u * x0 + 2 * u * t * cx + t * t * x1;
    const y = u * u * y0 + 2 * u * t * cy + t * t * y1;
    const r = r0 + (r1 - r0) * t;
    ellipse(g, x, y, Math.max(0.65, r), Math.max(0.65, r), v);
  }
}

// Draw crisp organic triangle/tuft spike pointing to (tipX, tipY).
function spike(g, bx, by, w, tipX, tipY, v = 1) {
  const steps = Math.max(12, Math.ceil(Math.hypot(tipX - bx, tipY - by) * 2.2));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = bx + (tipX - bx) * t;
    const y = by + (tipY - by) * t;
    const r = w * (1 - t * 0.92);
    ellipse(g, x, y, Math.max(0.55, r), Math.max(0.55, r * 0.85), v);
  }
}

function clearRect(g, x0, y0, x1, y1) {
  for (let y = Math.max(0, y0); y <= Math.min(63, y1); y++) {
    for (let x = Math.max(0, x0); x <= Math.min(63, x1); x++) {
      g[y * 64 + x] = 0;
    }
  }
}

function hasNeighbor(g, x, y) {
  return (x > 0 && g[y * 64 + x - 1] > 0) ||
    (x < 63 && g[y * 64 + x + 1] > 0) ||
    (y > 0 && g[(y - 1) * 64 + x] > 0) ||
    (y < 63 && g[(y + 1) * 64 + x] > 0);
}

// Break any accidental horizontal flat top bar > 4px by rounding outer corners.
function roundCrownTop(g) {
  let topY = -1;
  let xs = [];
  for (let y = 0; y < 22; y++) {
    xs = [];
    for (let x = 0; x < 64; x++) if (g[y * 64 + x] > 0) xs.push(x);
    if (xs.length) { topY = y; break; }
  }
  if (topY < 0 || xs.length <= 4) return;
  const mid = (xs[0] + xs[xs.length - 1]) / 2;
  if (xs.length > 5 && topY > 2) {
    const half = Math.min(2, Math.floor((xs.length - 3) / 2));
    for (let x = Math.round(mid - half); x <= Math.round(mid + half); x++) {
      if (x >= xs[0] + 1 && x <= xs[xs.length - 1] - 1) set(g, x, topY - 1, 1);
    }
    if (xs.length > 8) {
      set(g, xs[0], topY, 0);
      set(g, xs[xs.length - 1], topY, 0);
    }
  } else {
    set(g, xs[0], topY, 0);
    set(g, xs[xs.length - 1], topY, 0);
  }
}

// True 3D spherical hair shader matching Liftlings' warm clustered pixel standard.
function renderShadedHair(pen, colors, accColors, g, options = {}) {
  const {
    cx = 31.5, cy = 19, rx = 13.5, ry = 12.5,
    partX = null, partY0 = 8, partY1 = 19,
    waveFreq = 0.55, waveAmp = 0.45,
    bandY = 14.5, bandArc = 0.045,
    tieColor = true,
    clip = null
  } = options;

  const isClipped = (x, y) => (clip ? clip(x, y) : false);

  // 1px warm #261119 outer contour wrapping only non-clipped hair pixels.
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      if (isClipped(x, y)) continue;
      if (g[y * 64 + x] > 0) continue;
      if (!hasNeighbor(g, x, y)) continue;
      const nOk = (x > 0 && g[y * 64 + x - 1] > 0 && !isClipped(x - 1, y)) ||
        (x < 63 && g[y * 64 + x + 1] > 0 && !isClipped(x + 1, y)) ||
        (y > 0 && g[(y - 1) * 64 + x] > 0 && !isClipped(x, y - 1)) ||
        (y < 63 && g[(y + 1) * 64 + x] > 0 && !isClipped(x, y + 1));
      if (nOk) pen.box(x, y, 1, 1, INK);
    }
  }

  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      if (isClipped(x, y)) continue;
      const v = g[y * 64 + x];
      if (!v) continue;

      if (v === 4 && tieColor) {
        const shade = (x + y) % 3 === 0 ? accColors.f : y % 2 === 0 ? accColors.d : accColors.b;
        pen.box(x, y, 1, 1, shade);
        continue;
      }

      const edgeUp = y === 0 || g[(y - 1) * 64 + x] === 0;
      const edgeDown = y === 63 || g[(y + 1) * 64 + x] === 0;
      const edgeL = x === 0 || g[y * 64 + x - 1] === 0;
      const edgeR = x === 63 || g[y * 64 + x + 1] === 0;

      const nx = (x - cx) / rx;
      const ny = (y - cy) / ry;
      const nzSq = Math.max(0, 1 - nx * nx * 0.72 - ny * ny * 0.65);
      const nz = Math.sqrt(nzSq);

      // Rich 3D spherical lighting matching 01_target_3d_hair_long_waves.png depth
      let tone = 0.54 * nz - 0.30 * ny - 0.14 * nx + 0.30;

      // Smooth clustered strand waves radiating from crown
      const ang = Math.atan2(y - (cy - 4), x - cx);
      const streak = Math.sin(ang * (waveFreq * 11) + y * 0.22) * 0.5 +
        Math.sin((x + Math.sin(y * 0.35) * 1.4) * waveFreq) * 0.5;
      tone += streak * waveAmp * 0.18;

      // Tight glossy curved highlight halo wrapping across upper crown
      const haloY = bandY + bandArc * (x - cx) * (x - cx);
      const haloDist = Math.abs(y - haloY);
      if (haloDist < 2.1 && Math.abs(nx) < 0.84 && y < 22) {
        const strandBreak = Math.sin(x * 0.9 + y * 0.38);
        if (strandBreak > -0.35) {
          tone += (1 - haloDist / 2.1) * 0.38;
        }
      }

      // Secondary softer sheen across cascading long locks
      if (y >= 26 && y <= 46) {
        const lockWave = Math.sin((y - 26) * 0.38) * 0.5 + 0.5;
        const lockCol = Math.cos((x - cx) * 0.72 + Math.sin(y * 0.24));
        if (lockWave > 0.52 && lockCol > 0.12) tone += 0.20;
      }

      // Deep root / part groove shadow
      if (partX != null && y >= partY0 && y <= partY1) {
        const px = partX + Math.sin((y - partY0) * 0.28) * 0.7;
        const dPart = Math.abs(x - px);
        if (dPart < 0.9) tone -= 0.45;
        else if (dPart < 1.9) tone -= 0.18;
      }
      if (v === 2) tone -= 0.28;
      if (v === 3) tone += 0.08;

      // Grounding underside & nape shadow
      if (edgeDown && y >= 18) tone -= 0.30;
      if (edgeUp && y < 14) tone += 0.06;
      if (y >= 28 && y <= 34 && Math.abs(x - cx) < 9) tone -= 0.18;
      if (edgeL && x < cx) tone += 0.06;
      if (edgeR && x > cx) tone -= 0.14;
      if (y >= 20 && (Math.abs((x - cx) % 4) < 0.5) && !edgeUp) tone -= 0.10;

      const idx = Math.max(1, Math.min(8, Math.round(1 + Math.max(0, Math.min(1, tone)) * 7)));
      pen.box(x, y, 1, 1, colors[idx]);
    }
  }
}

function protectEyes(g, view) {
  if (view === 0) {
    // Keep both eye interiors & outer sclera edges cleanly open under every hairstyle!
    clearRect(g, 23, 22, 29, 28);
    clearRect(g, 34, 22, 40, 28);
    clearRect(g, 24, 21, 28, 21);
    clearRect(g, 35, 21, 39, 21);
    // Keep cheeks, nose & mouth cleanly open
    clearRect(g, 24, 28, 39, 33);
  } else if (view === 1) {
    clearRect(g, 19, 22, 28, 33);
    clearRect(g, 20, 21, 27, 21);
    clearRect(g, 16, 22, 19, 34);
  }
}

function frontBangs(g, style) {
  ellipse(g, 31.5, 16.5, 10.2, 4.2, 1);
  if (style === 'center') {
    spike(g, 31.5, 16, 2.2, 31.5, 23.5, 3);
    spike(g, 25.5, 17, 2.4, 23.5, 21.5, 3);
    spike(g, 37.5, 17, 2.4, 39.5, 21.5, 3);
    spike(g, 29, 17, 1.5, 29.8, 21.5, 2);
    spike(g, 34, 17, 1.5, 33.2, 21.5, 2);
  } else if (style === 'soft') {
    spike(g, 29.5, 16, 2.6, 30.8, 22.8, 3);
    spike(g, 33.8, 16, 2.2, 33.2, 21.8, 3);
    spike(g, 24.5, 17, 2.2, 22.8, 22.0, 3);
    spike(g, 38.5, 17, 2.2, 40.5, 21.6, 3);
  } else if (style === 'sideSwept') {
    strand(g, 24, 16, 29, 18, 34, 20, 2.5, 1.2, 3);
    spike(g, 31.5, 17, 2.0, 32.8, 22.6, 3);
    spike(g, 25, 17, 2.0, 22.8, 21.2, 3);
    spike(g, 38, 17, 2.0, 40.2, 20.6, 3);
  } else if (style === 'spiky') {
    spike(g, 31.5, 16, 2.2, 30.2, 23.4, 3);
    spike(g, 34.5, 16, 1.8, 33.2, 21.4, 3);
    spike(g, 27.5, 16, 1.9, 25.0, 20.6, 3);
    spike(g, 24.0, 17, 1.8, 21.8, 21.4, 3);
    spike(g, 38.5, 17, 1.9, 41.2, 21.2, 3);
  } else if (style === 'sleek') {
    spike(g, 31.5, 16, 2.0, 31.5, 20.8, 3);
    spike(g, 24.5, 17, 1.9, 22.5, 21.4, 3);
    spike(g, 38.5, 17, 1.9, 40.5, 21.4, 3);
  } else if (style === 'crop') {
    ellipse(g, 31.5, 17.5, 10.0, 2.5, 1);
    clearRect(g, 23, 20, 40, 22);
  }
}

function buildSilhouette(cut, view, sway, covered) {
  const g = makeGrid();
  const s = sway ? 1 : 0;

  // ---------- 1) LONG WAVES (Hero 3D Standard!) ----------
  if (cut === 'waves') {
    if (view === 0) {
      ellipse(g, 31.5, 17, 12.8, 10.6, 1);
      ellipse(g, 30.2, 10.2, 8.2, 4.5, 1);
      ellipse(g, 33.8, 11.0, 7.2, 4.1, 1);
      frontBangs(g, 'soft');
      strand(g, 20.5, 18, 18.8, 27, 20.2, 36, 3.0, 2.2, 1);
      strand(g, 42.5, 18, 44.2, 27, 42.8, 36, 3.0, 2.2, 1);
      strand(g, 19.5, 26, 18.0, 35, 19.5 + s, 46, 2.7, 1.5, 1);
      strand(g, 43.5, 26, 45.0, 35, 43.5 + s, 46, 2.7, 1.5, 1);
    } else if (view === 1) {
      // Smooth full spherical back crown with graceful S-wave drape over ear & cheek
      ellipse(g, 32.0, 17.5, 12.4, 10.5, 1);
      ellipse(g, 30.8, 10.4, 7.8, 4.5, 1);
      spike(g, 23.2, 15, 2.6, 20.4, 20.6, 3);
      strand(g, 28.5, 18, 29.8, 26, 31.0, 36, 2.6, 1.9, 3);
      strand(g, 33.0, 18, 35.8, 30, 34.8 + s, 47, 5.4, 3.6, 1);
      strand(g, 38.2, 20, 42.2, 33, 41.8 + s, 48, 4.5, 2.6, 1);
      strand(g, 32.0, 31, 31.8, 40, 32.5 + s, 49, 2.9, 1.8, 3);
    } else {
      ellipse(g, 31.5, 17.2, 13.0, 10.6, 1);
      ellipse(g, 31.5, 10.5, 8.2, 4.6, 1);
      strand(g, 23.0, 19, 20.6, 34, 22.8 + s, 48, 4.8, 3.0, 1);
      strand(g, 31.5, 19, 31.5, 35, 31.5 + s, 49, 6.6, 4.2, 1);
      strand(g, 40.0, 19, 42.4, 34, 40.2 + s, 48, 4.8, 3.0, 1);
      spike(g, 24.0, 45, 2.4, 23.5 + s, 50, 1);
      spike(g, 31.5, 46, 2.6, 31.5 + s, 51, 1);
      spike(g, 39.0, 45, 2.4, 39.5 + s, 50, 1);
    }
  }

  // ---------- 2) BOB (Covers ear completely in Side view, soft rounded chin-length layers) ----------
  else if (cut === 'bob') {
    if (view === 0) {
      ellipse(g, 31.5, 17.5, 12.4, 10.2, 1);
      ellipse(g, 30.2, 10.5, 7.6, 4.3, 1);
      ellipse(g, 33.8, 11.2, 6.8, 3.9, 1);
      frontBangs(g, 'soft');
      strand(g, 20.8, 19, 18.8, 26.5, 22.0, 32.8, 3.0, 1.5, 1);
      strand(g, 42.2, 19, 44.2, 26.5, 41.0, 32.8, 3.0, 1.5, 1);
    } else if (view === 1) {
      // Smooth rounded spherical back skull — ear 100% covered with soft feathered cheek lock!
      ellipse(g, 32.2, 17.8, 11.8, 10.0, 1);
      ellipse(g, 30.8, 10.6, 7.4, 4.3, 1);
      spike(g, 23.4, 15, 2.5, 20.4, 20.6, 3);
      strand(g, 28.8, 18, 29.8, 25, 30.5, 32.5, 2.4, 1.4, 3);
      ellipse(g, 35.2, 25.0, 6.4, 6.8, 1);
      strand(g, 31.8, 21, 31.2, 28, 30.6, 33.0, 3.4, 1.7, 3);
      strand(g, 37.5, 19, 40.5, 26, 37.8, 32.0, 3.6, 1.8, 1);
      ellipse(g, 34.4, 31.0, 5.2, 2.2, 1);
    } else {
      ellipse(g, 31.5, 17.5, 12.4, 10.2, 1);
      ellipse(g, 31.5, 10.5, 7.8, 4.3, 1);
      ellipse(g, 31.5, 26.0, 11.6, 6.6, 1);
      strand(g, 21.8, 25, 22.2, 31, 25.5, 33.5, 3.2, 2.0, 1);
      strand(g, 41.2, 25, 40.8, 31, 37.5, 33.5, 3.2, 2.0, 1);
      ellipse(g, 31.5, 31.5, 7.6, 2.6, 1);
    }
  }

  // ---------- 3) PONYTAIL (Sleek pulled-back crown, visible ear, tidy wide Acc. ribbon) ----------
  else if (cut === 'pony') {
    if (view === 0) {
      ellipse(g, 31.5, 16.5, 11.4, 9.6, 1);
      ellipse(g, 31.5, 9.8, 7.0, 3.8, 1);
      frontBangs(g, 'sleek');
      spike(g, 21, 20, 1.5, 20.5, 26.5, 1);
      spike(g, 42, 20, 1.5, 42.5, 26.5, 1);
    } else if (view === 1) {
      ellipse(g, 31.4, 16.8, 11.0, 9.4, 1);
      ellipse(g, 30.8, 10.0, 6.6, 3.8, 1);
      spike(g, 23, 15, 2.5, 20.4, 20.6, 3);
      spike(g, 29.0, 18, 1.8, 29.6, 26.5, 3);
      clearRect(g, 31, 23, 35, 29);
      ellipse(g, 36.2, 22, 4.0, 4.2, 1);
      ellipse(g, 35.6, 29.5, 2.5, 2.8, 1);
      const tieY = covered ? 21 : 17;
      strand(g, 41.5, tieY, 47.5, tieY + 3, 46.8 + s, tieY + 17, 3.6, 1.2, 1);
      strand(g, 42.0, tieY + 1, 50.0, tieY + 5, 48.4 + s, tieY + 19, 2.8, 0.9, 1);
      ellipse(g, 40.8, tieY + 0.5, 2.2, 2.4, 4);
    } else {
      ellipse(g, 31.5, 17, 11.6, 9.8, 1);
      ellipse(g, 31.5, 10, 7.2, 4.0, 1);
      ellipse(g, 31.5, 27.5, 8.8, 4.5, 1);
      const tieY = covered ? 21 : 18;
      strand(g, 31.5, tieY + 1, 31.5 + s, tieY + 11, 31.5 + s, tieY + 20, 4.8, 1.7, 1);
      ellipse(g, 31.5, tieY, 3.6, 1.9, 4);
    }
  }

  // ---------- 4) TWIN TAILS (Sleek crown, tidy Acc. ties, slim falling tails) ----------
  else if (cut === 'twintails') {
    if (view === 0) {
      ellipse(g, 31.5, 16.5, 11.4, 9.6, 1);
      ellipse(g, 31.5, 9.8, 7.2, 3.9, 1);
      frontBangs(g, 'center');
      spike(g, 21, 20, 1.4, 20.5, 26.0, 1);
      spike(g, 42, 20, 1.4, 42.5, 26.0, 1);
      strand(g, 19.5, 20, 15.5, 28, 16.8 + s, 40, 2.8, 1.1, 1);
      strand(g, 43.5, 20, 47.5, 28, 46.2 + s, 40, 2.8, 1.1, 1);
      ellipse(g, 20.0, 19.5, 2.0, 2.0, 4);
      ellipse(g, 43.0, 19.5, 2.0, 2.0, 4);
    } else if (view === 1) {
      ellipse(g, 31.4, 16.8, 11.0, 9.4, 1);
      ellipse(g, 30.8, 10.0, 6.6, 3.8, 1);
      spike(g, 23, 15, 2.5, 20.4, 20.6, 3);
      spike(g, 29.0, 18, 1.8, 29.6, 26.2, 3);
      clearRect(g, 31, 23, 35, 29);
      ellipse(g, 35.6, 29.5, 2.5, 2.8, 1);
      strand(g, 40.0, 20, 43.4, 29, 42.0 + s, 41, 3.0, 1.2, 1);
      ellipse(g, 39.5, 19.5, 2.0, 2.0, 4);
    } else {
      ellipse(g, 31.5, 17, 11.6, 9.8, 1);
      ellipse(g, 31.5, 10, 7.2, 4.0, 1);
      ellipse(g, 31.5, 27.5, 8.8, 4.5, 1);
      strand(g, 20.5, 20, 16.5, 29, 17.8 + s, 41, 3.0, 1.2, 1);
      strand(g, 42.5, 20, 46.5, 29, 45.2 + s, 41, 3.0, 1.2, 1);
      ellipse(g, 20.5, 19.5, 2.0, 2.0, 4);
      ellipse(g, 42.5, 19.5, 2.0, 2.0, 4);
    }
  }

  // ---------- 5) BRAIDS (Drapes forward over ear/cheek in Side, distinct woven twin braids) ----------
  else if (cut === 'braids') {
    if (view === 0) {
      ellipse(g, 31.5, 16.8, 11.8, 9.9, 1);
      ellipse(g, 31.5, 10.0, 7.6, 4.2, 1);
      frontBangs(g, 'center');
      for (const sideSign of [-1, 1]) {
        const bx = 31.5 + sideSign * 12.2;
        strand(g, bx, 20, bx + sideSign * 1.4, 31, bx + sideSign * 0.6 + s, 44, 2.5, 1.7, 1);
        for (let y = 26; y <= 40; y += 4) set(g, bx + sideSign * 0.9, y, 2);
        ellipse(g, bx + sideSign * 0.6 + s, 43.2, 1.7, 1.4, 4);
        spike(g, bx + sideSign * 0.6 + s, 44, 1.4, bx + sideSign * 0.5 + s, 47.5, 1);
      }
    } else if (view === 1) {
      ellipse(g, 32.0, 17.2, 11.8, 10.0, 1);
      ellipse(g, 30.8, 10.2, 7.2, 4.2, 1);
      spike(g, 23.2, 15, 2.5, 20.4, 20.6, 3);
      strand(g, 28.8, 18, 30.0, 25, 31.0, 33, 2.4, 1.6, 3);
      ellipse(g, 34.8, 24.5, 5.4, 5.4, 1);
      strand(g, 31.8, 23, 31.4, 34, 31.8 + s, 45, 2.9, 1.9, 1);
      for (let y = 27; y <= 41; y += 4) set(g, 31.5, y, 2);
      ellipse(g, 31.8 + s, 44.2, 1.7, 1.4, 4);
      spike(g, 31.8 + s, 45, 1.4, 31.8 + s, 48.2, 1);
    } else {
      ellipse(g, 31.5, 17, 11.8, 10.0, 1);
      ellipse(g, 31.5, 10.2, 7.6, 4.2, 1);
      ellipse(g, 31.5, 27.0, 9.6, 5.0, 1);
      for (const sideSign of [-1, 1]) {
        const bx = 31.5 + sideSign * 9.0;
        strand(g, bx, 23, bx + sideSign * 0.8, 34, bx + sideSign * 0.4 + s, 45, 2.7, 1.8, 1);
        for (let y = 28; y <= 41; y += 4) set(g, bx + sideSign * 0.5, y, 2);
        ellipse(g, bx + sideSign * 0.4 + s, 44.2, 1.7, 1.4, 4);
        spike(g, bx + sideSign * 0.4 + s, 45, 1.4, bx + sideSign * 0.4 + s, 48.2, 1);
      }
    }
  }

  // ---------- 6) HALF-UP (Sleek upper tie + flowing 3D lower locks, zero artifacts) ----------
  else if (cut === 'halfup') {
    if (view === 0) {
      ellipse(g, 31.5, 17, 12.2, 10.2, 1);
      ellipse(g, 31.5, 10.2, 7.8, 4.4, 1);
      frontBangs(g, 'soft');
      strand(g, 20.8, 19, 19.2, 28, 20.8 + s, 42, 2.8, 1.7, 1);
      strand(g, 42.2, 19, 43.8, 28, 42.2 + s, 42, 2.8, 1.7, 1);
    } else if (view === 1) {
      ellipse(g, 31.8, 17.2, 12.0, 10.2, 1);
      ellipse(g, 30.8, 10.2, 7.4, 4.2, 1);
      spike(g, 23.2, 15, 2.5, 20.4, 20.6, 3);
      strand(g, 28.6, 18, 29.8, 26, 30.8, 34, 2.6, 1.8, 3);
      strand(g, 33.4, 19, 35.8, 30, 35.0 + s, 45, 4.8, 3.0, 1);
      strand(g, 38.2, 21, 42.2, 31, 41.2 + s, 44, 3.8, 2.0, 1);
      ellipse(g, 41.2, 19.5, 2.2, 1.6, 4);
    } else {
      ellipse(g, 31.5, 17, 12.4, 10.2, 1);
      ellipse(g, 31.5, 10.2, 7.8, 4.4, 1);
      strand(g, 23.5, 20, 21.2, 33, 23.0 + s, 45, 4.4, 2.8, 1);
      strand(g, 31.5, 20, 31.5, 34, 31.5 + s, 46, 6.2, 3.8, 1);
      strand(g, 39.5, 20, 41.8, 33, 40.0 + s, 45, 4.4, 2.8, 1);
      ellipse(g, 28.8, 19.5, 2.6, 1.6, 4);
      ellipse(g, 34.2, 19.5, 2.6, 1.6, 4);
      ellipse(g, 31.5, 19.5, 1.4, 1.4, 4);
    }
  }

  // ---------- 7) TRAIL SPIKES (Boy hero spiky 3D volume, solid Back nape) ----------
  else if (cut === 'spikes') {
    if (view === 0) {
      ellipse(g, 31.5, 16.5, 11.8, 9.6, 1);
      ellipse(g, 31.5, 10.5, 7.2, 4.0, 1);
      spike(g, 31, 9, 3.2, 33.5, 3.5, 1);
      spike(g, 26, 11, 3.0, 21.5, 5.5, 1);
      spike(g, 37, 11, 2.9, 42.5, 6.2, 1);
      spike(g, 22, 15, 2.6, 16.2, 11.8, 1);
      spike(g, 41, 15, 2.6, 47.0, 12.2, 1);
      spike(g, 20.5, 19, 2.3, 16.5, 19.2, 1);
      spike(g, 42.5, 19, 2.3, 46.5, 19.5, 1);
      frontBangs(g, 'spiky');
    } else if (view === 1) {
      ellipse(g, 31.2, 16.5, 11.4, 9.6, 1);
      spike(g, 30, 9.5, 3.2, 26.5, 3.8, 1);
      spike(g, 35, 11, 3.0, 41.5, 6.0, 1);
      spike(g, 39, 15, 2.8, 46.2, 12.2, 1);
      spike(g, 40, 20, 2.6, 45.8, 19.2, 1);
      spike(g, 39, 25, 2.2, 43.2, 25.5, 1);
      spike(g, 23.0, 14.5, 2.6, 19.5, 20.6, 3);
      spike(g, 29.2, 18.5, 2.0, 29.6, 26.8, 3);
      clearRect(g, 32, 23, 35, 28);
      ellipse(g, 36.2, 28.5, 3.2, 4.0, 1);
    } else {
      ellipse(g, 31.5, 16.8, 12.0, 9.8, 1);
      spike(g, 31.5, 9, 3.2, 33.0, 3.5, 1);
      spike(g, 25.5, 11, 3.0, 21.0, 5.8, 1);
      spike(g, 37.5, 11, 3.0, 42.5, 5.8, 1);
      spike(g, 22, 16, 2.6, 16.2, 12.5, 1);
      spike(g, 41, 16, 2.6, 47.0, 12.8, 1);
      spike(g, 21, 21, 2.3, 17.5, 20.5, 1);
      spike(g, 42, 21, 2.3, 45.5, 20.5, 1);
      ellipse(g, 31.5, 27.5, 9.8, 5.2, 1);
      spike(g, 25, 29, 2.2, 24.5, 33.2, 1);
      spike(g, 31.5, 30, 2.4, 31.5, 33.8, 1);
      spike(g, 38, 29, 2.2, 38.5, 33.2, 1);
    }
  }

  // ---------- 8) WIND TUFT (Clean dynamic wind-swept crests, ZERO accent leaf bleed!) ----------
  else if (cut === 'tuft') {
    if (view === 0) {
      ellipse(g, 31.5, 16.5, 11.8, 9.6, 1);
      strand(g, 32, 10, 28, 4.2, 20.5, 5.5, 4.2, 1.4, 1);
      spike(g, 35, 10, 3.2, 42.0, 5.8, 1);
      spike(g, 26, 11, 2.6, 19.5, 8.2, 1);
      spike(g, 22, 15, 2.5, 16.8, 14.5, 1);
      spike(g, 41, 15, 2.5, 46.2, 14.2, 1);
      frontBangs(g, 'sideSwept');
    } else if (view === 1) {
      ellipse(g, 31.5, 16.8, 11.2, 9.5, 1);
      strand(g, 30, 10, 24.5, 4.2, 18.8, 6.8, 4.0, 1.3, 1);
      spike(g, 36.5, 11.5, 3.0, 44.0, 9.5, 1);
      spike(g, 40, 18, 2.6, 45.2, 18.8, 1);
      spike(g, 23.0, 14.5, 2.5, 19.8, 20.6, 3);
      spike(g, 29.5, 18.5, 1.9, 30.0, 26.8, 3);
      clearRect(g, 32, 23, 35, 28);
      ellipse(g, 36.2, 28.5, 3.0, 3.8, 1);
    } else {
      ellipse(g, 31.5, 16.8, 11.8, 9.8, 1);
      strand(g, 31.5, 10, 28.0, 4.2, 21.8, 5.8, 4.2, 1.4, 1);
      spike(g, 36.5, 11, 3.2, 42.2, 6.8, 1);
      ellipse(g, 31.5, 27.5, 9.4, 5.0, 1);
      ellipse(g, 31.5, 30.8, 6.5, 2.6, 1);
    }
  }

  // ---------- 9) BUZZ / FADE (Crisp sleek crop, rounded dome, solid Back neck!) ----------
  else if (cut === 'fade') {
    if (view === 0) {
      ellipse(g, 31.5, 17.5, 11.2, 8.6, 1);
      ellipse(g, 31.5, 12.0, 7.0, 3.2, 1);
      frontBangs(g, 'crop');
      ellipse(g, 21.0, 20.5, 1.4, 3.2, 2);
      ellipse(g, 42.0, 20.5, 1.4, 3.2, 2);
    } else if (view === 1) {
      ellipse(g, 31.2, 17.5, 10.8, 8.6, 1);
      ellipse(g, 30.8, 12.0, 6.8, 3.2, 1);
      clearRect(g, 20, 18, 28, 22);
      ellipse(g, 30.0, 21.5, 1.8, 3.6, 2);
      clearRect(g, 31, 23, 35, 28);
      ellipse(g, 36.0, 26.8, 3.2, 4.6, 2);
    } else {
      ellipse(g, 31.5, 17.6, 11.2, 8.6, 1);
      ellipse(g, 31.5, 12.0, 7.2, 3.4, 1);
      ellipse(g, 31.5, 26.2, 9.4, 5.2, 1);
      ellipse(g, 31.5, 30.2, 6.8, 3.0, 2);
    }
  }

  // ---------- 10) TOPKNOT (Sleek skull, tidy Acc. tie, rounded knot, NO Back ear stubs!) ----------
  else if (cut === 'bun') {
    if (view === 0) {
      ellipse(g, 31.5, 16.8, 11.0, 9.2, 1);
      ellipse(g, 31.5, 10.8, 6.8, 3.6, 1);
      frontBangs(g, 'sleek');
      ellipse(g, 31.5, 5.5, 4.2, 3.4, 1);
      ellipse(g, 31.5, 8.3, 3.0, 1.2, 4);
    } else if (view === 1) {
      ellipse(g, 30.8, 16.8, 10.6, 9.2, 1);
      ellipse(g, 30.5, 10.8, 6.6, 3.6, 1);
      spike(g, 23.0, 15.0, 2.2, 20.8, 20.4, 3);
      spike(g, 28.5, 18.8, 1.8, 29.0, 26.0, 3);
      clearRect(g, 31, 23, 35, 28);
      ellipse(g, 35.6, 28.0, 3.0, 4.0, 1);
      ellipse(g, 36.2, 6.6, 4.2, 3.5, 1);
      ellipse(g, 34.8, 9.2, 2.8, 1.3, 4);
    } else {
      ellipse(g, 31.5, 17.0, 11.0, 9.2, 1);
      ellipse(g, 31.5, 10.8, 6.8, 3.6, 1);
      clearRect(g, 16, 20, 19, 25);
      clearRect(g, 44, 20, 47, 25);
      ellipse(g, 31.5, 27.5, 8.6, 4.8, 1);
      ellipse(g, 31.5, 30.6, 6.2, 2.6, 2);
      ellipse(g, 31.5, 5.8, 4.4, 3.6, 1);
      ellipse(g, 31.5, 8.6, 3.2, 1.2, 4);
    }
  }

  // ---------- 11) WILD CURLS (Clustered bubbly 3D curls, organic dome, solid nape!) ----------
  else if (cut === 'curls') {
    const puffs = view === 0 ? [
      [31.5, 8.2, 4.8, 3.8], [24.8, 10.2, 4.6, 4.0], [38.2, 10.2, 4.6, 4.0],
      [20.2, 14.8, 4.2, 4.2], [42.8, 14.8, 4.2, 4.2],
      [19.2, 20.5, 3.4, 3.6], [43.8, 20.5, 3.4, 3.6],
      [27.5, 13.5, 4.4, 3.8], [35.5, 13.5, 4.4, 3.8],
      [31.5, 15.8, 5.8, 4.4]
    ] : view === 1 ? [
      [29.5, 8.5, 4.6, 3.8], [23.8, 11.2, 4.2, 3.8], [36.0, 10.8, 4.6, 4.0],
      [40.2, 15.6, 4.2, 4.2], [41.2, 21.5, 3.6, 3.8], [38.5, 27.0, 3.4, 3.8],
      [29.5, 14.2, 5.2, 4.2], [35.0, 18.2, 4.8, 4.6], [24.5, 16.5, 3.6, 3.2]
    ] : [
      [31.5, 8.5, 4.8, 3.8], [24.6, 10.5, 4.6, 4.0], [38.4, 10.5, 4.6, 4.0],
      [20.2, 15.5, 4.4, 4.2], [42.8, 15.5, 4.4, 4.2],
      [20.5, 22.0, 3.8, 4.0], [42.5, 22.0, 3.8, 4.0],
      [25.5, 27.8, 4.0, 4.2], [37.5, 27.8, 4.0, 4.2], [31.5, 29.0, 4.8, 4.0],
      [31.5, 18.0, 10.2, 8.2]
    ];
    for (const [cx, cy, rx, ry] of puffs) ellipse(g, cx, cy, rx, ry, 1);
    if (view === 0) {
      frontBangs(g, 'soft');
    } else if (view === 1) {
      spike(g, 23.0, 15.0, 2.5, 20.2, 20.8, 3);
      spike(g, 28.8, 18.8, 2.0, 29.0, 26.2, 3);
      clearRect(g, 32, 23, 35, 28);
    }
  }

  else {
    ellipse(g, 31.5, 16.8, 11.4, 9.6, 1);
    ellipse(g, 31.5, 10.2, 7.2, 4.0, 1);
    if (view === 0) frontBangs(g, 'soft');
  }

  protectEyes(g, view);
  if (!covered) roundCrownTop(g);
  return g;
}

const STYLE_META = {
  waves: { partX: 30, waveFreq: 0.62, waveAmp: 0.55, bandY: 13.8, bandArc: 0.042 },
  bob: { partX: 29, waveFreq: 0.58, waveAmp: 0.48, bandY: 14.0, bandArc: 0.046 },
  pony: { partX: 31.5, waveFreq: 0.52, waveAmp: 0.42, bandY: 13.4, bandArc: 0.048 },
  twintails: { partX: 31.5, waveFreq: 0.54, waveAmp: 0.42, bandY: 13.4, bandArc: 0.048 },
  braids: { partX: 31.5, waveFreq: 0.60, waveAmp: 0.50, bandY: 13.8, bandArc: 0.044 },
  halfup: { partX: 30.5, waveFreq: 0.60, waveAmp: 0.52, bandY: 13.6, bandArc: 0.044 },
  spikes: { partX: null, waveFreq: 0.72, waveAmp: 0.62, bandY: 13.2, bandArc: 0.036 },
  tuft: { partX: 28, waveFreq: 0.66, waveAmp: 0.56, bandY: 13.0, bandArc: 0.040 },
  fade: { partX: null, waveFreq: 0.48, waveAmp: 0.28, bandY: 13.5, bandArc: 0.042 },
  bun: { partX: null, waveFreq: 0.50, waveAmp: 0.34, bandY: 13.2, bandArc: 0.046 },
  curls: { partX: null, waveFreq: 0.90, waveAmp: 0.68, bandY: 12.8, bandArc: 0.038 }
};

export function drawHair3D(pen, colors, accColors, cut, view, options = {}) {
  const { covered = false, sway = 0, layer = 'all', clip = null } = options;
  const g = buildSilhouette(cut, view, sway, covered);

  if (layer === 'back') {
    if (view !== 0) return;
    const isLong = cut === 'waves' || cut === 'twintails' || cut === 'halfup' || cut === 'braids';
    if (!isLong) return;
    clearRect(g, 0, 0, 63, covered ? 19 : 17);
    clearRect(g, 22, 18, 41, 29);
    // Round out lower outer corners of the Front back-hair curtain (never boxy!)
    if (cut === 'waves' || cut === 'halfup') {
      const bottomY = cut === 'waves' ? 49 : 45;
      for (let y = 26; y <= bottomY; y++) {
        const taper = y > bottomY - 5 ? (y - (bottomY - 5)) * 0.85 : 0;
        const w = (cut === 'waves' ? 12.2 : 11.4) - taper;
        for (let x = Math.round(31.5 - w); x <= Math.round(31.5 + w); x++) {
          if (g[y * 64 + x] === 0) set(g, x, y, 1);
        }
      }
    }
  } else if (layer === 'front') {
    if (view === 0 && (cut === 'waves' || cut === 'halfup')) {
      clearRect(g, 0, 34, 63, 63);
    }
  }

  const meta = STYLE_META[cut] || STYLE_META.waves;
  const cx = view === 1 ? 31.2 : 31.5;
  renderShadedHair(pen, colors, accColors, g, {
    cx,
    cy: 18.5,
    rx: cut === 'fade' || cut === 'bun' ? 11.5 : 13.0,
    ry: 12.2,
    partX: view === 1 ? null : meta.partX,
    waveFreq: meta.waveFreq,
    waveAmp: meta.waveAmp,
    bandY: meta.bandY,
    bandArc: meta.bandArc,
    clip
  });
}

// Forehead bangs (rows 16..20, x in [23..40]) to layer naturally over Field Band.
export function drawBangsOverBand(pen, colors, accColors, cut) {
  drawHair3D(pen, colors, accColors, cut, 0, {
    covered: false,
    sway: 0,
    layer: 'front',
    clip: (x, y) => y < 16 || y > 20 || x < 23 || x > 40
  });
}
