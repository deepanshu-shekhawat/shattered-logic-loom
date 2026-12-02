import { IMG, staticImg, sprite, nm, drawSpr, SHEETS } from './assets.js';
import { buildEmberforge, inEmber, EMBER_STAMPS, EMBER } from './emberforge.js';
export const T = 16, W = 128, H = 96, WPX = W * T, HPX = H * T;
export const CENTER = { x: 64 * T, y: 48 * T };
// Overworld entrance of The Abandoned House (west of the village). The interior itself lives in ./dungeons/.
export const ABANDONED_SITE = { tx: 36, ty: 37, bx: 520, by: 480 };
export function mulberry(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const dist = (a, b, c, d) => Math.hypot(a - c, b - d);
function distSeg(px, py, ax, ay, bx, by) { const dx = bx - ax, dy = by - ay; const l = dx * dx + dy * dy; let t = l ? ((px - ax) * dx + (py - ay) * dy) / l : 0; t = Math.max(0, Math.min(1, t)); return dist(px, py, ax + t * dx, ay + t * dy); }

export const SITES = [
  { id: 'emberforge', name: 'Emberforge', npc: 'Bram', tx: 112, ty: 48, gate: [96, 48], dir: 'e', need: 1, topics: 'Linked Lists · Stacks · Queues · Heaps' },
  { id: 'crossroads', name: 'Crossroads Kingdom', npc: 'Elian', tx: 64, ty: 86, gate: [64, 74], dir: 's', need: 2, topics: 'Hashing · Graphs · BFS/DFS' },
  { id: 'archive', name: 'Archive Spire', npc: 'Sera', tx: 64, ty: 10, gate: [64, 22], dir: 'n', need: 3, topics: 'Sorting · Trees · DP' },
  { id: 'runewilds', name: 'Rune Wilds', npc: 'Nyx', tx: 14, ty: 48, gate: [30, 48], dir: 'w', need: 4, topics: 'Recursion · Backtracking · Tries' },
  { id: 'frontier', name: "Engineer's Frontier", npc: 'Orin', tx: 106, ty: 82, gate: [92, 72], dir: 'se', need: 5, topics: 'Greedy · Topological Sort' },
  { id: 'citadel', name: 'Logic Citadel', npc: 'Fractured Guardian', tx: 106, ty: 14, gate: [92, 24], dir: 'ne', need: 6, topics: 'Mixed DSA · Final boss' },
];
const ROADS = [[[64, 48], [112, 48]], [[64, 48], [64, 88]], [[64, 48], [64, 8]], [[64, 48], [14, 48]], [[64, 48], [80, 62], [106, 82]], [[64, 48], [80, 34], [106, 14]], [[44, 48], [36, 39]]];

function holeMask(floors) {
  const c = document.createElement('canvas'); c.width = c.height = 80; const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(floors, 0, 0, 80, 80, 0, 0, 80, 80); const d = g.getImageData(0, 0, 80, 80).data;
  const m = new Uint8Array(6400); const st = [[40, 40]];
  while (st.length) { const [x, y] = st.pop(); if (x < 0 || y < 0 || x > 79 || y > 79) continue; const i = y * 80 + x; if (m[i] || d[i * 4 + 3] > 0) continue; m[i] = 1; st.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]); }
  return m;
}

export function buildWorld(playerFlagsHint = {}) {
  const rand = mulberry(20260601);
  const floors = staticImg('floors'), waterImg = staticImg('water');
  const world = { W, H, T, WPX, HPX, colliders: [], objs: [], npcs: [], gates: [], interactables: [], water: new Uint8Array(W * H), sites: SITES, lights: [], spawn: { x: 1024, y: 860 } };

  // ---------- ground ----------
  const ground = document.createElement('canvas'); ground.width = WPX; ground.height = HPX; const g = ground.getContext('2d'); g.imageSmoothingEnabled = false;
  const mask = holeMask(floors);
  const TERR = { grass: { img: floors, tiles: [[1, 10], [2, 10], [3, 10], [2, 10], [2, 10], [2, 10]] }, dirt: { img: floors, tiles: [[11, 10], [12, 10], [13, 10], [11, 11], [12, 11], [13, 11]] }, stone: { img: floors, tiles: [[6, 10], [7, 10], [8, 10], [6, 11], [7, 11], [8, 11]] }, water: { img: waterImg, tiles: [[1, 6], [2, 6], [3, 6], [1, 7], [2, 7], [3, 7], [2, 8]] } };
  const tile = (t, tx, ty, ctx) => { const [cx, cy] = t.tiles[Math.floor(rand() * t.tiles.length)]; ctx.drawImage(t.img, cx * T, cy * T, T, T, tx * T, ty * T, T, T); };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) tile(TERR.grass, x, y, g);
  const patches = [];
  const stamp = (terrain, cx, cy) => patches.push({ terrain, ox: Math.round((cx * T - 40) / T), oy: Math.round((cy * T - 40) / T) });
  const road = (pts) => { for (let i = 0; i < pts.length - 1; i++) { const [ax, ay] = pts[i], [bx, by] = pts[i + 1]; const n = Math.ceil(dist(ax, ay, bx, by) / 2); for (let k = 0; k <= n; k++) stamp('dirt', ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n); } };
  ROADS.forEach(road);
  for (const [dx, dy] of [[0, 0], [-2, 0], [2, 0], [0, -2], [0, 2], [-2, -2], [2, 2], [2, -2], [-2, 2]]) stamp('stone', 64 + dx, 48 + dy);
  for (const [cx, cy] of [[46, 66], [49, 66], [52, 67], [47, 69], [50, 70]]) stamp('water', cx, cy); // pond
  for (const s of SITES) { if (s.id === 'emberforge') continue; stamp('stone', s.tx, s.ty); stamp('stone', s.tx + 2, s.ty + 2); stamp('stone', s.tx - 2, s.ty - 2); }
  for (const e of EMBER_STAMPS) stamp(e.terrain, e.cx, e.cy);
  for (const p of patches) g.drawImage(floors, 0, 0, 80, 80, p.ox * T, p.oy * T, 80, 80);   // grass rims first…
  const tex = document.createElement('canvas'); tex.width = tex.height = 80; const tg = tex.getContext('2d');
  const msk = document.createElement('canvas'); msk.width = msk.height = 80; const mg = msk.getContext('2d'); const mid = mg.createImageData(80, 80);
  for (let i = 0; i < 6400; i++) if (mask[i]) { mid.data[i * 4] = mid.data[i * 4 + 1] = mid.data[i * 4 + 2] = 255; mid.data[i * 4 + 3] = 255; } mg.putImageData(mid, 0, 0);
  for (const p of patches) {                                                                // …then terrain fills through the hole mask
    tg.globalCompositeOperation = 'source-over'; tg.clearRect(0, 0, 80, 80);
    for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) tile(TERR[p.terrain], x, y, tg);
    tg.globalCompositeOperation = 'destination-in'; tg.drawImage(msk, 0, 0); g.drawImage(tex, p.ox * T, p.oy * T);
    if (p.terrain === 'water') for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) { let c = 0; for (let yy = 0; yy < 16; yy++) for (let xx = 0; xx < 16; xx++) c += mask[(y * 16 + yy) * 80 + x * 16 + xx]; const tx = p.ox + x, ty = p.oy + y; if (c > 150 && tx >= 0 && ty >= 0 && tx < W && ty < H) world.water[ty * W + tx] = 1; }
  }
  world.ground = ground;

  // ---------- helpers ----------
  const nearRoad = (x, y, r) => ROADS.some((pts) => pts.some((p, i) => i < pts.length - 1 && distSeg(x / T, y / T, p[0], p[1], pts[i + 1][0], pts[i + 1][1]) < r));
  const inSite = (x, y, r = 12) => SITES.some((s) => dist(x / T, y / T, s.tx, s.ty) < r);
  const inVillage = (x, y) => Math.abs(x / T - 64) < 22 && Math.abs(y / T - 50) < 20;
  const isWater = (x, y) => world.water[Math.floor(y / T) * W + Math.floor(x / T)] === 1;
  const obj = (sortY, draw, extra = {}) => { const o = { y: sortY, draw, ...extra }; world.objs.push(o); return o; };
  const block = (x, y, w, h) => world.colliders.push({ x, y, w, h });
  const spriteObj = (s, x, y, col, alpha) => obj(y, (ctx) => drawSpr(ctx, s, Math.round(x - s.w / 2), Math.round(y - s.h), false, alpha), { x, y, w: s.w, h: s.h, tree: !!col }) && (col && block(x - col[0] / 2, y - col[1], col[0], col[1]));
  const TREE_SETS = { lush: ['treeGreenL', 'treeYellowL', 'treeGreenM', 'treeYellowM', 'treeGreenM', 'treeGreenS'], autumn: ['treeOrangeL', 'treeGoldL', 'treeOrangeM', 'treeGoldM', 'treeOrangeS', 'treeYellowM'], dark: ['pineA', 'pineB', 'pineM', 'pineM2', 'pineA', 'bareM'], mixed: ['treeGreenL', 'treeOrangeM', 'treeGoldM', 'treeGreenM', 'pineM', 'treeYellowS'] };
  const treeAt = (x, y, set) => { const names = TREE_SETS[set]; const n = names[Math.floor(rand() * names.length)]; const s = nm(n); const big = s.w > 90; spriteObj(s, x, y, [big ? 18 : 12, big ? 14 : 10]); };
  const setFor = (x) => (x < 34 * T ? 'dark' : x > 92 * T ? 'autumn' : x > 76 * T || x < 48 * T ? 'mixed' : 'lush');

  // ---------- forest + border ----------
  const nearAH = (x, y, r) => dist(x / T, y / T, ABANDONED_SITE.tx, ABANDONED_SITE.ty) < r;
  const keepClear = (x, y) => nearAH(x, y, 8) || inEmber(x, y, 40) || (x > 1940 && x < 2040 && y > 720 && y < 820) || dist(x / T, y / T, 49, 67) < 8.5 || inVillage(x, y) || nearRoad(x, y, 3.2) || isWater(x, y) || SITES.some((s) => dist(x / T, y / T, s.tx, s.ty) < 7.5) || SITES.some((s) => dist(x / T, y / T, s.gate[0], s.gate[1]) < 4);
  for (let ty = 1; ty < H; ty += 2) for (let tx = 1; tx < W; tx += 2) {
    const x = tx * T + rand() * 20 - 10, y = ty * T + rand() * 20 - 4; const edge = Math.min(tx, ty, W - tx, H - ty);
    const dens = edge < 5 ? 1 : 0.42 + 0.25 * Math.sin(tx * 0.3) * Math.cos(ty * 0.27);
    if (rand() > dens * (edge < 5 ? 1 : 0.55)) continue; if (inEmber(x, y, 40) || (x > 1940 && x < 2040 && y > 720 && y < 820) || (keepClear(x, y) && edge >= 5)) continue; treeAt(x, y, setFor(x));
  }
  // sealed enclaves: a ring of trees/rocks + visible region set-pieces, so the world reads as open but gated
  const rocks = [sprite('rock', 4), sprite('rock', 5), sprite('rock', 1), sprite('rock', 2)];
  for (const s of SITES) {
    const cx = s.tx * T, cy = s.ty * T;
    if (s.id !== 'emberforge') for (let a = 0; a < 360; a += 14) { const r = 9.5 * T, x = cx + Math.cos((a * Math.PI) / 180) * r, y = cy + Math.sin((a * Math.PI) / 180) * r; if (dist(x / T, y / T, s.gate[0], s.gate[1]) < 3.5) continue; if (rand() < 0.5) spriteObj(rocks[Math.floor(rand() * 4)], x, y, [20, 12]); else treeAt(x, y, s.id === 'runewilds' ? 'dark' : setFor(x)); }
    const fl = (i) => sprite('furnace', i);
    const place = { emberforge: () => { for (const [i, dx] of [[3, -30], [5, 6], [1, 40]]) { const sp = fl(i); spriteObj(sp, cx + dx, cy + 14, [sp.w - 8, 12]); } const a = sprite('anvil', 1); spriteObj(a, cx - 4, cy + 44, [a.w - 6, 10]); },
      frontier: () => { for (const [i, dx] of [[11, -26], [9, 20]]) { const sp = fl(i); spriteObj(sp, cx + dx, cy + 12, [sp.w - 8, 12]); } spriteObj(sprite('anvil', 2), cx, cy + 46, [60, 10]); },
      archive: () => { spriteObj(nm('chimney'), cx - 24, cy + 8, [14, 8]); spriteObj(nm('chimney'), cx + 24, cy + 8, [14, 8]); spriteObj(sprite('eso', 27), cx, cy + 30, null); },
      runewilds: () => { for (const dx of [-30, 0, 30]) spriteObj(sprite('eso', 5), cx + dx, cy + 20, [20, 10]); },
      citadel: () => { for (const dx of [-40, -14, 14, 40]) spriteObj(sprite('dprop', 10 + ((dx / 14 + 3) | 0) % 3), cx + dx, cy + 10, null); },
      crossroads: () => { spriteObj(sprite('rock', 6), cx - 20, cy + 14, [30, 10]); spriteObj(sprite('furn', 11), cx + 18, cy + 18, null); } }[s.id];
    try { s.id !== 'emberforge' && place && place(); } catch { /* optional decoration */ }
    // gate: two stone pillars + a pulsing rune barrier
    const gx = s.gate[0] * T, gy = s.gate[1] * T; const horiz = s.dir === 's' || s.dir === 'n';
    const pil = sprite('rock', 4); const off = horiz ? [-34, 34] : [0, 0]; const offY = horiz ? [0, 0] : [-34, 34];
    for (let k = 0; k < 2; k++) spriteObj(pil, gx + off[k], gy + offY[k] + 16, [pil.w - 14, 14]);
    block(gx - (horiz ? 30 : 8), gy - (horiz ? 8 : 30), horiz ? 60 : 16, horiz ? 16 : 60); const gcol = world.colliders[world.colliders.length - 1];
    world.gates.push({ ...s, x: gx, y: gy, horiz, collider: gcol });
    obj(gy + 40, (ctx, st) => { const open = st.gateOpen?.[s.id] ?? 0; if (open >= 1) return; const p = (0.5 + 0.5 * Math.sin(st.t / 420 + gx)) * (1 - open); ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(150,90,255,${0.22 + 0.2 * p})`; if (horiz) ctx.fillRect(gx - 30, gy - 22, 60, 36); else ctx.fillRect(gx - 14, gy - 30, 28, 60); ctx.restore(); for (let i = 0; i < 5; i++) { const a = st.t / 700 + i * 1.26; ctx.fillStyle = `rgba(230,200,255,${0.5 + 0.4 * p})`; ctx.fillRect(Math.round(gx + Math.cos(a) * (horiz ? 22 : 8)), Math.round(gy - 6 + Math.sin(a * 1.3) * (horiz ? 10 : 20)), 2, 2); } }, { gateLayer: true });
    world.interactables.push({ kind: 'gate', x: gx, y: gy + (horiz ? 30 : 0), r: 46, site: s });
  }

  // ---------- village ----------
  const WALL = { brick: [480, 184], plain: [384, 184], band: [288, 184] }, ROOF = { brown: [32, 160], green: [160, 160] };
  const building = (bx, by, n, wall, roof, o = {}) => {
    const wsrc = WALL[wall], rsrc = ROOF[roof]; const bottom = by + 108;
    obj(bottom, (ctx, st) => {
      const rest = o.flag ? st.flags[o.flag] : true;
      for (let i = 0; i < n; i++) ctx.drawImage(staticImg('wall'), wsrc[0], wsrc[1], 32, 56, bx + i * 32, by + 52, 32, 56);
      if (rest) for (let i = 0; i < n / 2; i++) ctx.drawImage(staticImg('roof'), rsrc[0], rsrc[1], 64, 56, bx + i * 64, by, 64, 56);
      else if (o.ruin) { ctx.drawImage(staticImg('roof'), rsrc[0], rsrc[1], 64, 56, bx, by + 14, 64, 42); ctx.fillStyle = 'rgba(24,28,22,.5)'; ctx.fillRect(bx + 64, by + 46, n * 32 - 64, 8); drawSpr(ctx, sprite('rock', 12), bx + 78, by + 42); drawSpr(ctx, sprite('rock', 9), bx + n * 32 - 28, by + 44); ctx.fillStyle = 'rgba(12,16,12,.42)'; ctx.fillRect(bx, by + 52, n * 32, 56); ctx.fillStyle = '#0c0f0c'; for (const [cx, cy, h] of [[20, 62, 18], [92, 70, 22], [118, 60, 14]]) { ctx.fillRect(bx + cx, by + cy, 2, h); ctx.fillRect(bx + cx + 2, by + cy + h - 4, 2, 6); } }
      else { ctx.fillStyle = 'rgba(30,20,20,.55)'; ctx.fillRect(bx, by + 46, n * 32, 8); drawSpr(ctx, sprite('rock', 12), bx + 8, by + 42); drawSpr(ctx, sprite('rock', 9), bx + n * 32 - 40, by + 44); }
      drawSpr(ctx, nm('door'), bx + o.door * 32 + 5, bottom - 34);
      if (n >= 4) drawSpr(ctx, nm('windowArch'), bx + (o.door === 1 ? 2 : 1) * 32 + 5 + 32 * (o.door === 1 ? 1 : 0) - (o.door === 1 ? 0 : 0), bottom - 40);
    }, { x: bx, y: bottom });
    block(bx + 2, by + 22, n * 32 - 4, 84);
    if (o.interact) world.interactables.push({ kind: o.interact, x: bx + o.door * 32 + 16, y: bottom + 6, r: 30, label: o.label, layoutId: o.layoutId });
    if (o.brazier) world.braziers.push([bx + o.door * 32 - 14, bottom + 2], [bx + o.door * 32 + 46, bottom + 2]);
  };
  world.braziers = [];
  building(832, 560, 4, 'brick', 'brown', { door: 1, interact: 'house_door', layoutId: 'miras_house', label: "Mira's House", brazier: true });
  building(1088, 560, 4, 'plain', 'green', { door: 2, flag: 'granary', interact: 'granary', label: 'Granary', brazier: true });
  building(864, 850, 2, 'band', 'brown', { door: 0, brazier: true });
  building(1120, 850, 2, 'brick', 'green', { door: 1, brazier: true });
  // The Abandoned House: a weathered ruin whose door leads to the dungeon (roof half-collapsed, rubble, eerie glow)
  { const { bx: rx, by: ry } = ABANDONED_SITE, bottom = ry + 108;
    building(rx, ry, 4, 'plain', 'brown', { flag: '__never__', ruin: true, door: 1, interact: 'dungeon_door', layoutId: 'abandoned_house', label: 'The Abandoned House' });
    world.lights.push({ x: rx + 53, y: bottom - 14, r: 52, color: [120, 220, 170] }); }
  // central bonfire / plaza
  const bx = CENTER.x, by = CENTER.y + 4;
  world.lights.push({ x: bx, y: by - 8, r: 120, flag: 'bonfire' });
  obj(by, (ctx, st) => {
    if (!st.flags.bonfire) { drawSpr(ctx, nm('pitDark'), bx - 13, by - 24); return; }
    const f = st.frame(SHEETS.bonfireLit, 'bf'); ctx.drawImage(f.image, f.sx, f.sy, 32, 32, bx - 16, by - 28, 32, 32);
    const fl = st.frame(SHEETS.fire1, 'fl'); ctx.drawImage(fl.image, fl.sx, fl.sy, 32, 48, bx - 16, by - 54, 32, 48);
    const sm = st.frame(SHEETS.smoke, 'sm'); ctx.globalAlpha = 0.6; ctx.drawImage(sm.image, sm.sx, sm.sy, 32, 48, bx - 16, by - 92, 32, 48); ctx.globalAlpha = 1;
  }, { x: bx, y: by });
  block(bx - 12, by - 14, 24, 14); world.interactables.push({ kind: 'bonfire', x: bx, y: by + 10, r: 34 });
  // workbench: broken → repaired
  const wx = 912, wy = 800;
  obj(wy, (ctx, st) => { const s = st.flags.workbench ? sprite('anvil', 1) : sprite('wbench', 4); drawSpr(ctx, s, Math.round(wx - s.w / 2), wy - s.h); if (st.flags.workbench) { const f = st.frame(SHEETS.fire2, 'wf'); ctx.drawImage(f.image, f.sx, f.sy, 32, 48, wx + 20, wy - 40, 24, 36); } }, { x: wx, y: wy });
  block(wx - 24, wy - 16, 48, 16); world.interactables.push({ kind: 'workbench', x: wx, y: wy + 10, r: 34 });
  // braziers at doors (lanterns)
  for (const [x, y] of world.braziers) {
    world.lights.push({ x, y: y - 10, r: 56, flag: 'lanterns' });
    obj(y, (ctx, st) => { if (st.flags.lanterns) { const f = st.frame(SHEETS.bonfireLit, 'br' + x); ctx.drawImage(f.image, f.sx, f.sy, 32, 32, x - 16, y - 28, 32, 32); } else drawSpr(ctx, nm('ringDark'), x - 14, y - 20); }, { x, y });
  }
  // garden (field): withered → blooming
  const flowers = [79, 80, 83, 95, 96, 104, 105, 87, 91, 99];
  for (let i = 0; i < 18; i++) {
    const x = 700 + (i % 6) * 20 + rand() * 8, y = 650 + Math.floor(i / 6) * 22 + rand() * 6; const dead = sprite('veg', [55, 56, 59, 60, 61, 53][i % 6]), live = sprite('veg', flowers[i % flowers.length]);
    obj(y, (ctx, st) => drawSpr(ctx, st.flags.garden ? live : dead, Math.round(x), Math.round(y - (st.flags.garden ? live.h : dead.h))), { x, y });
  }
  { const sc = nm('scarecrow'); obj(722, (ctx) => drawSpr(ctx, sc, 690, 722 - sc.h), { x: 700, y: 722 }); block(692, 712, 16, 10); }
  // dock at the pond (bridge/dock restored)
  { const d = nm('deck'); const dx = 800, dy = 1100; obj(dy, (ctx, st) => { if (st.flags.bridge) drawSpr(ctx, d, dx, dy - d.h); }, { x: dx, y: dy - 30, back: true }); }
  // pasture fences
  for (let i = 0; i < 5; i++) { const f = nm('fenceH'), x = 1200 + i * 36, y = 900; obj(y, (ctx, st) => { if (st.flags.fences) drawSpr(ctx, f, x, y - f.h); else if (i % 2 === 0) drawSpr(ctx, sprite('veg', 61), x + 6, y - 14); }, { x, y }); if (i % 2) block(x, y - 8, 36, 8); }
  // loom fragment pedestal on the plaza
  world.interactables.push({ kind: 'fragment', x: CENTER.x, y: CENTER.y - 40, r: 36 });
  obj(CENTER.y - 30, (ctx, st) => { if (!st.flags.loom_fragment) return; const p = Math.sin(st.t / 300); const x = CENTER.x, y = CENTER.y - 48 + p * 3; ctx.save(); ctx.globalCompositeOperation = 'lighter'; const gr = ctx.createRadialGradient(x, y, 2, x, y, 28); gr.addColorStop(0, 'rgba(255,230,150,.9)'); gr.addColorStop(1, 'rgba(255,200,80,0)'); ctx.fillStyle = gr; ctx.fillRect(x - 30, y - 30, 60, 60); ctx.restore(); ctx.fillStyle = '#ffe9a8'; ctx.fillRect(Math.round(x) - 3, Math.round(y) - 5, 6, 10); ctx.fillStyle = '#fff'; ctx.fillRect(Math.round(x) - 1, Math.round(y) - 3, 2, 3); }, { x: CENTER.x, y: CENTER.y });
  world.lights.push({ x: CENTER.x, y: CENTER.y - 48, r: 90, flag: 'loom_fragment', color: [255, 214, 120] });
  buildEmberforge(world, { obj, block, spriteObj, rand, treeAt: (x, y, set) => treeAt(x, y, set), rocks });
  // decor scatter
  const bushes = [4, 5, 8, 9, 10, 12].map((i) => sprite('veg', i)), tufts = [14, 17, 24, 29, 32, 37].map((i) => sprite('veg', i)), fl2 = flowers.map((i) => sprite('veg', i));
  for (let i = 0; i < 520; i++) { const x = 24 + rand() * (WPX - 48), y = 24 + rand() * (HPX - 48); if (isWater(x, y) || nearRoad(x, y, 2.4) || inSite(x, y, 8) || inEmber(x, y, 14) || nearAH(x, y, 6)) continue; const r = rand(); const near = inVillage(x, y); if (r < 0.16 && !near) { const s = bushes[Math.floor(rand() * 6)]; spriteObj(s, x, y, [s.w - 6, 6]); } else if (r < 0.55) spriteObj(tufts[Math.floor(rand() * 6)], x, y, null); else if (near || rand() < 0.5) spriteObj(fl2[Math.floor(rand() * fl2.length)], x, y, null); }
  for (let i = 0; i < 40; i++) { const x = 60 + rand() * (WPX - 120), y = 60 + rand() * (HPX - 120); if (isWater(x, y) || nearRoad(x, y, 3) || inVillage(x, y) || inSite(x, y, 9) || inEmber(x, y, 14) || nearAH(x, y, 6)) continue; const s = rocks[Math.floor(rand() * 4)]; spriteObj(s, x, y, [s.w - 8, 12]); }

  // ---------- NPCs ----------
  world.npcSpots = { mira: { x: 944, y: 812 }, bram: { x: 1842, y: 756 }, sera: { x: SITES[2].gate[0] * T + 44, y: SITES[2].gate[1] * T + 40 }, nyx: { x: SITES[3].gate[0] * T - 40, y: SITES[3].gate[1] * T - 40 } };
  return world;
}
// Pond/water is blocked at tile level; interior worlds use their own dimensions and may have no water grid.
export const waterBlocked = (world, x, y) => {
  const widthPx = world?.WPX ?? WPX, heightPx = world?.HPX ?? HPX;
  if (x < 0 || y < 0 || x >= widthPx || y >= heightPx) return true;
  if (!world?.water) return false;
  const width = world.W ?? Math.ceil(widthPx / T);
  return world.water[Math.floor(y / T) * width + Math.floor(x / T)] === 1;
};
