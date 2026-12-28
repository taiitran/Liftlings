import { CAMP_DECOR } from '../data/creatures.js';

export const TILE_SIZE = 16;
export const MAP_COLS = 16;
export const MAP_ROWS = 10;

// Tile IDs
export const T = {
  GRASS: 0,
  PATH: 1,
  WATER: 2,
  TREE: 3,
  PIER: 4,
  FLOWER: 5,
  STONE: 6,
  WALL: 7,
  SAND: 8,
  BRIDGE: 9
};

export const SOLID_TILES = new Set([T.WATER, T.TREE, T.WALL]);

export const MAP_PALETTES = {
  verdant: {
    grass: '#68b458',
    grassAlt: '#5ea84f',
    grassHighlight: '#83d06d',
    path: '#e4c98e',
    pathEdge: '#c8a666',
    water: '#3689c7',
    waterLight: '#60b8eb',
    waterDeep: '#24669c',
    treeLeaf: '#2b7a44',
    treeLight: '#49a85a',
    treeDark: '#1c4f31',
    trunk: '#6e472b',
    pier: '#a67449',
    pierDark: '#754d2b',
    stone: '#b8bec2',
    stoneDark: '#8b939b',
    sand: '#eedb9e',
    flowerA: '#ffdf5e',
    flowerB: '#ff7fa0',
    roof: '#c84b3e',
    roofLight: '#ea6c56',
    roofDark: '#8e2d25',
    wall: '#f5ecd2',
    wallShadow: '#d9caa2',
    dojoRoof: '#256b60',
    dojoRoofLight: '#3fa08f',
    dojoRoofDark: '#15443e'
  },
  cinder: {
    grass: '#9b7b57',
    grassAlt: '#8c6d4b',
    grassHighlight: '#b3946e',
    path: '#d7bfa0',
    pathEdge: '#ad906c',
    water: '#d45a2d',
    waterLight: '#f59842',
    waterDeep: '#913318',
    treeLeaf: '#6d3f2e',
    treeLight: '#a65e3b',
    treeDark: '#47261c',
    trunk: '#3c2924',
    pier: '#8f694b',
    pierDark: '#5e422c',
    stone: '#8f8884',
    stoneDark: '#635c59',
    sand: '#e3c093',
    flowerA: '#ffaa44',
    flowerB: '#ff5d38',
    roof: '#7d2f24',
    roofLight: '#b34834',
    roofDark: '#4d1a14',
    wall: '#eee2d1',
    wallShadow: '#ccbaa1',
    dojoRoof: '#4d3a36',
    dojoRoofLight: '#75564d',
    dojoRoofDark: '#2c201e'
  },
  gale: {
    grass: '#59a68b',
    grassAlt: '#4f997f',
    grassHighlight: '#79c4a8',
    path: '#e3dbc1',
    pathEdge: '#bcae8c',
    water: '#2b78bf',
    waterLight: '#6cc8f5',
    waterDeep: '#1d4f8a',
    treeLeaf: '#266d78',
    treeLight: '#419ba3',
    treeDark: '#194752',
    trunk: '#69503d',
    pier: '#a88966',
    pierDark: '#755b40',
    stone: '#c2ced6',
    stoneDark: '#92a1ad',
    sand: '#f2e8bf',
    flowerA: '#ffffff',
    flowerB: '#7ad7ff',
    roof: '#2d6ea3',
    roofLight: '#4e9bd4',
    roofDark: '#1c466b',
    wall: '#f5f5ee',
    wallShadow: '#d3d7d1',
    dojoRoof: '#1f5682',
    dojoRoofLight: '#3d86bd',
    dojoRoofDark: '#123352'
  },
  timber: {
    grass: '#7ba34c',
    grassAlt: '#6f9543',
    grassHighlight: '#97bf62',
    path: '#d6b282',
    pathEdge: '#ad8453',
    water: '#3a8ba1',
    waterLight: '#72bfd1',
    waterDeep: '#245e70',
    treeLeaf: '#4a6b31',
    treeLight: '#74964c',
    treeDark: '#2f451f',
    trunk: '#694025',
    pier: '#96653d',
    pierDark: '#694324',
    stone: '#b0a695',
    stoneDark: '#827868',
    sand: '#e8d0a0',
    flowerA: '#ffcf5c',
    flowerB: '#e69a5c',
    roof: '#8c4c2e',
    roofLight: '#b86c44',
    roofDark: '#592e1b',
    wall: '#f2e4c9',
    wallShadow: '#cfbc99',
    dojoRoof: '#5c422a',
    dojoRoofLight: '#876442',
    dojoRoofDark: '#3b2818'
  },
  starlit: {
    grass: '#4c756c',
    grassAlt: '#436961',
    grassHighlight: '#67998d',
    path: '#d8cfe8',
    pathEdge: '#ab9ec4',
    water: '#2b3e78',
    waterLight: '#5a78bd',
    waterDeep: '#1a264d',
    treeLeaf: '#3b4a7a',
    treeLight: '#6174ad',
    treeDark: '#252f52',
    trunk: '#4e3f5c',
    pier: '#8b7396',
    pierDark: '#5c4966',
    stone: '#c7c2d6',
    stoneDark: '#928ca6',
    sand: '#dcd2e8',
    flowerA: '#ffe885',
    flowerB: '#b99cff',
    roof: '#5a438a',
    roofLight: '#8066b8',
    roofDark: '#38275c',
    wall: '#f0eaf7',
    wallShadow: '#ccc1db',
    dojoRoof: '#3c2e6b',
    dojoRoofLight: '#6452a3',
    dojoRoofDark: '#231942'
  }
};

export function createGrid(fill = T.GRASS) {
  return Array.from({ length: MAP_ROWS }, () => Array(MAP_COLS).fill(fill));
}

function paintRect(grid, x, y, w, h, tile) {
  for (let r = y; r < y + h; r++) {
    for (let c = x; c < x + w; c++) {
      if (r >= 0 && r < MAP_ROWS && c >= 0 && c < MAP_COLS) grid[r][c] = tile;
    }
  }
}

export function createGroveCampMap(placedDecorIds = [], rivalName = 'Koa') {
  const tiles = createGrid(T.GRASS);

  // Border trees
  paintRect(tiles, 0, 0, MAP_COLS, 1, T.TREE);
  paintRect(tiles, 0, 0, 1, 7, T.TREE);
  paintRect(tiles, MAP_COLS - 1, 0, 1, 7, T.TREE);
  tiles[1][1] = T.TREE;
  tiles[1][14] = T.TREE;
  tiles[2][14] = T.TREE;

  // Southern coastline & water
  paintRect(tiles, 0, 7, MAP_COLS, 1, T.SAND);
  paintRect(tiles, 0, 8, MAP_COLS, 2, T.WATER);
  // Extra sandy curve
  tiles[6][0] = T.SAND;
  tiles[6][15] = T.SAND;

  // Wooden ferry dock extending into south water
  paintRect(tiles, 6, 7, 3, 2, T.PIER);
  tiles[9][7] = T.WATER;

  // Training Hall footprint (solid building walls at cols 2..5, rows 1..2)
  paintRect(tiles, 2, 1, 4, 2, T.WALL);
  // Courtyard stone in front of Training Hall
  paintRect(tiles, 2, 3, 4, 1, T.STONE);

  // Dojo Plaza stone center
  paintRect(tiles, 6, 4, 4, 2, T.STONE);

  // Dirt paths connecting landmarks
  paintRect(tiles, 4, 4, 3, 1, T.PATH);
  paintRect(tiles, 7, 0, 1, 7, T.PATH);
  paintRect(tiles, 9, 4, 4, 1, T.PATH);
  paintRect(tiles, 10, 5, 2, 1, T.PATH);

  // Meadow flowers
  const flowers = [[1, 3], [1, 5], [2, 6], [5, 6], [9, 2], [13, 2], [13, 5], [14, 4], [10, 2], [12, 6]];
  for (const [fx, fy] of flowers) tiles[fy][fx] = T.FLOWER;

  const props = [
    { id: 'training-hall', type: 'hall', x: 2, y: 1, w: 4, h: 2 },
    { id: 'dojo-board', type: 'board', x: 8, y: 2, solid: true },
    { id: 'match-table', type: 'table', x: 11, y: 3, solid: true },
    { id: 'campfire', type: 'campfire', x: 12, y: 5, solid: true },
    { id: 'ferry-boat', type: 'boat', x: 7, y: 9 },
    { id: 'trophy-post', type: 'trophy', x: 2, y: 5, solid: true },
    { id: 'lantern-l', type: 'lantern', x: 6, y: 7 },
    { id: 'lantern-r', type: 'lantern', x: 8, y: 7 },
    { id: 'plaza-gate', type: 'plaza-gate', x: 7, y: 0 },
    { id: 'rival-koa', type: 'rival', x: 11, y: 5, solid: true, label: rivalName }
  ];

  // Append placed Camp Decorations purchased with Hearts
  const placedSet = new Set(Array.isArray(placedDecorIds) ? placedDecorIds : []);
  for (const dec of CAMP_DECOR) {
    if (placedSet.has(dec.id)) {
      props.push({
        id: `decor-${dec.id}`,
        type: `decor-${dec.id}`,
        x: dec.tile.x,
        y: dec.tile.y,
        solid: false,
        isDecor: true
      });
    }
  }

  // Interactable tiles (walk up to & tap/interact, or tap directly to walk beside & interact)
  const interactables = [
    {
      id: 'training-hall',
      action: 'train',
      label: 'Train',
      title: 'Training Hall',
      x: 4,
      y: 2,
      triggerTiles: [{ x: 3, y: 3 }, { x: 4, y: 3 }]
    },
    {
      id: 'dojo-board',
      action: 'board',
      label: 'Board',
      title: 'Dojo Board',
      x: 8,
      y: 2,
      triggerTiles: [{ x: 8, y: 3 }, { x: 7, y: 2 }, { x: 9, y: 2 }]
    },
    {
      id: 'match-table',
      action: 'match',
      label: 'Match',
      title: 'Meadow Match Table',
      x: 11,
      y: 3,
      triggerTiles: [{ x: 11, y: 4 }, { x: 10, y: 3 }, { x: 12, y: 3 }]
    },
    {
      id: 'rival-koa',
      action: 'rival',
      label: rivalName,
      title: 'Rival ' + rivalName,
      x: 11,
      y: 5,
      triggerTiles: [{ x: 10, y: 5 }, { x: 11, y: 4 }, { x: 11, y: 6 }]
    },
    {
      id: 'trophy-post',
      action: 'card',
      label: 'Badges',
      title: 'Trophy Post',
      x: 2,
      y: 5,
      triggerTiles: [{ x: 2, y: 6 }, { x: 3, y: 5 }, { x: 2, y: 4 }, { x: 1, y: 5 }]
    },
    {
      id: 'plaza-gate',
      action: 'plaza',
      label: 'Plaza',
      title: 'Grove Plaza',
      x: 7,
      y: 0,
      triggerTiles: [{ x: 7, y: 0 }, { x: 7, y: 1 }, { x: 6, y: 1 }, { x: 8, y: 1 }]
    },
    {
      id: 'ferry-dock',
      action: 'ferry',
      label: 'Ferry',
      title: 'Ferry Dock',
      x: 7,
      y: 8,
      triggerTiles: [{ x: 7, y: 8 }, { x: 6, y: 8 }, { x: 8, y: 8 }, { x: 7, y: 7 }]
    }
  ];

  return {
    id: 'grove-camp',
    name: 'Grove Camp',
    theme: 'verdant',
    cols: MAP_COLS,
    rows: MAP_ROWS,
    tiles,
    props,
    interactables,
    spawn: { x: 7, y: 5, dir: 'down' }
  };
}

export function createIslandMap(region, weekIdx = 0, rivalName = 'Koa') {
  const safeW = Math.max(0, Math.min((region?.weeks?.length || 1) - 1, weekIdx));
  const badge = region?.badges?.[safeW] || { island: `Stage ${safeW + 1}`, master: 'Guide', name: 'Badge' };
  const theme = MAP_PALETTES[region?.theme] ? region.theme : 'verdant';
  const tiles = createGrid(T.GRASS);
  const variant = safeW % 3;

  // Water around outer edges to feel like an island
  paintRect(tiles, 0, 0, MAP_COLS, 1, T.WATER);
  paintRect(tiles, 0, 9, MAP_COLS, 1, T.WATER);
  paintRect(tiles, 0, 0, 1, MAP_ROWS, T.WATER);
  paintRect(tiles, 15, 0, 1, MAP_ROWS, T.WATER);

  // Sandy shore ring
  paintRect(tiles, 1, 1, MAP_COLS - 2, 1, T.SAND);
  paintRect(tiles, 1, 8, MAP_COLS - 2, 1, T.SAND);
  paintRect(tiles, 1, 1, 1, MAP_ROWS - 2, T.SAND);
  paintRect(tiles, 14, 1, 1, MAP_ROWS - 2, T.SAND);

  // Inner grassy plateau
  paintRect(tiles, 2, 2, MAP_COLS - 4, 6, T.GRASS);

  // Slight tree layout variation per week
  const treeSpots = variant === 0
    ? [[2, 2], [3, 2], [12, 2], [13, 2], [2, 6], [13, 6]]
    : variant === 1
      ? [[2, 2], [4, 2], [11, 2], [13, 2], [2, 4], [13, 3], [2, 6]]
      : [[2, 2], [3, 2], [12, 2], [13, 2], [2, 3], [13, 6], [11, 7]];
  for (const [tx, ty] of treeSpots) tiles[ty][tx] = T.TREE;

  // Dojo Sanctuary building at north center (cols 6..9, row 1..2)
  paintRect(tiles, 6, 1, 4, 2, T.WALL);
  // Dojo stone courtyard
  paintRect(tiles, 5, 3, 6, 2, T.STONE);

  // Main north-south trail + east wild route branch + west rival lookout
  paintRect(tiles, 7, 5, 2, 3, T.PATH);
  paintRect(tiles, 8, 5, 5, 1, T.PATH);
  paintRect(tiles, 3, 5, 4, 1, T.PATH);
  paintRect(tiles, 3, 6, 1, 1, T.PATH);

  // Return ferry pier at south
  paintRect(tiles, 6, 8, 3, 2, T.PIER);
  tiles[9][7] = T.WATER;

  // Flowers
  const flowers = [[5, 2], [10, 2], [4, 4], [11, 4], [5, 7], [10, 6], [12, 6], [4, 7]];
  for (const [fx, fy] of flowers) {
    if (tiles[fy][fx] === T.GRASS) tiles[fy][fx] = T.FLOWER;
  }

  // Optional tiny decorative pond on variant 2
  if (variant === 2) {
    tiles[7][12] = T.WATER;
    tiles[7][13] = T.WATER;
  }

  const masterLabel = String(badge.master || 'Master').split(/\s+/).slice(-1)[0];

  const props = [
    { id: 'dojo-hall', type: 'dojo', x: 6, y: 1, w: 4, h: 2 },
    { id: 'dojo-master', type: 'master', x: 7, y: 3, solid: true, label: masterLabel, masterName: badge.master || 'Master', theme },
    { id: 'wild-sign', type: 'wild-sign', x: 12, y: 4, solid: true },
    { id: 'island-rival', type: 'rival', x: 3, y: 6, solid: true, label: rivalName },
    { id: 'ferry-boat', type: 'boat', x: 7, y: 9 },
    { id: 'lantern-l', type: 'lantern', x: 6, y: 8 },
    { id: 'lantern-r', type: 'lantern', x: 8, y: 8 }
  ];

  const interactables = [
    {
      id: 'dojo-master',
      action: 'master',
      label: masterLabel,
      title: badge.master || 'Dojo Master',
      x: 7,
      y: 3,
      triggerTiles: [{ x: 7, y: 4 }, { x: 8, y: 3 }, { x: 6, y: 3 }]
    },
    {
      id: 'dojo-door',
      action: 'train',
      label: 'Train',
      title: 'Dojo Training',
      x: 8,
      y: 2,
      triggerTiles: [{ x: 8, y: 3 }, { x: 8, y: 4 }, { x: 9, y: 3 }]
    },
    {
      id: 'wild-route',
      action: 'wild-route',
      label: 'Wild',
      title: 'Wild Route Sign',
      x: 12,
      y: 4,
      triggerTiles: [{ x: 12, y: 5 }, { x: 11, y: 4 }, { x: 13, y: 4 }]
    },
    {
      id: 'island-rival',
      action: 'rival',
      label: rivalName,
      title: 'Rival ' + rivalName,
      x: 3,
      y: 6,
      triggerTiles: [{ x: 3, y: 5 }, { x: 4, y: 6 }, { x: 3, y: 7 }]
    },
    {
      id: 'return-camp',
      action: 'return-camp',
      label: 'Camp',
      title: 'Ferry to Grove Camp',
      x: 7,
      y: 8,
      triggerTiles: [{ x: 7, y: 8 }, { x: 6, y: 8 }, { x: 8, y: 8 }, { x: 7, y: 7 }]
    }
  ];

  return {
    id: 'island',
    regionId: region?.id || 'back-to-bodybuilding-v1',
    weekIdx: safeW,
    name: badge.island || `Stage ${safeW + 1}`,
    badgeName: badge.name || 'Badge',
    masterName: badge.master || 'Master',
    theme,
    cols: MAP_COLS,
    rows: MAP_ROWS,
    tiles,
    props,
    interactables,
    spawn: { x: 7, y: 7, dir: 'up' }
  };
}

export function createGrovePlazaMap(titan = null) {
  const tiles = createGrid(T.GRASS);

  // Cozy tree border around the sunlit plaza
  paintRect(tiles, 0, 0, MAP_COLS, 1, T.TREE);
  paintRect(tiles, 0, 0, 1, MAP_ROWS, T.TREE);
  paintRect(tiles, MAP_COLS - 1, 0, 1, MAP_ROWS, T.TREE);
  paintRect(tiles, 0, MAP_ROWS - 1, MAP_COLS, 1, T.TREE);

  // Wide stone plaza courtyard so Trainers & Liftlings have plenty of space
  paintRect(tiles, 2, 2, 12, 7, T.STONE);
  // Central walkway from south Camp Gate up to north Raid Shrine
  paintRect(tiles, 7, 1, 2, 9, T.PATH);
  tiles[9][7] = T.PATH;
  tiles[9][8] = T.PATH;
  tiles[2][7] = T.STONE;
  tiles[2][8] = T.STONE;

  // Decorative flowers framing the corners
  const flowers = [[1, 1], [2, 1], [13, 1], [14, 1], [1, 8], [14, 8], [1, 4], [14, 4], [1, 6], [14, 6]];
  for (const [fx, fy] of flowers) {
    if (tiles[fy][fx] === T.GRASS) tiles[fy][fx] = T.FLOWER;
  }

  const props = [
    { id: 'raid-shrine', type: 'raid-shrine', x: 7, y: 2, w: 2, h: 1, solid: true, titanType: titan?.type || 'Leaf' },
    { id: 'plaza-fountain', type: 'fountain', x: 7, y: 5, w: 2, h: 1, solid: true },
    { id: 'guild-board', type: 'guild-board', x: 3, y: 3, solid: true },
    { id: 'camp-gate', type: 'plaza-gate', x: 7, y: 9 },
    { id: 'lantern-nw', type: 'lantern', x: 6, y: 2 },
    { id: 'lantern-ne', type: 'lantern', x: 9, y: 2 },
    { id: 'lantern-sw', type: 'lantern', x: 6, y: 8 },
    { id: 'lantern-se', type: 'lantern', x: 9, y: 8 },
    { id: 'plaza-bench-e', type: 'decor-clover-bench', x: 12, y: 3, solid: false },
    { id: 'plaza-banner-w', type: 'decor-starlit-banner', x: 2, y: 2, solid: false },
    { id: 'plaza-banner-e', type: 'decor-starlit-banner', x: 13, y: 2, solid: false }
  ];

  const interactables = [
    {
      id: 'raid-shrine',
      action: 'raid',
      label: 'Titan',
      title: titan ? titan.name : 'Raid Shrine',
      x: 7,
      y: 2,
      triggerTiles: [{ x: 7, y: 3 }, { x: 8, y: 3 }, { x: 6, y: 2 }, { x: 9, y: 2 }]
    },
    {
      id: 'guild-board',
      action: 'account',
      label: 'Guild',
      title: 'Guild Account & Sync',
      x: 3,
      y: 3,
      triggerTiles: [{ x: 3, y: 4 }, { x: 4, y: 3 }, { x: 2, y: 3 }]
    },
    {
      id: 'emote-spot',
      action: 'emotes',
      label: 'Emote',
      title: 'Plaza Fountain',
      x: 8,
      y: 5,
      triggerTiles: [{ x: 7, y: 6 }, { x: 8, y: 6 }, { x: 6, y: 5 }, { x: 9, y: 5 }, { x: 7, y: 4 }, { x: 8, y: 4 }]
    },
    {
      id: 'camp-gate',
      action: 'return-camp',
      label: 'Camp',
      title: 'Gate to Grove Camp',
      x: 7,
      y: 9,
      triggerTiles: [{ x: 7, y: 9 }, { x: 8, y: 9 }, { x: 7, y: 8 }, { x: 8, y: 8 }]
    }
  ];

  return {
    id: 'grove-plaza',
    name: 'Grove Plaza',
    theme: 'verdant',
    cols: MAP_COLS,
    rows: MAP_ROWS,
    tiles,
    props,
    interactables,
    spawn: { x: 7, y: 8, dir: 'up' }
  };
}

export function isInBounds(map, x, y) {
  return x >= 0 && y >= 0 && x < map.cols && y < map.rows;
}

export function isTileWalkable(map, x, y) {
  if (!isInBounds(map, x, y)) return false;
  return !SOLID_TILES.has(map.tiles[y][x]);
}

export function isBlockedByProp(map, x, y) {
  for (const p of (map.props || [])) {
    if (!p.solid) continue;
    const w = p.w || 1;
    const h = p.h || 1;
    if (x >= p.x && x < p.x + w && y >= p.y && y < p.y + h) return true;
  }
  return false;
}

export function canMoveTo(map, x, y) {
  return isTileWalkable(map, x, y) && !isBlockedByProp(map, x, y);
}

export function getFacingTile(x, y, dir) {
  if (dir === 'up') return { x, y: y - 1 };
  if (dir === 'down') return { x, y: y + 1 };
  if (dir === 'left') return { x: x - 1, y };
  if (dir === 'right') return { x: x + 1, y };
  return { x, y };
}

export function directionBetween(fromX, fromY, toX, toY) {
  const dx = toX - fromX;
  const dy = toY - fromY;
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? 'right' : 'left';
  return dy >= 0 ? 'down' : 'up';
}

export function getInteractableAt(map, x, y) {
  return (map.interactables || []).find(it => it.x === x && it.y === y) || null;
}

export function getNearbyInteractable(map, x, y, dir) {
  const front = getFacingTile(x, y, dir);
  const directFront = getInteractableAt(map, front.x, front.y);
  if (directFront) return directFront;

  const standing = (map.interactables || []).find(it =>
    (it.x === x && it.y === y) ||
    (it.triggerTiles || []).some(t => t.x === x && t.y === y)
  );
  if (standing) return standing;

  // Adjacent check fallback
  for (const it of (map.interactables || [])) {
    if (Math.abs(it.x - x) + Math.abs(it.y - y) === 1) return it;
  }
  return null;
}

export function findPath(map, startX, startY, goalX, goalY, maxNodes = 220) {
  if (startX === goalX && startY === goalY) return [];
  if (!canMoveTo(map, goalX, goalY)) return null;

  const key = (x, y) => `${x},${y}`;
  const queue = [{ x: startX, y: startY }];
  const cameFrom = new Map([[key(startX, startY), null]]);
  const dirs = [[0, -1], [0, 1], [-1, 0], [1, 0]];
  let visited = 0;

  while (queue.length && visited < maxNodes) {
    const cur = queue.shift();
    visited++;
    if (cur.x === goalX && cur.y === goalY) {
      const path = [];
      let k = key(goalX, goalY);
      let node = cur;
      while (cameFrom.get(k)) {
        path.push({ x: node.x, y: node.y });
        node = cameFrom.get(k);
        k = key(node.x, node.y);
      }
      return path.reverse();
    }
    for (const [dx, dy] of dirs) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      const nk = key(nx, ny);
      if (cameFrom.has(nk) || !canMoveTo(map, nx, ny)) continue;
      cameFrom.set(nk, cur);
      queue.push({ x: nx, y: ny });
    }
  }
  return null;
}

export function findApproachPath(map, startX, startY, interactable) {
  const candidates = (interactable.triggerTiles || [])
    .filter(t => canMoveTo(map, t.x, t.y));
  if (!candidates.length) {
    const adj = [
      { x: interactable.x, y: interactable.y + 1 },
      { x: interactable.x, y: interactable.y - 1 },
      { x: interactable.x - 1, y: interactable.y },
      { x: interactable.x + 1, y: interactable.y }
    ].filter(t => canMoveTo(map, t.x, t.y));
    candidates.push(...adj);
  }

  let best = null;
  for (const c of candidates) {
    const p = findPath(map, startX, startY, c.x, c.y);
    if (p && (!best || p.length < best.length)) best = p;
  }
  return best;
}
