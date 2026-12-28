import { art } from './characterArt.js';
import { ACCENTS, EYES, HAIR_COLORS, SKIN, PANTS } from '../data/wardrobe.js';

const ink = '#26172e';
const gold = ['#98451c', '#ffb629', '#fff597'];
const steel = ['#444965', '#92abbd', '#e3fbff'];
const red = ['#821d3a', '#ec4149', '#ff9470'];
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

// Native 64px layer stamps. Skin, hair and cloth have independent shaded ramps.
// Warm shadows keep dark colors readable against the aubergine-brown contour.
const outline = '#210e1b';
const white = '#fffdf7';
function mix(from, to, weight) {
  const a = rgb(from.slice(1)), b = rgb(to.slice(1));
  return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * weight).toString(16).padStart(2, '0')).join('');
}

function palette(a) {
  const skin = SKIN[a.skinTone], hair = HAIR_COLORS[a.hairColor];
  const accent = ACCENTS[a.accentColor], pants = PANTS[a.pantsColor];
  const dark = a.skinTone === 'espresso' || a.skinTone === 'mahogany';
  const colors = { '#': outline, W: white };
  function ramp(keys, shades) {
    [...keys].forEach((k, i) => { colors[k] = shades[i]; });
  }
  ramp('osStT', [mix(skin,'#541323',.77), mix(skin,dark ? '#421323' : '#be5839',dark ? .43 : .40), skin,
    mix(skin,'#ffdfb0',dark ? .20 : .32), mix(skin,'#fff4cd',dark ? .31 : .43)]);
  const gleam = ['midnight','raven'].includes(a.hairColor) ? '#e2d6ff' : '#ffbd7d';
  ramp('123456789', [mix(hair,outline,.85), mix(hair,'#310f25',.64), mix(hair,'#391329',.50),
    mix(hair,'#45172b',.27), hair, mix(hair,gleam,.15), mix(hair,gleam,.32),
    mix(hair,gleam,.52), mix(hair,gleam,.71)]);
  ramp('abcdef', [mix(accent,outline,.64), mix(accent,'#381131',.38), accent,
    mix(accent,'#ffedc5',.15), mix(accent,'#fbffea',.31), mix(accent,'#ffffdf',.52)]);
  ramp('pqrRUV', [mix(pants,outline,.64),mix(pants,outline,.38),mix(pants,outline,.17),
    pants,mix(pants,'#e0c5eb',.16),mix(pants,'#fdd8fb',.32)]);
  ramp('LMNOPQ', ['#462333','#66312e','#914734','#aa6042','#cf8153','#ffc978']);
  ramp('zgGhHY', ['#6e2b21','#bd661e','#ec9824','#ffbd36','#ffdb5b','#fff5ab']);
  ramp('iIjJK', ['#0e3643','#0a545a','#128181','#25b7b6','#72e6d7']);
  ramp('lnmuvw', ['#72434b','#b38170','#d8ac99','#f3d4bd','#ffedd3','#fff9e8']);
  return colors;
}

// Decode once. The atlas above this renderer caches each completed animation frame.
const stamps = Object.fromEntries(Object.entries(art).map(([id, layers]) => [id,
  layers.map(([x,y,rows]) => ({ x, y, rows: rows.split('\n') }))]));

function stamp(pen, colors, layer, dx = 0, dy = 0, options = {}) {
  const { mirror, from = 0, through = 63, motion, widen } = options;
  const { x, y, rows } = layer;
  for (let j = 0; j < rows.length; j++) {
    const line = rows[j], py = y + j + dy;
    if (py < from || py > through) continue;
    for (let i = 0; i < line.length; i++) {
      if (line[i] === '.') continue;
      const px = (mirror ? 63 - x - i : x + i) + dx;
      const [u,v] = motion ? motion(px,py) : [px,py];
      // Extend the two center columns to fill the seam on broader builds.
      const width = widen && (px === 31 || px === 32) ? 1 + Math.abs(u-px) : 1;
      pen.box(width > 1 ? Math.min(px,u) : u,v,width,1,colors[line[i]]);
    }
  }
}

function body(pen, colors, a, role, gear, view, step, sway) {
  const side = view === 1, rear = view === 2;
  const outfit = role || gear.outfit;
  const build = (a.gender === 'girl' ? -1 : 0) +
    (a.bodyType === 'lean' ? -1 : a.bodyType === 'broad' ? 1 : 0);
  const { shape, line, box, oval } = pen;
  const { back } = gear;
  const cape = back === 'cape' ? red : outfit === 'cloak' ? [colors.a,colors.c,colors.e] : null;
  function mantle() {
    const x = side ? 39 : 32, end = x + (side ? 6 : 0) + sway, w = side ? 6 : 14;
    shape(cape[0],outline, x-6,34,x+5,34,end+w,54,end+3,53,end-2,55,end-w,54);
    shape(cape[1],null,x-4,35,x+3,35,end+w-3,51,end+3,49,end-1,52,end-w+3,51);
    line(cape[2],x-4,37,end-w+3,50);
    line(gold[1],end-w+1,52,end+w-2,52);
    line(cape[0],x+1,42,end+3,51);
  }
  if (cape && !rear) mantle();
  box(27,29,side ? 6 : 10,7,outline);
  box(28,30,side ? 4 : 8,5,colors.s);
  if (side && back === 'pack') stamp(pen,colors,stamps.pack[1]);
  // Recolor only the uniform. The cap insignia and other layers use the
  // original linen ramp even when the jacket is metallic or dyed.
  const fabric = outfit === 'armor' ? { ...colors,
    l: '#3d2c4e', n: '#605875', m: '#8c8ca5', u: '#9aaac1', v: '#d1e7ee', w: '#fffaff'
  } : outfit === 'track' ? { ...colors,
    l: colors.a, n: colors.b, m: colors.c, u: colors.d, v: colors.e, w: colors.f
  } : colors;
  const costume = role || outfit === 'gi' ? stamps[outfit] : stamps.jacket;
  // Adjust the seam inside the torso, keeping the full sleeve and shoe details.
  const offset = role === 'lifter' ? 3 : role === 'monk' ? 2 : 0;
  function motion(x,y) {
    const sign = x < 32 ? -1 : 1;
    if (y < 50) {
      const dx = build > 0 ? build : Math.min(Math.abs(x-31.5)-.5,Math.abs(build));
      // Carry the sleeve width through the cuffs and hands. Ease only the
      // waist back to the fixed leg anchors so lean builds keep whole fists.
      const inset = Math.abs(x-31.5) < 8 ? Math.max(0,y-46) : 0;
      x += sign * Math.sign(build) * Math.max(0,dx-inset);
      y += Math.max(0,offset - Math.max(0,Math.floor((y-35)/3)));
    } else if (step) {
      const forward = sign === (step === 1 ? 1 : -1);
      if (forward) y -= Math.round(3*Math.min(1,(y-49)/7));
    }
    return [x,y];
  }
  const widen = build > 0;
  if (side && step) {
    // Swing a single boot on each leg, drawing the far leg first.
    const legArt = costume === stamps.jacket ? stamps.stride[0] : costume[view];
    for (const leg of [-1,1]) {
      const swing = leg * (step === 1 ? 1 : -1);
      stamp(pen,fabric,legArt,0,0,{from:50, motion(x,y) {
        const reach = Math.min(1,(y-50)/7);
        return [x + swing*Math.round(4*reach),y - (swing > 0 ? Math.round(3*reach) : 0)];
      }});
    }
    stamp(pen,fabric,costume[view],0,0,{ motion, widen, through:50 });
  } else stamp(pen,fabric,costume[view],0,0,{ motion, widen });
  if (outfit === 'track') stamp(pen,colors,stamps.track[view],0,0,{ motion });
  if (outfit === 'armor') {
    if (!side) stamp(pen,fabric,stamps.armor[0]);
    for (const x of side ? [27] : [18-build,36+build]) stamp(pen,fabric,stamps.armor[1],x,34);
  }
  if (cape && rear) mantle();
  if (back === 'pack' && side) {
    line(outline,27,35,27,42);
    line(colors.N,28,35,28,42);
    box(26,39,4,4,outline);
    box(27,40,2,2,colors.H);
  }
  if (back === 'pack' && !side) {
    stamp(pen,colors,stamps.pack[view]);
    if (!rear) stamp(pen,colors,stamps.pack[0],0,0,{mirror:true});
  }
  if (back === 'scarf' || outfit === 'cloak') {
    if (rear || side) stamp(pen,colors,stamps.flag[0],side ? 36 : 40,33+sway);
    stamp(pen,colors,stamps.scarf[view]);
  }
  if (back === 'charm') {
    const x = side ? 29 : 32;
    line(gold[1],x-4,34,x,39);
    line(gold[1],x,39,x+4,34);
    box(x-3,39,7,2,outline);
    for (const d of [-3,3]) oval(x+d,40,1,2,gold);
  }
}

function face(pen, colors, a, side, blink) {
  const { box, line } = pen;
  const girl = a.gender === 'girl', eye = EYES[a.eyeColor];
  const blush = mix(colors.t,'#ff5267',girl ? .50 : .34);
  const smile = mix(colors.S, '#761830', .76);
  const dark = a.skinTone === 'espresso' || a.skinTone === 'mahogany';
  const widths = girl ? [11,11,11,11,11,11,11,11,11,11,11,10,9,7,5,3] :
    [11,11,11,11,11,11,11,11,11,11,11,11,10,8,6,3];
  widths.forEach((w,j) => {
    const y = j+18;
    const left = side ? [20,20,20,20,20,20,20,20,20,20,19,19,20,21,22,24][j] : 32-w;
    const right = side ? [36,36,36,36,36,36,36,36,36,36,35,34,32,30,29,27][j] : 31+w;
    const edge = j >= 12 ? 2 : 1;
    box(left-edge,y,right-left+1+edge*2,1,outline);
    if (j===15) return;
    box(left,y,right-left+1,1,j<2 || j===14 ? colors.s : colors.S);
    if (j===14) box(left+1,y,right-left-1,1,colors.t);
    if (j>=2 && j<14) {
      box(left+1,y,right-left-1,1,j < 4 || j === 13 ? colors.S : colors.t);
      box(right-1,y,2,1,colors.s);
      if (j===13) box(left,y,1,1,colors.s);
      if (j===12) box(left+2,y,2,1,colors.T);
    }
  });
  for (const x of side ? [34] : [19,44]) {
    const d = x<31 ? 1 : -1;
    for (let j=0;j<7;j++) {
      const r = [1,2,2,2,2,1,0][j];
      box(x-r,23+j,r*2+1,1,outline);
      if (r) box(x-r+1,23+j,r*2-1,1,j===1 ? colors.T : colors.t);
    }
    box(x,25,1,2,colors.o);
    box(x+d,25,1,1,colors.s);
  }
  for (const x of side ? [24] : [26,37]) {
    const d = x<31 ? -1 : 1;
    const brow = girl ? colors[3] : colors[1];
    line(brow,x-2*d,21,x+d,20);
    box(x+d-(d<0?1:0),20,2,1,brow);
    if (!girl) {
      line(brow,x-2*d,22,x+2*d,20);
      line(brow,x-2*d,21,x+2*d,19);
    }
    box(x+2*d-1,28,3,1,blush);
    if (girl) box(x+2*d,29,2,1,blush);
    if (blink) {
      line(outline,x-2,25,x+2,25);
      box(x+3*d,24,1,1,outline);
      continue;
    }
    // Use the same local offsets for both irises, pupils and catchlights.
    const top = girl ? 22 : 23;
    const center = side ? x-1 : x;
    line(outline,x-2,top-1,x+2,top-1);
    box(x-3,top,7,1,outline);
    box(x-3,top+1,7,26-top,white);
    box(x-2,27,5,1,white);
    box(x+3*d,top,1,2,outline);
    if (girl) {
      box(x+4*d,top-1,1,1,outline);
      box(x+3*d,top-2,1,1,outline);
    }
    const pupil = '#230f1c', ring = mix(eye,outline,.42);
    box(center-1,top,3,28-top,ring);
    box(center-1,top,3,26-top,pupil);
    box(center-1,26,3,1,eye);
    box(center,26,1,1,pupil);
    box(center-1,top,1,1,'#ffffff');
    box(center,27,1,1,mix(eye,'#ffd59c',.34));
    if (!side) {
      box(center-2,top,1,27-top,ring);
      box(center+2,top,1,27-top,ring);
      box(center-2,26,1,1,eye);
      box(center+2,26,1,1,eye);
    }
  }
  const x = side ? 24 : 32;
  box(x-2,31,4,1,dark ? colors.T : smile);
  box(x+2,30,1,1,dark ? colors.T : smile);
  if (!side) box(x-3,30,1,1,dark ? colors.T : smile);
  box(x-1,29,1,1,colors.T);
}

function headgear({ box, shape, oval, line }, hat, cloth, side, rear) {
  if (hat === 'none' || !hat) return;
  const [dark, base, light] = hat === 'helm' ? steel : cloth;
  const center = side ? 25 : 32;
  if (hat === 'band') {
    shape(base,ink,18,17,27,16,39,16,46,18,45,20,37,19,27,19,18,20);
    line(light,21,18,32,17);
    if (!rear) box(center-1,17,3,2,gold[1]);
    else oval(33,18,3,2,cloth);
    return;
  }
  if (hat === 'crown') {
    shape(gold[1],ink,19,18,18,8,25,13,27,8,30,11,32,5,36,12,39,8,40,13,46,8,45,19,32,18);
    box(20,15,25,2,gold[0]);
    box(21,15,22,1,gold[2]);
    for (const x of [19,32,45]) oval(x,x === 32 ? 5 : 8,2,2,gold);
    oval(center,15,3,3,red);
    return;
  }
  if (hat === 'ears') {
    oval(32,15,13,5,cloth);
    for (const x of [22,42]) {
      shape(dark,ink,x-6,17,x-2,5,x+6,15);
      shape('#f68993',null,x-4,15,x-2,9,x+2,14);
    }
    line(light,22,17,41,17);
    return;
  }
  shape(base,ink,17,19,18,12,22,7,28,5,36,5,42,7,46,12,47,19,42,20,32,18,22,20);
  shape(dark,null,36,6,42,9,45,13,46,18,40,17,39,11);
  line(light,20,12,24,8);
  line(light,24,8,30,6);
  if (hat === 'beanie') {
    oval(32,5,5,4,['#ad815d','#ffeec4','#fff']);
    shape(base,ink,17,15,29,14,46,15,47,20,34,18,18,20);
    for (let x = 20; x < 46; x += 3) box(x,16,1,2,dark);
  } else {
    box(18,17,28,3,ink);
    box(19,17,26,1,light);
    shape(gold[1],ink,center-2,6,center+1,4,center+3,17,center,20,center-2,17);
    box(center,7,1,9,gold[2]);
    for (const x of side ? [39] : [18,46]) {
      shape(steel[1],ink,x-2,19,x+2,19,x+2,26,x,29,x-2,26);
      box(x-1,20,1,5,steel[2]);
    }
  }
}

function glasses(pen, item, side) {
  const { box, line } = pen;
  if (item === 'bandage') {
    const x = side ? 27 : 36;
    box(x,29,5,2,'#fff5d0');
    box(x+2,29,1,2,'#c87e60');
  }
  if (!['round','shades','visor'].includes(item)) return;
  const rim = item === 'round' ? '#623324' : outline;
  if (side) line(rim,28,25,34,24);
  else box(30,25,4,1,rim);
  for (const x of side ? [24] : [26,37]) {
    for (let dy=-4;dy<=4;dy++) {
      const r = [4,4,4,3,2][Math.abs(dy)];
      const y = 25+dy;
      if (item !== 'round') box(x-r,y,r*2+1,1,item === 'visor' ? '#3687a5' : '#282744');
      if (Math.abs(dy) === 4) box(x-r,y,r*2+1,1,rim);
      else {
        box(x-r,y,1,1,rim);
        box(x+r,y,1,1,rim);
      }
    }
    box(x-3,22,1,1,'#ffe09c');
    if (item !== 'round') line('#98effa',x-2,26,x+1,23);
  }
}

function head(pen, colors, a, gear, view, blink, sway) {
  const side = view === 1, rear = view === 2;
  const hat = gear.hat, covered = hat && hat !== 'none' && hat !== 'band';
  const cut = a.hairStyle;
  const cloth = [colors.b,colors.d,colors.f];
  const { box, line, oval } = pen;
  const first = covered ? 18 : 0;
  // Close the back of the head under the individual fringe and nape layers.
  if (!covered) oval(32,19,13,12,[colors[2],colors[3],colors[4]],outline);
  else {
    box(19,18,26,7,colors[3]);
    box(21,24,22,4,colors[2]);
  }
  if (rear || side) {
    // Nape follows the profile instead of cutting off at the jaw.
    const x = side ? 37 : 32;
    oval(x,25,side ? 6 : 10,6,[colors[1],colors[2],colors[3]],outline);
    for (let i=-1;i<=1;i++) line(colors[1],x+3*i,28,x+3*i+1,31-Math.abs(i));
  }
  if (cut === 'pony' && !rear) {
    const x = side ? 41 : 36;
    stamp(pen,colors,stamps.tail[0],x+sway,covered ? 18 : 10,{from:first});
    if (side) oval(44,covered ? 21 : 14,3,3,cloth);
  }
  if (cut === 'braids') {
    for (const x of side ? [39] : [15,39]) stamp(pen,colors,stamps.braid[0],x+sway,21);
  }
  if (!rear) face(pen,colors,a,side,blink);
  const style = cut === 'pony' || cut === 'braids' ? 'part' : cut;
  stamp(pen,colors,stamps[style][view],0,0,{ from:first });
  if (rear && cut === 'pony') {
    stamp(pen,colors,stamps.tail[0],24+sway,covered ? 20 : 14);
    oval(31,covered ? 22 : 15,5,2,cloth);
  }
  if (hat === 'cap') stamp(pen,colors,stamps.cap[view]);
  else headgear(pen,hat,cloth,side,rear);
  if (hat === 'band') {
    if (side || rear) {
      const x = side ? 44 : 31;
      stamp(pen,colors,stamps.ties[side ? 0 : 1],x-2,19,{motion(u,v) {
        return [u+(v>24 ? sway : 0),v];
      }});
      oval(x,19,2,2,cloth);
    } else if (cut === 'spikes' || cut === 'tuft') {
      // A loose forelock over the band.
      line(colors[1],28,15,32,21);
      line(colors[4],29,15,32,20);
      line(colors[5],30,15,32,19);
      box(31,15,2,4,colors[3]);
    }
  }
  if (!rear) glasses(pen,gear.eyewear,side);
}

export function paintDoll(ctx, actor, dir, pose = 0, step = 0) {
  const a = actor.look;
  const role = actor.row >= 12 ? actor.id : null;
  const gear = a.equipped || { hat: role === 'sprinter' ? 'band' : 'none' };
  const view = dir === 'up' ? 2 : dir === 'down' ? 0 : 1;
  const sway = step ? (step === 1 ? 1 : -1) : Number(pose === 1);
  const pen = pixelPen(ctx,dir === 'right',0);
  const colors = palette(a);
  body(pen,colors,a,role,gear,view,step,sway);
  head(pixelPen(ctx,dir === 'right',sway ? 1 : 0),colors,a,gear,view,pose === 2,sway);
  if (gear.back === 'aura') {
    for (const [x,y] of [[11,31-sway*2],[53,16+sway*2],[48,49-sway]]) {
      pen.box(x-1,y-4,3,9,gold[1]);
      pen.box(x-4,y-1,9,3,gold[1]);
      pen.box(x-1,y-1,3,3,gold[2]);
    }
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
