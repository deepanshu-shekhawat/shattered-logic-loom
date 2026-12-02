import { staticImg } from './assets.js';

export const DUNGEONS = {
  abandoned_house: {
    id: 'abandoned_house',
    name: 'The Abandoned House',
    difficulty: 'Early',
    width: 64,
    height: 48,
    tileSize: 16,
    spawn: { x: 7 * 16, y: 24 * 16 },
    exit: { x: 61 * 16, y: 40 * 16 },
  },
};

export const DUNGEON_ENEMY_CONFIG = {
  skeleton: { hp: 4, speed: 34, detect: 82, damage: 1, attackRange: 17, attackCooldown: 1250, reward: 'skeleton_drop', label: 'Skeleton' },
  zombie: { hp: 6, speed: 24, detect: 68, damage: 1, attackRange: 16, attackCooldown: 1500, reward: 'zombie_drop', label: 'Zombie' },
  boss: { hp: 16, speed: 38, detect: 110, damage: 2, attackRange: 24, attackCooldown: 2600, telegraph: 850, reward: 'guardian_sigils', label: 'Skeleton Guardian' },
};

const ROOMS = [
  [2, 20, 12, 8], [12, 22, 12, 5], [24, 16, 10, 9],
  [24, 27, 12, 10], [36, 18, 9, 9], [36, 7, 9, 8],
  [48, 24, 12, 10], [34, 31, 14, 5], [40, 15, 3, 3],
  [58, 28, 4, 10], [60, 38, 3, 5],
];

export function isDungeonRoomTile(x, y) {
  return ROOMS.some(([rx, ry, rw, rh]) => x >= rx && x < rx + rw && y >= ry && y < ry + rh);
}

export function buildDungeon(id = 'abandoned_house') {
  const cfg = DUNGEONS[id];
  if (!cfg) throw new Error(`Unknown dungeon: ${id}`);
  const T = cfg.tileSize;
  const WPX = cfg.width * T;
  const HPX = cfg.height * T;
  const floor = new Uint8Array(cfg.width * cfg.height);
  for (let y = 0; y < cfg.height; y++) for (let x = 0; x < cfg.width; x++) if (isDungeonRoomTile(x, y)) floor[y * cfg.width + x] = 1;

  const ground = document.createElement('canvas');
  ground.width = WPX;
  ground.height = HPX;
  const g = ground.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.fillStyle = '#17130f';
  g.fillRect(0, 0, WPX, HPX);
  const dungeonTiles = staticImg('dungeon');
  for (let y = 0; y < cfg.height; y++) for (let x = 0; x < cfg.width; x++) {
    if (floor[y * cfg.width + x]) g.drawImage(dungeonTiles, 4 * T, 2 * T, T, T, x * T, y * T, T, T);
  }

  const colliders = [];
  for (let y = 1; y < cfg.height - 1; y++) for (let x = 1; x < cfg.width - 1; x++) {
    if (!floor[y * cfg.width + x]) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (!floor[(y + dy) * cfg.width + x + dx]) { colliders.push({ x: x * T, y: y * T, w: T, h: T, wall: true }); break; }
    }
    const lockedCollider = { x: 35 * T, y: 21 * T, w: T, h: 3 * T, gate: true, off: false };
    colliders.push(lockedCollider);
  }

  const objs = [];
  const addProp = (x, y, atlasIndex = 0, kind = 'prop') => {
    objs.push({ y: y * T + 10, kind, draw: (ctx) => {
      ctx.fillStyle = kind === 'torch' ? '#9b5b27' : '#4a3d31';
      ctx.fillRect(x * T - 3, y * T - 8, 6, 12);
      if (kind === 'torch') { ctx.fillStyle = '#d96f2d'; ctx.fillRect(x * T - 2, y * T - 12, 4, 5); }
    }, x: x * T, y: y * T });
  };
  [[3,21],[10,21],[25,17],[31,17],[25,30],[34,30],[50,25],[56,25],[37,8],[42,8],[61,39]].forEach((p, i) => addProp(p[0], p[1], i, i % 3 === 0 ? 'torch' : 'prop'));

  const interactables = [
    { kind: 'dungeon_chest', id: 'abandoned_storage_chest', x: 29 * T, y: 19 * T, r: 34, label: 'Storage chest' },
    { kind: 'dungeon_key', id: 'abandoned_house_key', x: 29 * T, y: 21 * T, r: 34, label: 'Iron key' },
    { kind: 'dungeon_locked', id: 'locked_room', x: 36 * T, y: 22 * T, r: 38, label: 'Locked gate' },
    { kind: 'dungeon_collectible', id: 'abandoned_hidden_coin', x: 40 * T, y: 11 * T, r: 34, label: 'Hidden trinket' },
    { kind: 'dungeon_exit', id, x: cfg.exit.x, y: cfg.exit.y, r: 42, label: 'Exit to the village' },
  ];

  const enemies = [
    { type: 'skeleton', x: 18 * T, y: 24 * T, patrol: { x: 14 * T, y: 24 * T, w: 8 * T, h: 2 * T }, id: 'skeleton_broken_1' },
    { type: 'skeleton', x: 29 * T, y: 33 * T, patrol: { x: 26 * T, y: 29 * T, w: 8 * T, h: 7 * T }, id: 'skeleton_chamber_1' },
    { type: 'zombie', x: 32 * T, y: 35 * T, patrol: { x: 26 * T, y: 28 * T, w: 8 * T, h: 8 * T }, id: 'zombie_chamber_1' },
    { type: 'boss', x: 54 * T, y: 31 * T, patrol: { x: 50 * T, y: 27 * T, w: 8 * T, h: 6 * T }, id: 'skeleton_guardian' },
  ];

  return { ...cfg, WPX, HPX, ground, colliders, lockedCollider, objs, interactables, enemies, lights: [
    { x: 7 * T, y: 24 * T, r: 180, color: [255, 145, 70] },
    { x: 29 * T, y: 20 * T, r: 120, color: [255, 145, 70] },
    { x: 54 * T, y: 31 * T, r: 150, color: [165, 90, 255] },
  ], floor };
}
