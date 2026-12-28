const ink = '#261119';
const gold = ['#8f3e19', '#f7b32b', '#fff3a1'];
const steel = ['#3b415c', '#8ea6ba', '#e6f8ff'];
const red = ['#7e1b33', '#e23e46', '#ff8e6b'];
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
