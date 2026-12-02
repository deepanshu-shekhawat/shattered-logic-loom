// Builds a playable interior world (same interface the engine uses for the overworld) from a registry layout, using ONLY Pixel Crawler art.
import { staticImg, sprite, rect, drawSpr, SHEETS, sheet, NPC_ANIMS, feetOf } from './assets.js';
import { compile } from './dungeons/compile.js';
const T = 16;
const mulberry = (a) => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

export function buildInterior(L) {
  const c = compile(L); const { W, H, floor } = c; const rnd = mulberry(L.id.length * 977 + 13);
  const img = staticImg('dtiles'); const F = (x, y, w, h) => rect('furn', x, y, w, h);
  const world = { interior: true, layout: L, W, H, T, WPX: W * T, HPX: H * T, colliders: [], objs: [], npcs: [], gates: [], interactables: [], water: null, solid: c.solid, sites: [], lights: [], spawn: { x: L.spawn.tx * T, y: L.spawn.ty * T }, dark: L.dark, roomAt: c.roomAt, doors: [], npcSpots: {} };
  const SP = { crate: F(720, 73, 16, 23), crate2: F(736, 73, 16, 23), barrel: F(752, 73, 16, 23), pot: F(768, 73, 16, 23), vase: F(784, 73, 13, 23), broken: F(736, 105, 16, 24), chestOpen: F(736, 165, 16, 27), chestShut: F(752, 165, 16, 27) };
  const obj = (y, draw, extra = {}) => { const o = { y, draw, ...extra }; world.objs.push(o); return o; };
  const block = (x, y, w, h) => { const b = { x, y, w, h }; world.colliders.push(b); return b; };
  const tileAt = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : floor[y * W + x]);

  // ---------- baked ground: floor, wall faces, trims ----------
  const ground = document.createElement('canvas'); ground.width = W * T; ground.height = H * T; const g = ground.getContext('2d'); g.imageSmoothingEnabled = false;
  g.fillStyle = '#08070c'; g.fillRect(0, 0, ground.width, ground.height);
  const dt = (cx, cy, x, y, flip = false) => { if (flip) { g.save(); g.translate(x * T + T, y * T); g.scale(-1, 1); g.drawImage(img, cx * T, cy * T, T, T, 0, 0, T, T); g.restore(); } else g.drawImage(img, cx * T, cy * T, T, T, x * T, y * T, T, T); };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (tileAt(x, y)) { if (L.floorStyle === 'wood') dt(15, 1, x, y); else { dt(4 + Math.floor(rnd() * 3), 1, x, y); } }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (tileAt(x, y)) {
    if (!tileAt(x, y + 1)) dt(0, 0, x, y + 1);
    if (!tileAt(x - 1, y)) dt(3, 1, x - 1, y, true);
    if (!tileAt(x + 1, y)) dt(3, 1, x + 1, y);
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (tileAt(x, y) && !tileAt(x, y - 1)) { dt(0, 2, x, y - 1); if (!tileAt(x, y - 2)) dt(0, 1, x, y - 2); if (!tileAt(x, y - 3)) dt(0, 0, x, y - 3); }
  // blood stains in the fight rooms (Dungeon_Tiles decals)
  for (let i = 0; i < 14; i++) { const x = 55 + Math.floor(rnd() * 13), y = 19 + Math.floor(rnd() * 12); if (L.id === 'abandoned_house' && tileAt(x, y) && rnd() < 0.7) { g.globalAlpha = 0.8; dt(8 + (i % 2), 11 + (i % 2), x, y); g.globalAlpha = 1; } }
  world.ground = ground;

  // ---------- pillars (solid tiles drawn as brick columns) ----------
  for (const [x, y] of L.pillars || []) obj(y * T + T, (ctx) => { ctx.drawImage(img, 0, T, T, T, x * T, (y - 1) * T, T, T); ctx.drawImage(img, 0, 2 * T, T, T, x * T, y * T, T, T); }, { x: x * T, y: y * T + T });

  // ---------- doors ----------
  const dgOpen = (st, id) => !!st.dg?.doorOpen?.[id];
  for (const d of L.doors || []) {
    const [x1, y1, x2, y2] = d.r; const px = x1 * T, py = y1 * T, col = block(px, py, (x2 - x1 + 1) * T, (y2 - y1 + 1) * T); const sx = d.style === 'wood' ? 0 : 32;
    world.doors.push({ ...d, collider: col, cx: px + T, cy: py + 1.5 * T });
    obj(py + 3 * T, (ctx, st) => { if (dgOpen(st, d.id)) return; ctx.drawImage(img, sx, 112, 32, 48, px, py, 32, 48); }, { x: px, y: py + 3 * T });
    world.interactables.push({ kind: 'dg_door', id: d.id, x: px + T, y: py + 3 * T + 8, r: 30, door: d });
  }
  // ---------- exits (door in a north wall) ----------
  for (const e of L.exits || []) {
    const px = (e.tx - 1) * T, py = (e.ty - 3) * T;
    if (L.type !== 'house') obj(py + 3 * T, (ctx) => ctx.drawImage(img, 0, 112, 32, 48, px, py, 32, 48), { x: px, y: py + 3 * T }); else obj(py + 3 * T, (ctx) => ctx.drawImage(img, 0, 112, 32, 48, px, py, 32, 48), { x: px, y: py + 3 * T });
    world.interactables.push({ kind: 'dg_exit', id: e.id, x: e.tx * T, y: e.ty * T + 6, r: 26, label: e.label });
  }
  // ---------- secret wall ----------
  if (L.secret) {
    const [x1, y1, x2, y2] = L.secret.r, px = x1 * T, py = y1 * T; world.secret = block(px, py, (x2 - x1 + 1) * T, (y2 - y1 + 1) * T); const rub = [sprite('rock', 12), sprite('rock', 9)];
    obj(py + 2 * T, (ctx, st) => {
      if (st.dg?.secretOpen) { drawSpr(ctx, rub[0], px + 2, py + 2 * T - rub[0].h); drawSpr(ctx, rub[1], px + 18, py + 2 * T - rub[1].h); return; }
      for (let i = 0; i < x2 - x1 + 1; i++) { ctx.drawImage(img, 0, T, T, T, px + i * T, py, T, T); ctx.drawImage(img, 0, 2 * T, T, T, px + i * T, py + T, T, T); }
      ctx.fillStyle = '#07060a'; for (const [a, b, w, h] of [[14, 3, 2, 6], [13, 9, 2, 5], [15, 14, 2, 8], [16, 22, 2, 6], [18, 26, 2, 5]]) ctx.fillRect(px + a, py + b, w, h);
    }, { x: px, y: py + 2 * T });
    world.interactables.push({ kind: 'dg_secret', id: L.secret.id, x: px + T, y: py + 2 * T + 8, r: 30, text: L.secret.text });
  }
  // ---------- props ----------
  const bones = sheet(NPC_ANIMS.skeleton.death); const bf = feetOf(bones); const last = bones.n - 1;
  const rocks = [sprite('rock', 12), sprite('rock', 9), sprite('rock', 4), sprite('rock', 5)];
  for (const p of L.props || []) {
    const x = p.tx * T + 8, y = p.ty * T + 14;
    if (p.t === 'brazier') { block(x - 6, y - 5, 12, 6); world.lights.push({ x, y: y - 12, r: 78, color: [255, 150, 60] }); obj(y, (ctx, st) => { const f = st.frame(SHEETS.bonfireLit, 'dg' + p.tx + p.ty); ctx.drawImage(f.image, f.sx, f.sy, 32, 32, x - 16, y - 28, 32, 32); }, { x, y }); continue; }
    if (p.t === 'banner') { const s = sprite('dprop', 10 + (p.v || 0)); obj(y, (ctx) => drawSpr(ctx, s, p.tx * T + 3, p.ty * T - 24)); world.objs[world.objs.length - 1].back = true; continue; }
    if (p.t === 'chain') { const s = sprite('furn', 7); obj(y, (ctx) => drawSpr(ctx, s, x - 4, p.ty * T - 40), { x, y }); continue; }
    if (p.t === 'bones') { obj(y, (ctx) => ctx.drawImage(bones.image, (last % bones.cols) * bones.w, Math.floor(last / bones.cols) * bones.h, bones.w, bones.h, x - bf.cx, y - bf.feetY, bones.w, bones.h), { x, y }); world.objs[world.objs.length - 1].back = true; continue; }
    if (p.t === 'rubble') { const s = rocks[(p.tx + p.ty) % 4]; obj(y, (ctx) => drawSpr(ctx, s, x - (s.w >> 1), y - s.h), { x, y }); if (p.col) block(x - p.col[0] / 2, y - p.col[1], p.col[0], p.col[1]); continue; }
    const s = SP[p.t]; if (!s) continue; obj(y, (ctx) => drawSpr(ctx, s, x - (s.w >> 1), y - s.h), { x, y }); if (p.col) block(x - p.col[0] / 2, y - p.col[1], p.col[0], p.col[1]);
  }
  // ---------- chests / collectible / terminal / signs ----------
  for (const ch of L.chests || []) { const x = ch.tx * T + 8, y = ch.ty * T + 14; block(x - 8, y - 8, 16, 8); obj(y, (ctx, st) => drawSpr(ctx, st.dg?.claims?.has(ch.claim) ? SP.chestOpen : SP.chestShut, x - 8, y - 27), { x, y }); world.interactables.push({ kind: 'dg_chest', id: ch.id, claim: ch.claim, name: ch.name, x, y: y + 8, r: 26 }); }
  for (const co of L.collectibles || []) { const x = co.tx * T + 8, y = co.ty * T + 12; obj(y, (ctx, st) => { if (st.dg?.claims?.has(co.claim)) return; const b = Math.sin(st.t / 260) * 2; ctx.save(); ctx.globalCompositeOperation = 'lighter'; const gr = ctx.createRadialGradient(x, y - 8 + b, 1, x, y - 8 + b, 14); gr.addColorStop(0, 'rgba(255,230,150,.8)'); gr.addColorStop(1, 'rgba(255,200,80,0)'); ctx.fillStyle = gr; ctx.fillRect(x - 15, y - 24 + b, 30, 30); ctx.restore(); const s = sprite('res', 3); drawSpr(ctx, s, x - (s.w >> 1), y - 12 + b - (s.h >> 1)); }, { x, y }); world.lights.push({ x, y: y - 8, r: 40, color: [255, 220, 130] }); world.interactables.push({ kind: 'dg_collectible', id: co.id, claim: co.claim, name: co.name, x, y, r: 24 }); }
  for (const tm of L.terminals || []) { const x = tm.tx * T + 8, y = tm.ty * T + 14; const s = sprite('eso', 27); block(x - 14, y - 8, 28, 8); obj(y, (ctx, st) => { const solved = st.dg?.claims?.has(tm.claim); drawSpr(ctx, s, x - (s.w >> 1), y - s.h); ctx.save(); ctx.globalCompositeOperation = 'lighter'; const p = 0.5 + 0.5 * Math.sin(st.t / 300); ctx.fillStyle = solved ? 'rgba(120,255,160,.30)' : `rgba(150,110,255,${0.18 + 0.2 * p})`; ctx.fillRect(x - 12, y - 24, 24, 20); ctx.restore(); }, { x, y }); world.lights.push({ x, y: y - 10, r: 50, color: [150, 120, 255] }); world.interactables.push({ kind: 'dg_terminal', id: tm.id, puzzle: tm.puzzle, claim: tm.claim, name: tm.name, x, y: y + 8, r: 30 }); }
  for (const sg of L.signs || []) { const x = sg.tx * T + 8, y = sg.ty * T + 14; const s = sprite('dprop', 13); obj(y, (ctx) => { ctx.fillStyle = '#3a2a1a'; ctx.fillRect(x - 5, y - 14, 10, 14); ctx.fillStyle = '#c9a66b'; ctx.fillRect(x - 7, y - 20, 14, 9); ctx.fillStyle = '#5b4020'; ctx.fillRect(x - 5, y - 18, 10, 1); ctx.fillRect(x - 5, y - 15, 8, 1); }, { x, y }); void s; world.interactables.push({ kind: 'dg_sign', x, y: y + 6, r: 24, text: sg.text }); }
  return world;
}
