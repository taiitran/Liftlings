import { art } from './characterArt.js';
import { ACCENTS, EYES, HAIR_COLORS, SKIN, PANTS } from '../data/wardrobe.js';

const ink = '#261119';
const gold = ['#8f3e19', '#f7b32b', '#fff3a1'];
const steel = ['#3b415c', '#8ea6ba', '#e6f8ff'];
const red = ['#7e1b33', '#e23e46', '#ff8e6b'];
const rgb = hex => hex.match(/../g).map(v => parseInt(v, 16));
// Integer scanlines keep outlines crisp at native resolution, including curves.
function brush(ctx) {
  const rect = (x, y, w, h, c) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  };
  function gem(x, y, w, h, palette) {
    for (let row = -h; row <= h; row++) {
      const r = Math.round(Math.sqrt(1 - (row / (h + .2)) ** 2) * w);
      rect(x - r, y + row, r * 2 + 1, 1, ink);
      if (Math.abs(row) < h) {
        rect(x - r + 1, y + row, r * 2 - 1, 1, palette[row >= h * .4 ? 0 : 1]);
        if (row < 0) rect(x - r + 2, y + row, Math.max(1, r - 1), 1, palette[2]);
      }
    }
  }
  function sparkle(x, y) {
    rect(x - 1, y - 4, 3, 9, gold[1]);
    rect(x - 4, y - 1, 9, 3, gold[1]);
    rect(x - 1, y - 1, 3, 3, '#fffbe1');
  }
  function crown(x, y) {
    for (const dx of [-7, 0, 7]) {
      const top = y + (dx ? 3 : 1);
      gem(x + dx, top + 4, 3, 5, gold);
      rect(x + dx - 1, top, 2, 3, gold[2]);
    }
    rect(x - 10, y + 7, 21, 6, ink);
    rect(x - 9, y + 8, 19, 3, gold[1]);
    rect(x - 8, y + 8, 17, 1, gold[2]);
    gem(x, y + 9, 3, 3, red);
  }
  function goggles(x, y, side) {
    rect(side ? x : x-10, y-1, side ? 15 : 21, 2, ink);
    for (const dx of side ? [0] : [-10,10]) {
      gem(x+dx, y, 10, 9, gold);
      gem(x+dx, y, 8, 7, ['#1e1d40', '#38375a', '#82dcf4']);
      rect(x+dx-2, y-2, 2, 2, '#fff');
    }
  }
  return { rect, gem, crown, sparkle, goggles };
}

// All coordinates refer to one 64px cell. Draw the profile facing left,
// mirroring the finished layers together for the opposite direction.
function pixelPen(ctx, flip, lift) {
  const box = (x, y, w, h, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(flip ? 64 - x - w : x, y - lift, w, h);
  };
  function line(color, x, y, u, v) {
    const n = Math.max(Math.abs(x - u), Math.abs(y - v), 1);
    for (let i = 0; i <= n; i++) {
      box(Math.round(x + (u - x) * i / n), Math.round(y + (v - y) * i / n), 1, 1, color);
    }
  }
  // Integer scan conversion avoids antialiasing along diagonal seams.
  function shape(fill, stroke, ...p) {
    const rows = [];
    for (let i = 0; i < p.length; i += 2) {
      const x = p[i], y = p[i + 1], u = p[(i + 2) % p.length], v = p[(i + 3) % p.length];
      for (let j = Math.min(y, v); j < Math.max(y, v); j++) {
        (rows[j] ??= []).push(Math.round(x + (j - y) * (u - x) / (v - y)));
      }
    }
    rows.forEach((xs, y) => {
      xs.sort((a, b) => a - b);
      for (let i = 0; i < xs.length; i += 2) box(xs[i], y, xs[i + 1] - xs[i] + 1, 1, fill);
    });
    if (stroke) for (let i = 0; i < p.length; i += 2) {
      line(stroke, p[i], p[i + 1], p[(i + 2) % p.length], p[(i + 3) % p.length]);
    }
  }
  function oval(x, y, w, h, [dark, base, light], border = ink) {
    for (let j = -h; j <= h; j++) {
      const width = n => Math.round(w * Math.sqrt(1 - (n / (h + .22)) ** 2));
      const r = width(Math.abs(j));
      box(x - r, y + j, 2 * r + 1, 1, border);
      if (r && Math.abs(j) < h) {
        const inside = Math.min(r - 1, width(Math.abs(j) + 1));
        box(x - inside, y + j, 2 * inside + 1, 1, j >= h / 2 ? dark : base);
        if (j < 0 && inside >= 1) box(x - inside, y + j, Math.max(1, inside - 1), 1, light);
      }
    }
  }
  return { box, line, shape, oval };
}

// Native 64px layer stamps. Warm cel-shaded ramps anchored to public/characters.png.
const outline = '#261119';
const white = '#fffaf0';
function mix(from, to, weight) {
  const a = rgb(from.slice(1)), b = rgb(to.slice(1));
  return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * weight).toString(16).padStart(2, '0')).join('');
}

// Hue-shifted shadow & highlight helpers preserve saturation without chalky washing.
function shade(hex, darkMix, shadowTint = '#341120') {
  return mix(hex, shadowTint, darkMix);
}
function lift(hex, lightMix, lightTint = '#ffe8b8') {
  return mix(hex, lightTint, lightMix);
}

// Natural, non-glowing iris ramp: keeps bright hues (aqua/rose/violet/amber)
// clearly distinct in the lower arc while shading the upper iris warmly.
export function irisColors(eyeHex) {
  return {
    dark: mix(eyeHex, '#261119', 0.56),
    mid: mix(eyeHex, '#2e161d', 0.22),
    rim: mix(eyeHex, '#261119', 0.68),
    glint: mix(eyeHex, '#fff4dc', 0.36)
  };
}

function palette(a) {
  const skin = SKIN[a.skinTone], hair = HAIR_COLORS[a.hairColor];
  const accent = ACCENTS[a.accentColor], pants = PANTS[a.pantsColor];
  const dark = a.skinTone === 'espresso' || a.skinTone === 'mahogany';
  const colors = { '#': outline, W: white };
  function ramp(keys, shades) {
    [...keys].forEach((k, i) => { colors[k] = shades[i]; });
  }
  ramp('osStT', [
    shade(skin, 0.72, '#3d101c'),
    shade(skin, dark ? 0.38 : 0.34, dark ? '#2d0c16' : '#a8422b'),
    skin,
    lift(skin, dark ? 0.16 : 0.22, '#ffdfb0'),
    lift(skin, dark ? 0.26 : 0.34, '#fff1cc')
  ]);
  const gleam = ['midnight', 'raven'].includes(a.hairColor) ? '#b7a8e8' : a.hairColor === 'ash' ? '#fffaf0' : '#ffcf8a';
  ramp('123456789', [
    shade(hair, 0.78, outline),
    shade(hair, 0.56, '#2b0f1c'),
    shade(hair, 0.38, '#381423'),
    shade(hair, 0.18, '#421725'),
    hair,
    lift(hair, 0.16, gleam),
    lift(hair, 0.34, gleam),
    lift(hair, 0.50, '#fff2c9'),
    lift(hair, 0.66, '#fff7dc')
  ]);
  ramp('abcdef', [
    shade(accent, 0.62, outline),
    shade(accent, 0.34, '#321024'),
    accent,
    lift(accent, 0.16, '#ffeec2'),
    lift(accent, 0.32, '#fff7da'),
    lift(accent, 0.48, '#fffce8')
  ]);
  ramp('pqrRUV', [
    shade(pants, 0.64, outline),
    shade(pants, 0.38, '#28101c'),
    shade(pants, 0.18, '#341522'),
    pants,
    lift(pants, 0.16, '#e6d2ea'),
    lift(pants, 0.30, '#f7e4f2')
  ]);
  ramp('LMNOPQ', ['#3d1c24', '#5c2b26', '#85402c', '#a35b3d', '#c97d4d', '#f5bf6e']);
  ramp('zgGhHY', ['#68281c', '#b5601a', '#e89420', '#f9ba32', '#ffd857', '#fff2a6']);
  ramp('iIjJK', ['#0e303b', '#0d4f56', '#147b7d', '#24adb0', '#70dfd2']);
  ramp('lnmuvw', ['#663c42', '#9e7064', '#cba08e', '#ecd0bc', '#fcead4', '#fff8eb']);
  return colors;
}

// Decode once. The atlas above this renderer caches each completed animation frame.
const stamps = Object.fromEntries(Object.entries(art).map(([id, layers]) => [id,
  layers.map(([x,y,rows]) => ({ x, y, rows: rows.split('\n') }))]));

function stamp(pen, colors, layer, dx = 0, dy = 0, options = {}) {
  const { mirror, from = 0, through = 63, motion, widen, clipX, clipYMax = 63 } = options;
  const { x, y, rows } = layer;
  for (let j = 0; j < rows.length; j++) {
    const line = rows[j], py = y + j + dy;
    if (py < from || py > through) continue;
    for (let i = 0; i < line.length; i++) {
      if (line[i] === '.') continue;
      const px = (mirror ? 63 - x - i : x + i) + dx;
      if (clipX && py <= clipYMax && (px < clipX[0] || px > clipX[1])) continue;
      const [u,v] = motion ? motion(px,py) : [px,py];
      const width = widen && (px === 31 || px === 32) ? 1 + Math.abs(u-px) : 1;
      pen.box(width > 1 ? Math.min(px,u) : u,v,width,1,colors[line[i]]);
    }
  }
}

function body(pen, colors, a, role, gear, view, step, sway) {
  const side = view === 1, rear = view === 2;
  const npcOutfit = role === 'professor' ? 'profCoat' : role === 'captain' ? 'capCoat' : null;
  const outfit = npcOutfit || role || gear.outfit;
  const girl = a.gender === 'girl';
  const build = (girl ? -1 : 0) +
    (a.bodyType === 'lean' ? -1 : a.bodyType === 'broad' ? 1 : 0);
  const { shape, line, box, oval } = pen;
  const { back } = gear;
  const cape = back === 'cape' ? red : outfit === 'cloak' ? [colors.a,colors.c,colors.e] : null;
  // Softly draped cape with curved shoulder clasps, vertical fold shading & scalloped hem.
  function mantle() {
    const cx = side ? 36 : 32;
    const sw = sway;
    if (side) {
      shape(cape[0], outline, 33,34, 38,34, 42+sw,44, 43+sw,54, 37+sw,55, 34,47, 32,37);
      shape(cape[1], null, 34,35, 37,35, 41+sw,44, 41+sw,52, 37+sw,53, 35,45);
      line(cape[2], 35,36, 39+sw,50);
      line(cape[0], 37,39, 40+sw,51);
      line(gold[1], 37+sw,53, 41+sw,53);
      return;
    }
    const topW = girl ? 8 : 9;
    const hemW = (girl ? 11 : 12) + (sw ? 1 : 0);
    shape(cape[0], outline, cx-topW,34, cx+topW,34, cx+hemW+sw,52, cx+hemW-3+sw,55, cx+sw,53, cx-hemW+3+sw,55, cx-hemW+sw,52);
    shape(cape[1], null, cx-topW+2,35, cx+topW-2,35, cx+hemW-2+sw,50, cx+hemW-4+sw,53, cx+sw,51, cx-hemW+4+sw,53, cx-hemW+2+sw,50);
    // Vertical drapery fold lines
    line(cape[2], cx-topW+3,36, cx-hemW+4+sw,51);
    line(cape[0], cx-3,38, cx-4+sw,52);
    line(cape[0], cx+3,38, cx+4+sw,52);
    line(cape[2], cx+topW-3,36, cx+hemW-4+sw,51);
    line(gold[1], cx-hemW+4+sw,53, cx+hemW-4+sw,53);
    if (rear) {
      // Shoulder clasp line on back
      line(gold[1], cx-topW+2,35, cx+topW-2,35);
      box(cx-topW+1,34,2,2,gold[2]);
      box(cx+topW-3,34,2,2,gold[2]);
    }
  }
  // Draw Front-view long back-hair layers BEHIND neck & shoulders so they drape naturally!
  const coveredHat = gear.hat && gear.hat !== 'none' && gear.hat !== 'band' && gear.hat !== 'ears';
  if (!side && !rear && !role) {
    if (a.hairStyle === 'pony') {
      stamp(pen, colors, stamps.tail[0], sway ? 1 : 0, 0, { from: coveredHat ? 20 : 17 });
    } else if (a.hairStyle === 'waves') {
      stamp(pen, colors, stamps.wavesBack[0], 0, 0, { from: coveredHat ? 20 : 18 });
    } else if (a.hairStyle === 'twintails') {
      stamp(pen, colors, stamps.twintailsBack[0], sway ? 1 : 0, 0, { from: coveredHat ? 20 : 18 });
    } else if (a.hairStyle === 'halfup') {
      stamp(pen, colors, stamps.halfupBack[0], 0, 0, { from: coveredHat ? 20 : 18 });
    }
  }
  if (cape && !rear) mantle();
  // Dedicated full NPC outfits modeled directly on public/characters.png silhouettes.
  if (npcOutfit) {
    const legArt = stamps[npcOutfit][view];
    if (side && step) {
      for (const leg of [-1, 1]) {
        const swing = leg * (step === 1 ? 1 : -1);
        stamp(pen, colors, legArt, 0, 0, { from: 50, motion(x, y) {
          const reach = Math.min(1, (y - 50) / 7);
          return [x + swing * Math.round(3 * reach), y - (swing > 0 ? Math.round(3 * reach) : 0)];
        } });
      }
      stamp(pen, colors, legArt, 0, 0, { through: 50 });
    } else if (!side && step) {
      stamp(pen, colors, legArt, 0, 0, { motion(x, y) {
        if (y >= 50 && (x < 32) === (step === 1)) y -= Math.round(3 * Math.min(1, (y - 49) / 7));
        return [x, y];
      } });
    } else stamp(pen, colors, legArt);
    return;
  }
  // Neck & collarbone (short 2px neck shadow in Back view so nape meets collar naturally!)
  if (rear) {
    box(28, 30, girl ? 7 : 8, 4, outline);
    box(29, 31, girl ? 5 : 6, 3, colors.s);
  } else {
    box(side ? 28 : 27, 29, side ? 5 : (girl ? 8 : 10), 7, outline);
    box(side ? 29 : 28, 30, side ? 3 : (girl ? 6 : 8), 5, colors.s);
  }
  if (side && back === 'pack') stamp(pen, colors, stamps.pack[1], girl ? -1 : 0, 0);
  // Recolor only the uniform. The cap insignia and other layers use the
  // original linen ramp even when the jacket is metallic or dyed.
  const fabric = outfit === 'armor' ? { ...colors,
    l: '#352230', n: '#58516c', m: '#80839c', u: '#9aaac0', v: '#d3e8f0', w: '#fffaff'
  } : outfit === 'track' ? { ...colors,
    l: colors.a, n: colors.b, m: colors.c, u: colors.d, v: colors.e, w: colors.f
  } : colors;
  // Girl Powerhouse uses sleek athletic tank/shorts/wraps — NEVER bulky male bodybuilder arms!
  const girlPower = role === 'lifter' && girl;
  const costume = girlPower ? stamps.girlLifter : role || outfit === 'gi' ? stamps[role === 'master' ? 'gi' : outfit] : stamps.jacket;
  const offset = role === 'lifter' && !girl ? 3 : role === 'monk' ? 2 : 0;
  function motion(x, y) {
    const sign = x < 32 ? -1 : 1;
    if (y < 50) {
      const dx = build > 0 ? build : Math.min(Math.abs(x - 31.5) - 0.5, Math.abs(build));
      // Girl silhouette adds a gentle waist curve inward around y=40..46
      const waist = girl && !role && y >= 40 && y <= 46 && Math.abs(x - 31.5) >= 5 ? 1 : 0;
      const inset = Math.abs(x - 31.5) < 8 ? Math.max(0, y - 46) : 0;
      x += sign * Math.sign(build) * Math.max(0, dx - inset);
      if (waist && Math.abs(x - 31.5) > 5) x -= sign * (y >= 42 && y <= 44 ? 1 : 0);
      y += Math.max(0, offset - Math.max(0, Math.floor((y - 35) / 3)));
    } else if (step) {
      const forward = sign === (step === 1 ? 1 : -1);
      if (forward) y -= Math.round(3 * Math.min(1, (y - 49) / 7));
    }
    return [x, y];
  }
  const widen = build > 0 && !girlPower;
  const girlMotion = girlPower ? (x, y) => {
    if (y >= 50 && step) {
      const sign = x < 32 ? -1 : 1;
      if (sign === (step === 1 ? 1 : -1)) y -= Math.round(3 * Math.min(1, (y - 49) / 7));
    }
    return [x, y];
  } : motion;
  if (side && step) {
    const legArt = costume === stamps.jacket ? stamps.stride[0] : costume[view];
    for (const leg of [-1, 1]) {
      const swing = leg * (step === 1 ? 1 : -1);
      stamp(pen, fabric, legArt, 0, 0, { from: 50, motion(x, y) {
        const reach = Math.min(1, (y - 50) / 7);
        return [x + swing * Math.round(4 * reach), y - (swing > 0 ? Math.round(3 * reach) : 0)];
      } });
    }
    stamp(pen, fabric, costume[view], 0, 0, { motion: girlMotion, widen, through: 50 });
  } else stamp(pen, fabric, costume[view], 0, 0, { motion: girlMotion, widen });
  if (outfit === 'track') stamp(pen, colors, stamps.track[view], 0, 0, { motion });
  if (outfit === 'armor') {
    if (!side) stamp(pen, fabric, stamps.armor[0]);
    for (const x of side ? [27] : [18 - build, 36 + build]) stamp(pen, fabric, stamps.armor[1], x, 34);
  }
  if (cape && rear) mantle();
  // Snug collar strap fit on both Boy and slimmer Girl shoulders
  if (back === 'pack' && side) {
    const sx = girl ? 28 : 27;
    line(outline, sx, 34, sx, 42);
    line(colors.N, sx + 1, 34, sx + 1, 42);
    box(sx - 1, 39, 4, 4, outline);
    box(sx, 40, 2, 2, colors.H);
  }
  if (back === 'pack' && !side) {
    const pxShift = girl && !rear ? 1 : 0;
    stamp(pen, colors, stamps.pack[view], pxShift, 0);
    if (!rear) stamp(pen, colors, stamps.pack[0], -pxShift, 0, { mirror: true });
  }
  if (back === 'scarf' || outfit === 'cloak') {
    if (rear || side) {
      // Soft draped diagonal tail behind shoulder
      stamp(pen, colors, stamps.flag[0], side ? 34 : 33, 33 + (sway ? 1 : 0));
    }
    stamp(pen, colors, stamps.scarf[view], 0, 0, {
      motion: girl && !side && !rear ? (x, y) => [x < 31 ? x + 1 : x > 32 ? x - 1 : x, y] : undefined
    });
  }
  if (back === 'charm') {
    const x = side ? 29 : 32;
    line(gold[1], x - 4, 34, x, 39);
    line(gold[1], x, 39, x + 4, 34);
    box(x - 3, 39, 7, 2, outline);
    for (const d of [-3, 3]) oval(x + d, 40, 1, 2, gold);
  }
}

function face(pen, colors, a, side, blink) {
  const { box, line } = pen;
  const girl = a.gender === 'girl', eyeHex = EYES[a.eyeColor];
  const iris = irisColors(eyeHex);
  const blush = mix(colors.t, '#e85d70', girl ? 0.42 : 0.26);
  const smile = mix(colors.S, '#722130', 0.72);
  const dark = a.skinTone === 'espresso' || a.skinTone === 'mahogany';
  // Professor Tansy-inspired softer narrower rounded cheek/chin taper for Girl;
  // slightly crisper squared jaw/chin line for Boy.
  const widths = girl
    ? [10,11,11,11,11,11,11,11,10,10,9,8,7,5,3,2]
    : [11,11,11,11,11,11,11,11,11,11,11,11,10,8,5,3];
  widths.forEach((w, j) => {
    const y = j + 18;
    const left = side ? [20,20,20,20,20,20,20,20,20,20,20,20,20,21,22,24][j] : 32 - w;
    const right = side ? [35,35,35,35,35,35,35,35,35,35,34,33,31,30,28,26][j] : 31 + w;
    // Keep Side nose/mouth edge cleanly 1px thick (removes stray 1px dark dot jutting off face!)
    const edge = !side && j >= 12 ? 2 : 1;
    box(left - edge, y, right - left + 1 + edge * 2, 1, outline);
    if (j === 15) return;
    box(left, y, right - left + 1, 1, j < 2 || j === 14 ? colors.s : colors.S);
    if (j === 14) box(left + 1, y, right - left - 1, 1, colors.t);
    if (j >= 2 && j < 14) {
      box(left + 1, y, right - left - 1, 1, j < 4 || j === 13 ? colors.S : colors.t);
      box(right - 1, y, 2, 1, colors.s);
      if (j === 13) box(left, y, 1, 1, colors.s);
      if (j === 12) box(left + 2, y, 2, 1, colors.T);
    }
  });
  // Ears
  for (const x of side ? [33] : [girl ? 20 : 19, girl ? 43 : 44]) {
    const d = x < 31 ? 1 : -1;
    for (let j = 0; j < 6; j++) {
      const r = [1,2,2,2,1,0][j];
      box(x - r, 23 + j, r * 2 + 1, 1, outline);
      if (r) box(x - r + 1, 23 + j, r * 2 - 1, 1, j === 1 ? colors.T : colors.t);
    }
    box(x, 25, 1, 2, colors.o);
    box(x + d, 25, 1, 1, colors.s);
  }
  // Original-proportion expressive eyes (5x4 max), warm lash line, subtle outer sclera,
  // readable shaded iris arc (NOT giant glowing 7x6 neon eyes!).
  for (const x of side ? [24] : [26, 37]) {
    const d = x < 31 ? -1 : 1; // points toward outer edge
    const brow = girl ? colors[2] : colors[1];
    // Brow: softer thinner gently arched brow on Girl; stronger angled brow on Boy
    if (girl) {
      line(brow, x - 2 * d, 21, x, 20);
      box(x + d, 20, 1, 1, brow);
      box(x + 2 * d, 21, 1, 1, brow);
    } else {
      line(brow, x - 2 * d, 21, x + 2 * d, 20);
      line(brow, x - 2 * d, 22, x + 2 * d, 21);
    }
    // Delicate warm blush on outer cheek
    box(x + 2 * d - (d < 0 ? 1 : 0), 28, girl ? 3 : 2, 1, blush);
    if (girl) box(x + 3 * d, 28, 1, 1, mix(colors.t, '#e85d70', 0.28));
    if (blink) {
      line(outline, x - 2, 25, x + 2, 25);
      if (girl) { box(x + 3 * d, 24, 1, 1, outline); box(x + 4 * d, 23, 1, 1, outline); }
      continue;
    }
    // Upper lash line (row 23), eye cavity rows 24..27 (4px tall, crisp & expressive!)
    const center = side ? x - 1 : x;
    box(center - 2, 23, 5, 1, outline);
    // Distinct 1-2px outer corner eyelash flicks for Girl (unmistakably feminine!)
    if (girl) {
      box(x + 3 * d, 23, 1, 1, outline);
      box(x + 3 * d, 22, 1, 1, outline);
      if (!side) box(x + 4 * d, 22, 1, 1, outline);
      box(center - 2, 22, 4, 1, outline);
    }
    // Eye interior: tiny 1px sclera edge (outer & inner corners only in Front; outer in Side)
    box(center - 2, 24, 5, 3, white);
    box(center - 1, 27, 3, 1, white);
    // Subtle warm bottom lid tint
    if (girl) box(center - 1, 27, 3, 1, colors.S);
    // Iris (3px wide x 4px tall: upper shaded iris, deep pupil core, readable lower hue arc)
    box(center - 1, 24, 3, 3, iris.dark);
    box(center, 24, 1, 2, outline);
    box(center - 1, 25, 1, 1, outline);
    box(center + 1, 25, 1, 1, iris.rim);
    // Readable lower iris hue arc (row 26)
    box(center - 1, 26, 3, 1, iris.mid);
    box(center, 26, 1, 1, iris.dark);
    // Bottom sclera highlight / gentle lower shadow
    box(center - 1, 27, 3, 1, iris.glint);
    box(center - 2, 27, 1, 1, colors.S);
    box(center + 2, 27, 1, 1, colors.S);
    // Side outer rim line
    if (side) {
      box(center - 2, 24, 1, 3, white);
      box(center + 2, 24, 1, 3, outline);
    } else {
      // Crisp 1px inner lash shade on corner
      box(x + 2 * d, 24, 1, 1, outline);
    }
    // Crisp 1px upper-left specular catchlight
    box(center - 1, 24, 1, 1, '#fffef8');
  }
  // Nose dot & warm gentle mouth (daintier smile on Girl)
  const mx = side ? 24 : 32;
  box(mx - (side ? 1 : 0), 28, 1, 1, colors.s);
  if (girl && !side) {
    box(mx - 1, 30, 2, 1, dark ? colors.T : smile);
    box(mx - 2, 29, 1, 1, dark ? colors.s : mix(colors.t, smile, 0.36));
    box(mx + 1, 29, 1, 1, dark ? colors.s : mix(colors.t, smile, 0.36));
  } else {
    box(mx - 1, 30, side ? 2 : 3, 1, dark ? colors.T : smile);
    if (!side) box(mx - 2, 29, 1, 1, dark ? colors.s : mix(colors.t, smile, 0.45));
  }
}

function headgear({ box, shape, oval, line }, hat, cloth, side, rear) {
  if (hat === 'none' || !hat || hat === 'capHat') return;
  const [dark, base, light] = hat === 'helm' ? steel : cloth;
  const center = side ? 25 : 32;
  // Forehead-only Field Band (rows 16..20 so bangs overlap parts of it cleanly).
  if (hat === 'band') {
    shape(base, outline, 19,17, 27,16, 37,16, 44,17, 44,20, 36,19, 27,19, 19,20);
    line(light, 22,17, 33,17);
    line(dark, 21,19, 42,19);
    if (!rear) box(center - 1, 17, 3, 2, gold[1]);
    else oval(32, 18, 2, 2, cloth, outline);
    return;
  }
  // Seated royal circlet crown hugging the hair contour (zero floating gap).
  if (hat === 'crown') {
    shape(gold[1], outline, 21,18, 20,10, 26,14, 28,9, 31,13, 32,8, 34,13, 36,9, 38,14, 44,10, 43,18, 32,17);
    box(21,15, 22,2, gold[0]);
    box(22,15, 20,1, gold[2]);
    line(gold[2], 22,11, 22,14);
    line(gold[2], 32,9, 32,13);
    line(gold[2], 42,11, 42,14);
    for (const x of [21, 32, 43]) box(x, x === 32 ? 7 : 9, 1, 1, gold[2]);
    oval(center, 15, 2, 2, red, outline);
    return;
  }
  // Clean Cat Ears on a thin 1-2px curved headband — zero sparkles!
  if (hat === 'ears') {
    for (let x = 21; x <= 42; x++) {
      const y = 14 + Math.round(Math.pow((x - 31.5) / 11, 2) * 3.2);
      box(x, y, 1, 2, outline);
      if (x >= 22 && x <= 41) box(x, y, 1, 1, dark);
    }
    for (const x of [24, 39]) {
      shape(base, outline, x - 4, 15, x - 1, 6, x + 4, 15);
      shape(dark, null, x + 1, 10, x + 3, 14, x + 1, 14);
      shape('#f28b99', null, x - 2, 14, x - 1, 9, x + 1, 14);
      line(light, x - 3, 14, x - 1, 8);
    }
    return;
  }
  // Snug ribbed-cuff knit Beanie pulled down smoothly over forehead/crown.
  if (hat === 'beanie') {
    shape(base, outline, 18,18, 19,12, 23,8, 28,6, 36,6, 41,8, 45,12, 46,18, 32,17);
    shape(dark, null, 36,7, 41,10, 44,13, 45,17, 39,16, 38,11);
    line(light, 22,12, 26,8);
    line(light, 26,8, 32,7);
    // Compact tucked knit pom-pom right on crown
    oval(32, 5, 3, 3, ['#a57e5e', '#fce8bc', '#fffdf2'], outline);
    // Ribbed folded cuff curving gently down over forehead & temples
    shape(base, outline, 18,14, 32,13, 46,14, 46,19, 39,18, 25,18, 18,19);
    line(light, 20,15, 38,15);
    for (let x = 21; x <= 43; x += 3) box(x, 15, 1, 3, dark);
    return;
  }
  // Contoured Knight Helm hugging skull with sleek visor brow, cheekguards & arched crest.
  shape(steel[1], outline, 18,19, 19,12, 23,8, 28,6, 36,6, 41,8, 45,12, 46,19, 41,20, 32,19, 23,20);
  shape(steel[0], null, 37,7, 42,10, 45,14, 45,18, 39,17, 38,12);
  line(steel[2], 21,12, 25,8);
  line(steel[2], 25,8, 31,7);
  // Arched crest fin
  shape(gold[1], outline, center - 2, 5, center + 1, 4, center + 2, 16, center - 1, 16);
  line(gold[2], center, 5, center, 15);
  // Sleek visor brow rim & rounded nape rim in Side/Back
  box(19, 17, 26, 2, outline);
  box(20, 17, 24, 1, steel[2]);
  if (rear) {
    shape(steel[0], outline, 20,18, 44,18, 42,23, 22,23);
    line(steel[1], 22,19, 41,19);
  } else if (side) {
    shape(steel[0], outline, 33,18, 45,18, 43,24, 34,24);
    line(steel[1], 35,19, 43,19);
  }
  // Tapered cheekguards hugging temples
  for (const x of side ? [37] : [19, 45]) {
    shape(steel[1], outline, x - 2, 18, x + 2, 18, x + 1, 25, x, 27, x - 1, 25);
    box(x - 1, 19, 1, 5, steel[2]);
  }
}

function glasses(pen, item, side) {
  const { box, line } = pen;
  if (item === 'bandage') {
    const x = side ? 26 : 36;
    box(x, 28, 5, 2, '#f7e9c4');
    box(x + 2, 28, 1, 2, '#c57758');
    return;
  }
  if (!['round', 'shades', 'visor'].includes(item)) return;
  const rim = item === 'round' ? '#58291d' : outline;
  if (side) line(rim, 27, 25, 33, 24);
  else box(30, 25, 4, 1, rim);
  for (const x of side ? [23] : [26, 37]) {
    for (let dy = -3; dy <= 3; dy++) {
      const r = [4, 4, 3, 2][Math.abs(dy)];
      const y = 25 + dy;
      if (item !== 'round') box(x - r, y, r * 2 + 1, 1, item === 'visor' ? '#337d99' : '#25233c');
      if (Math.abs(dy) === 3) box(x - r, y, r * 2 + 1, 1, rim);
      else {
        box(x - r, y, 1, 1, rim);
        box(x + r, y, 1, 1, rim);
      }
    }
    if (item === 'round') box(x - 2, 23, 1, 1, '#fff3cf');
    if (item !== 'round') line('#98e8f5', x - 2, 26, x + 1, 23);
  }
}

function head(pen, colors, a, role, gear, view, blink, sway) {
  const side = view === 1, rear = view === 2;
  const hat = gear.hat, covered = hat && hat !== 'none' && hat !== 'band' && hat !== 'ears';
  const cut = a.hairStyle;
  const cloth = [colors.b, colors.d, colors.f];
  const { box, line, oval } = pen;
  const first = covered ? 18 : 0;

  // Dedicated NPC heads matching public/characters.png proportions 1:1.
  if (role === 'professor') {
    if (!rear) face(pen, colors, a, side, blink);
    stamp(pen, colors, stamps.profHair[view]);
    if (!rear) glasses(pen, 'round', side);
    return;
  }
  if (role === 'captain') {
    stamp(pen, colors, stamps.capHair[view]);
    if (!rear) face(pen, colors, a, side, blink);
    if (!rear) stamp(pen, colors, stamps.capBeard[view]);
    stamp(pen, colors, stamps.capHat[view]);
    return;
  }
  if (role === 'master') {
    if (!rear) face(pen, colors, a, side, blink);
    // Layer headband UNDER spiky bangs so hair overlaps naturally (left col of image_e3642a.png).
    headgear(pen, 'band', [colors.b, colors.d, colors.f], side, rear);
    if (side || rear) {
      const x = side ? 44 : 31;
      stamp(pen, colors, stamps.ties[side ? 0 : 1], x - 2, 19, {
        motion(u, v) { return [u + (v > 24 ? sway : 0), v]; }
      });
      oval(x, 19, 2, 2, cloth, outline);
    }
    stamp(pen, colors, stamps.masterHair[view]);
    return;
  }

  // Per-style skull-hugging backing (NO giant bowling-ball oval under fade or bob!).
  if (!covered && cut !== 'fade') {
    const rx = cut === 'bob' ? 11 : cut === 'bun' ? 10 : 12;
    const ry = cut === 'bob' ? 9 : cut === 'bun' ? 9 : 10;
    oval(32, 18, rx, ry, [colors[2], colors[3], colors[4]], outline);
  } else if (covered) {
    box(20, 18, 24, 6, colors[3]);
    box(22, 23, 20, 3, colors[2]);
  }
  if ((rear || side) && cut !== 'fade') {
    const x = side ? 36 : 32;
    oval(x, rear ? 26 : 24, side ? 5 : 9, rear ? 6 : 5, [colors[1], colors[2], colors[3]], outline);
  }
  // Natural Side-view hairline/bang fill under spiky/curly hair so no bald forehead strip shows!
  if (!covered && side && (cut === 'spikes' || cut === 'curls' || cut === 'tuft')) {
    box(20, 15, 11, 5, colors[3]);
    box(20, 18, 6, 2, colors[2]);
  }
  // Back hair layers (side/back tails and twin braids) drawn BEFORE face.
  // Safeguard #1: NEVER horizontally clip Side/Back tails sweeping behind hats!
  if (cut === 'pony' && side) {
    stamp(pen, colors, stamps.tail[1], sway ? 1 : 0, covered ? 6 : 0, { from: first });
    oval(40, covered ? 20 : 14, 2, 2, cloth, outline);
  }
  if (cut === 'braids' && side) {
    stamp(pen, colors, stamps.braid[0], 39 + (sway ? 1 : 0), 21, { from: first });
  }
  if (cut === 'braids' && rear) {
    for (const x of [17, 40]) {
      stamp(pen, colors, stamps.braid[0], x + (sway ? 1 : 0), 21, { from: first });
    }
  }
  if (!rear) face(pen, colors, a, side, blink);

  // View-aware hat-tuck mask:
  // - Front view (view === 0): tuck horizontally inside x ∈ [20, 43] so Bob/Braids/Curls/Waves NEVER balloon out!
  // - Side view (view === 1): tuck crown/temple rows (y <= 25) so curls don't spike behind Beanie while tails sweep free!
  // - Back view (view === 2): tuck upper crown rows (y <= 22).
  const isLongBack = cut === 'waves' || cut === 'twintails' || cut === 'halfup';
  const tuckOpts = covered ? {
    from: first,
    clipX: [20, 43],
    clipYMax: view === 0 ? (isLongBack ? 26 : 63) : (view === 1 && !isLongBack ? 25 : 22)
  } : { from: first };
  const style = cut === 'pony' || cut === 'braids' ? 'part' : cut;
  stamp(pen, colors, stamps[style][view], 0, 0, tuckOpts);

  // Symmetric twin braids in Front view fall neatly over BOTH shoulders!
  if (cut === 'braids' && !side && !rear) {
    for (const x of [15, 39]) {
      stamp(pen, colors, stamps.braid[0], x + (sway ? 1 : 0), 24, { from: Math.max(first, 24) });
    }
  }

  if (rear && cut === 'pony') {
    stamp(pen, colors, stamps.tail[2], sway ? 1 : 0, covered ? 5 : 0, { from: first });
    oval(32, covered ? 20 : 15, 4, 2, cloth, outline);
  }
  // Field Band (rows 16..20): wrap around forehead WITH natural hair bangs layered OVER parts of it!
  if (hat === 'band') {
    headgear(pen, hat, cloth, side, rear);
    if (side || rear) {
      const x = side ? 43 : 31;
      stamp(pen, colors, stamps.ties[side ? 0 : 1], x - 2, 19, {
        motion(u, v) { return [u + (v > 24 ? sway : 0), v]; }
      });
      oval(x, 19, 2, 2, cloth, outline);
    } else {
      // Re-layer front bangs strictly inside rows 16..20 over the band (authentic Sprinter style!)
      stamp(pen, colors, stamps[style][0], 0, 0, { from: 16, through: 20, clipX: [23, 40] });
    }
  } else if (hat === 'cap') {
    stamp(pen, colors, stamps.cap[view]);
  } else {
    headgear(pen, hat, cloth, side, rear);
  }
  if (!rear) glasses(pen, gear.eyewear, side);
}

// Soft, subtle pixel rim shimmer hugging the outer silhouette (replaces chunky '+' crosses).
function paintAura(ctx, alphaMask, sway) {
  const step = sway ? 1 : 0;
  ctx.fillStyle = '#fff5b8';
  for (let y = 4; y < 60; y++) {
    for (let x = 6; x < 58; x++) {
      if (alphaMask[y * 64 + x]) continue;
      const touching =
        alphaMask[(y - 1) * 64 + x] || alphaMask[(y + 1) * 64 + x] ||
        alphaMask[y * 64 + x - 1] || alphaMask[y * 64 + x + 1];
      if (!touching) continue;
      // Sparse soft rhythmic rim twinkle hugging the contour
      if ((x + y * 3 + step) % 5 === 0) {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#ffe98a' : '#fff7cf';
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
}

export function paintDoll(ctx, actor, dir, pose = 0, step = 0) {
  const a = actor.look;
  const role = actor.row >= 12 ? actor.id : null;
  const gear = a.equipped || { hat: role === 'sprinter' ? 'band' : 'none' };
  const view = dir === 'up' ? 2 : dir === 'down' ? 0 : 1;
  const sway = step ? (step === 1 ? 1 : -1) : Number(pose === 1);
  const track = gear.back === 'aura';
  const alphaMask = track ? new Uint8Array(4096) : null;
  const rawFill = ctx.fillRect.bind(ctx);
  if (track) {
    ctx.fillRect = (x, y, w, h) => {
      rawFill(x, y, w, h);
      for (let j = Math.max(0, y); j < Math.min(64, y + h); j++) {
        for (let i = Math.max(0, x); i < Math.min(64, x + w); i++) alphaMask[j * 64 + i] = 1;
      }
    };
  }
  const pen = pixelPen(ctx, dir === 'right', 0);
  const colors = palette(a);
  body(pen, colors, a, role, gear, view, step, sway);
  head(pixelPen(ctx, dir === 'right', sway ? 1 : 0), colors, a, role, gear, view, pose === 2, sway);
  if (track) {
    ctx.fillRect = rawFill;
    paintAura(ctx, alphaMask, sway);
  }
}

// Front and profile eye centers, neck height and forepaw height measured in
// each 96px cell. Rear accessories use the centered nape instead of the face.
export const FIT = {
  mossby:    [33,49,68,84, 20,49,67,83],
  cinder:    [36,42,59,83, 21,47,63,83],
  ripplet:   [34,46,65,84, 22,50,66,84],
  mossbell:  [34,36,54,81, 18,39,56,81],
  flintuff:  [31,29,48,80, 18,39,55,81],
  tideroll:  [26,39,55,82, 19,42,59,81],
  grovecrest:[30,29,44,81, 19,37,54,81],
  solram:    [33,31,48,80, 21,38,55,81],
  oceara:    [26,26,43,79, 19,36,52,80],
  dewkit:    [30,50,67,85, 24,48,65,84],
  dewmellow: [29,48,68,83, 21,48,65,82],
  thornip:   [24,53,72,85, 20,47,66,82],
  bramblet:  [24,55,72,84, 18,49,66,84],
  baskit:    [31,43,64,84, 18,40,60,82],
  sunscutt:  [26,49,65,84, 19,48,65,84],
  plumbit:   [41,43,59,81, 31,43,59,81],
  pebblord:  [42,43,58,78, 30,42,60,79],
  breezow:   [37,40,59,78, 23,38,56,78],
  galewing:  [28,44,60,80, 19,43,59,80],
  lumashell: [24,48,67,84, 21,48,65,84],
  lumaspire: [20,52,67,85, 16,55,68,85]
};

export function paintPartner(ctx, speciesId, item, dir) {
  const rear = dir === 'up', side = dir === 'left';
  const fit = FIT[speciesId];
  const i = side ? 4 : 0;
  const x = rear ? 47 : fit[i], eye = fit[i + 1], neck = fit[i + 2], feet = fit[i + 3];
  const { rect, gem, crown, sparkle, goggles } = brush(ctx);
  const head = Math.max(2, eye - 28);
  if (item === 'tiny') crown(Math.max(11, x), head);
  if (item === 'goggles') {
    if (rear) gem(x, eye - 7, 21, 3, ['#35243a', '#85442a', '#d18e48']);
    else goggles(x, eye - 6, side);
  }
  if (item === 'ribbon') {
    const cx = rear ? x : x + 11;
    gem(cx - 6, head + 9, 6, 5, red);
    gem(cx + 6, head + 9, 6, 5, red);
    gem(cx, head + 9, 3, 4, gold);
  }
  if (item === 'cuffs') {
    for (const dx of side ? [6, 24] : [-10, 10]) {
      gem(x + dx, feet - 3, 6, 4, steel);
      rect(x + dx - 1, feet - 5, 3, 4, gold[1]);
    }
  }
  if (item === 'bandana' || item === 'star') {
    const cloth = item === 'star' ? ['#31315f', '#6049c5', '#bc9ffe'] : red;
    const cx = x + (side ? 9 : 2);
    gem(cx, neck, 15, 4, cloth);
    for (let j = 0; j < 11; j++) {
      const mid = cx + (side ? -6 : 0);
      rect(mid - 10 + j, neck + j, 21 - j * 2, 1, ink);
      if (j < 9) rect(mid - 8 + j, neck + j, 17 - j * 2, 1, cloth[j > 5 ? 0 : 1]);
    }
    gem(cx + 14, neck + 2, 5, 3, cloth);
    if (item === 'star') sparkle(cx, neck + 3);
  }
}
