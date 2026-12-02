// Emberforge — The Silent Forge. Region set-pieces built only from Pixel Crawler sprites.
// Everything that restores is flag-driven (flags come from the server's WorldState).
import { sprite, nm, drawSpr, SHEETS, staticImg } from './assets.js';

export const EMBER = { x0: 1568, y0: 544, x1: 1952, y1: 992 };           // region rectangle in world px
export const inEmber = (x, y, m = 0) => x >= EMBER.x0 - m && x < EMBER.x1 + m && y >= EMBER.y0 - m && y < EMBER.y1 + m;
export const EMBER_FLAGS = ['chain', 'conveyor', 'furnace_small', 'workorders', 'repair_machine', 'main_furnace', 'forge_workbench', 'forge_restored'];
export const EMBER_GATE_Y = 768, EMBER_GATE_X = 1952;                      // machinery gate (east exit)
// ground stamps (tile coords of the 5x5 stamp centre): stone paths, forge plaza, cooling pool
export const EMBER_STAMPS = [];
for (let tx = 99; tx <= 121; tx += 2) EMBER_STAMPS.push({ terrain: 'stone', cx: tx, cy: 48 });
for (let ty = 42; ty <= 58; ty += 2) EMBER_STAMPS.push({ terrain: 'stone', cx: 112, cy: ty });
for (const [cx, cy] of [[110, 44], [114, 44], [104, 44], [106, 54], [118, 56], [106, 57], [112, 57], [120, 44]]) EMBER_STAMPS.push({ terrain: 'stone', cx, cy });
for (const [cx, cy] of [[121, 38], [122, 39]]) EMBER_STAMPS.push({ terrain: 'water', cx, cy });

const WALL = [480, 184], ROOF = [32, 160];

export function buildEmberforge(world, h) {
  const { obj, block, spriteObj, rand, treeAt, rocks } = h;
  const shade = (ctx, x, y, rw, rh = 4) => { ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(Math.round(x), Math.round(y), rw, rh, 0, 0, 6.3); ctx.fill(); };
  const anch = (ctx, s, x, y, a = 1) => drawSpr(ctx, s, Math.round(x - s.w / 2), Math.round(y - s.h), false, a);
  const anim = (ctx, st, key, w, hh, x, y, a = 1) => { const f = st.frame(SHEETS[key]); if (a !== 1) ctx.globalAlpha = a; ctx.drawImage(f.image, f.sx, f.sy, w, hh, Math.round(x - w / 2), Math.round(y - hh), w, hh); ctx.globalAlpha = 1; };
  const iact = (kind, x, y, r = 34, extra = {}) => world.interactables.push({ kind, x, y, r, region: 'emberforge', ...extra });
  const light = (x, y, r, flag, color) => world.lights.push({ x, y, r, flag, color });
  const E = world.ember = { collectibles: [], machGate: null, fragmentSpot: { x: 1792, y: 716 } };

  // ---------- perimeter: tree/rock ring (gaps: west entrance + east machinery gate) ----------
  const ring = (x, y) => { if (rand() < 0.35) { const s = rocks[Math.floor(rand() * rocks.length)]; spriteObj(s, x, y, [s.w - 8, 10]); } else treeAt(x, y, 'autumn'); };
  for (let x = EMBER.x0 + 6; x < EMBER.x1; x += 26) { ring(x + rand() * 8, EMBER.y0 + 4 + rand() * 6); { const r = rocks[Math.floor(rand() * rocks.length)]; spriteObj(r, x + rand() * 8, EMBER.y1 + 6 + rand() * 6, [r.w - 8, 10]); } }
  for (let y = EMBER.y0 + 26; y < EMBER.y1 - 10; y += 26) {
    if (Math.abs(y - EMBER_GATE_Y) > 34) { ring(EMBER.x0 + 2 + rand() * 6, y + rand() * 8); ring(EMBER.x1 - 4 + rand() * 6, y + rand() * 8); }
  }

  // ---------- forge building (walls + roof + chimney) ----------
  { const bx = 1712, by = 556, n = 6, bottom = by + 108;
    obj(bottom, (ctx, st) => {
      shade(ctx, bx + n * 16, bottom + 2, n * 17, 5);
      for (let i = 0; i < n; i++) ctx.drawImage(staticImg('wall'), WALL[0], WALL[1], 32, 56, bx + i * 32, by + 52, 32, 56);
      for (let i = 0; i < n / 2; i++) ctx.drawImage(staticImg('roof'), ROOF[0], ROOF[1], 64, 56, bx + i * 64, by, 64, 56);
      drawSpr(ctx, nm('door'), bx + 2 * 32 + 5, bottom - 34); drawSpr(ctx, nm('windowArch'), bx + 6, bottom - 40); drawSpr(ctx, nm('windowArch'), bx + 4 * 32 + 6, bottom - 40);
      drawSpr(ctx, nm('chimney'), bx + 150, by - 14);
      if (st.flags.main_furnace) { for (const [o, a] of [[0, 0.55], [24, 0.35]]) { const f = st.frame(SHEETS.smoke); ctx.globalAlpha = a; ctx.drawImage(f.image, f.sx, f.sy, 32, 48, bx + 144, by - 62 - o - ((st.t / 90) % 14), 32, 48); } ctx.globalAlpha = 1; }
      // banners flank the door (red when silent, blue when the forge is whole)
      drawSpr(ctx, sprite('dprop', st.flags.forge_restored ? 11 : 10), bx + 2 * 32 - 10, bottom - 62);
      drawSpr(ctx, sprite('dprop', st.flags.forge_restored ? 11 : 10), bx + 3 * 32 + 12, bottom - 62);
    }, { x: bx, y: bottom });
    block(bx + 2, by + 22, n * 32 - 4, 84);
    iact('forge_door', bx + 2 * 32 + 16, bottom + 8, 30);
  }
  // ---------- storage room (west): small shed + crates (scattered → organised) ----------
  { const bx = 1584, by = 556, n = 2, bottom = by + 108;
    obj(bottom, (ctx) => { shade(ctx, bx + 32, bottom + 2, 34, 4); for (let i = 0; i < n; i++) ctx.drawImage(staticImg('wall'), 384, 184, 32, 56, bx + i * 32, by + 52, 32, 56); ctx.drawImage(staticImg('roof'), 160, 160, 64, 56, bx, by, 64, 56); drawSpr(ctx, nm('door'), bx + 5, bottom - 34); }, { x: bx, y: bottom });
    block(bx + 2, by + 22, n * 32 - 4, 84); iact('storage', bx + 16, bottom + 8, 30);
    const R = sprite('res', 25); const half = (k) => ({ image: R.image, x: R.x + k * 16, y: R.y, w: 15, h: 20 });
    const cr = [half(0), half(1)];
    for (let i = 0; i < 8; i++) {
      const jx = (rand() - 0.5) * 50, jy = (rand() - 0.5) * 18, rot = (rand() - 0.5) * 1.2, gx = bx - 6 + (i % 4) * 17, gy = 700 + Math.floor(i / 4) * -15;
      const sx = bx + 22 + (i % 4) * 22 + jx * 0.6, sy = 712 + jy + (i > 3 ? 8 : 0);
      obj(sy + 1, (ctx, st) => {
        if (st.flags.workorders) { drawSpr(ctx, cr[i % 2], Math.round(gx), Math.round(gy + 14 - 20)); }
        else { ctx.save(); ctx.translate(Math.round(sx), Math.round(sy)); ctx.rotate(rot); drawSpr(ctx, cr[i % 2], -7, -18); ctx.restore(); }
      }, { x: sx, y: sy });
    }
    // work-order rack: papers glide along it once the order conveyor runs
    obj(724, (ctx, st) => { const x0 = 1640, y0 = 705; ctx.fillStyle = '#5a3d22'; ctx.fillRect(x0, y0, 36, 3); ctx.fillRect(x0, y0 - 14, 2, 17); ctx.fillRect(x0 + 34, y0 - 14, 2, 17);
      for (let i = 0; i < 4; i++) { const px = st.flags.workorders ? x0 + 4 + ((st.t / 60 + i * 9) % 28) : x0 + 4 + i * 7 + (i % 2) * 2; const py = st.flags.workorders ? y0 - 9 : y0 - 6 + (i % 3) * 2; ctx.fillStyle = st.flags.workorders ? '#efe2b8' : '#a99b72'; ctx.fillRect(Math.round(px), Math.round(py), 5, 7); ctx.fillStyle = '#7a6a45'; ctx.fillRect(Math.round(px) + 1, Math.round(py) + 2, 3, 1); } }, { x: 1658, y: 724 });
  }
  // ---------- small furnace (stone) ----------
  { const x = 1696, y = 740, off = sprite('furnace', 8);
    obj(y, (ctx, st) => { shade(ctx, x, y, 17); if (st.flags.furnace_small) { anim(ctx, st, 'furnaceStone', 48, 64, x, y); } else anch(ctx, off, x, y); }, { x, y }); block(x - 15, y - 12, 30, 12);
    light(x, y - 18, 70, 'furnace_small', [255, 140, 60]); iact('furnace_small', x, y + 10, 32); }
  // ---------- main furnace (brick) + anvil area ----------
  { const x = 1934, y = 724, off = sprite('furnace', 10);
    obj(y, (ctx, st) => { shade(ctx, x, y, 21, 5); if (st.flags.main_furnace) { anim(ctx, st, 'furnaceBricks', 48, 64, x, y); const f = st.frame(SHEETS.fire2); ctx.globalAlpha = 0.9; ctx.drawImage(f.image, f.sx, f.sy, 32, 48, x - 14, y - 48, 28, 40); ctx.globalAlpha = 1;
        const sm = st.frame(SHEETS.smoke); ctx.globalAlpha = 0.5; ctx.drawImage(sm.image, sm.sx, sm.sy, 32, 48, x - 16, y - 102 - ((st.t / 110) % 10), 32, 48); ctx.globalAlpha = 1; } else anch(ctx, off, x, y); }, { x, y }); block(x - 20, y - 12, 40, 12);
    light(x, y - 24, 130, 'main_furnace', [255, 120, 40]); iact('main_furnace', x - 4, y + 12, 34);
    const ax = 1872, ay = 790;
    obj(ay, (ctx, st) => { shade(ctx, ax, ay, 26, 4); if (st.flags.main_furnace) anim(ctx, st, 'anvil1', 64, 80, ax, ay + 12); else anch(ctx, sprite('anvil', 1), ax, ay); }, { x: ax, y: ay }); block(ax - 28, ay - 14, 56, 14); iact('anvil', ax, ay + 12, 34);
    light(ax, ay - 12, 60, 'main_furnace', [255, 170, 80]);
  }
  // ---------- workbench area (southwest): broken bench → repaired workshop station ----------
  { const x = 1652, y = 856;
    obj(y, (ctx, st) => { shade(ctx, x, y, 34, 5); if (st.flags.forge_workbench) anim(ctx, st, 'anvil2', 80, 80, x, y + 12); else anch(ctx, sprite('wbench', 4), x, y);
    }, { x, y }); block(x - 34, y - 16, 68, 16);
    iact('forge_workbench', x, y + 12, 38); light(x, y - 20, 60, 'forge_workbench', [255, 200, 120]);
  }
  // ---------- mechanical workshop: conveyor line + drive chain + emergency repair machine ----------
  { const ay = 926, mA = sprite('anvil', 4), mB = sprite('anvil', 3), belt = sprite('dprop', 13), ore = sprite('res', 2);
    obj(ay, (ctx, st) => { anch(ctx, mA, 1690, ay); anch(ctx, mB, 1838, ay + 2);
      for (let k = 0; k < 2; k++) drawSpr(ctx, belt, 1722 + k * 42, ay - 8);
      const items = 5; for (let i = 0; i < items; i++) { let px; if (st.flags.conveyor) px = 1724 + ((st.t / 55 + i * 17) % 80); else px = 1724 + 4 + i * 4 + (i % 2); const py = ay - 16 + (st.flags.conveyor ? 0 : (i % 2) * 2); drawSpr(ctx, ore, Math.round(px), py); }
      if (st.flags.conveyor) { ctx.fillStyle = 'rgba(255,255,255,.25)'; for (let i = 0; i < 6; i++) ctx.fillRect(1724 + ((st.t / 40 + i * 14) % 84), ay - 6, 3, 1); }
    }, { x: 1760, y: ay });
    block(1658, ay - 12, 64, 12); block(1814, ay - 12, 48, 12); iact('conveyor', 1766, ay + 14, 40); }
  { // drive chain between two iron posts
    const ax = 1700, bx = 1830, y = 880, post = sprite('dprop', 3), link = sprite('dprop', 8);
    obj(y + 4, (ctx, st) => {
      anch(ctx, post, ax, y + 8); anch(ctx, post, bx, y + 8); const on = !!st.flags.chain;
      const links = 13; for (let i = 1; i < links; i++) { const u = i / links; let x = ax + (bx - ax) * u, yy = y - 20 + Math.sin(Math.PI * u) * 12;
        if (on) { yy += Math.sin(st.t / 220 + i * 0.7) * 1.2; x += Math.sin(st.t / 300 + i) * 0.6; }
        else { if (u > 0.38 && u < 0.62) continue; yy = u < 0.5 ? y - 20 + u * 60 : y - 20 + (1 - u) * 60; }
        ctx.save(); ctx.translate(Math.round(x), Math.round(yy)); if (i % 2) ctx.scale(0.6, 1); drawSpr(ctx, link, -5, -7); ctx.restore(); }
      if (!on) { drawSpr(ctx, link, 1758, y + 2); drawSpr(ctx, link, 1773, y + 5, true); }
      else { ctx.save(); ctx.globalCompositeOperation = 'lighter'; const p = ((st.t / 450) % 1); const x = ax + (bx - ax) * p, yy = y - 20 + Math.sin(Math.PI * p) * 12; ctx.fillStyle = 'rgba(255,220,140,.55)'; ctx.fillRect(Math.round(x) - 2, Math.round(yy) - 2, 4, 4); ctx.restore(); }
    }, { x: 1765, y: y + 4 });
    block(ax - 5, y - 6, 10, 10); block(bx - 5, y - 6, 10, 10); iact('chain', 1765, y + 22, 44);
  }
  { const x = 1902, y = 980, off = sprite('anvil', 0);
    obj(y, (ctx, st) => { shade(ctx, x, y - 2, 42, 5); if (st.flags.repair_machine) { anim(ctx, st, 'anvil3', 96, 112, x, y + 12);
        const on = Math.floor(st.t / 450) % 2; ctx.save(); ctx.globalCompositeOperation = 'lighter'; const g = ctx.createRadialGradient(x - 22, y - 62, 1, x - 22, y - 62, 16); g.addColorStop(0, `rgba(255,${on ? 120 : 190},60,.9)`); g.addColorStop(1, 'rgba(255,120,40,0)'); ctx.fillStyle = g; ctx.fillRect(x - 40, y - 80, 36, 36); ctx.restore(); }
      else anch(ctx, off, x, y); }, { x, y }); block(x - 44, y - 22, 88, 22); iact('repair_machine', x, y + 10, 46);
    light(x - 20, y - 50, 70, 'repair_machine', [255, 150, 70]);
  }
  // ---------- resource yard (south): logs, coal, stone ----------
  { const lg = sprite('res', 17), lg2 = sprite('res', 15), coal = sprite('res', 1);
    obj(968, (ctx) => { shade(ctx, 1704, 966, 30, 4); for (let k = 0; k < 3; k++) drawSpr(ctx, lg, 1680, 948 + k * 7); drawSpr(ctx, lg2, 1716, 946); drawSpr(ctx, lg2, 1716, 954); drawSpr(ctx, coal, 1740, 944); }, { x: 1712, y: 968 }); block(1676, 944, 36, 26); block(1740, 954, 62, 14); iact('yard', 1716, 984, 38);
    for (const [x, y] of [[1780, 984], [1660, 982]]) { const s = rocks[Math.floor(rand() * rocks.length)]; spriteObj(s, x, y, [s.w - 8, 10]); }
  }
  // ---------- hidden exploration nook (SW corner): rocks form a pocket; three glints ----------
  { const pocket = [[1584, 934], [1604, 930], [1624, 936], [1578, 956], [1576, 978], [1636, 960], [1640, 982]];
    pocket.forEach(([x, y]) => { const s = rocks[Math.floor(rand() * rocks.length)]; spriteObj(s, x, y, [s.w - 8, 10]); });
    const items = [{ id: 'ember_key', name: 'Rusted Forge Key', sp: sprite('res', 13), x: 1590, y: 976 }, { id: 'blue_ore', name: 'Cold-Blue Ore Shard', sp: sprite('res', 2), x: 1612, y: 984 }, { id: 'old_ledger_coin', name: "Smith's Guild Coin", sp: sprite('res', 3), x: 1604, y: 955 }];
    for (const c of items) { E.collectibles.push(c);
      obj(c.y, (ctx, st) => { if (st.collected?.[c.id]) return; drawSpr(ctx, c.sp, Math.round(c.x - c.sp.w / 2), Math.round(c.y - c.sp.h)); const a = 0.4 + 0.4 * Math.sin(st.t / 260 + c.x); ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(255,235,160,${a})`; ctx.fillRect(Math.round(c.x) + Math.round(Math.sin(st.t / 400) * 4), Math.round(c.y) - 14, 2, 2); ctx.restore(); }, { x: c.x, y: c.y });
      world.interactables.push({ kind: 'collectible', id: c.id, name: c.name, x: c.x, y: c.y + 2, r: 24, region: 'emberforge' }); }
  }
  // ---------- machinery gate (east exit) ----------
  { const gx = EMBER_GATE_X, gy = EMBER_GATE_Y, pil = sprite('rock', 4), bar = sprite('dprop', 4);
    for (const dy of [-38, 38]) spriteObj(pil, gx, gy + dy + 16, [pil.w - 14, 14]);
    const col = { x: gx - 8, y: gy - 34, w: 16, h: 68 }; world.colliders.push(col); E.machGate = { x: gx, y: gy, collider: col };
    obj(gy + 30, (ctx, st) => { const p = st.mgOpen ?? 0; for (let k = 0; k < 4; k++) { const bxk = gx - 14 + k * 9; for (let j = 0; j < 3; j++) drawSpr(ctx, bar, bxk - 5, Math.round(gy - 36 + j * 20 - p * 56), false, Math.max(0, 1 - p * 1.1)); }
      if (p < 1) { ctx.fillStyle = `rgba(0,0,0,${0.25 * (1 - p)})`; ctx.fillRect(gx - 16, gy - 30, 32, 58); } }, { x: gx, y: gy + 30 });
    iact('machinery_gate', gx - 18, gy + 4, 44);
    // route stub beyond the gate: sign + torches (teaser only — Crossroads quests are not implemented yet)
    const sg = sprite('eso', 5); spriteObj(sg, gx + 38, gy + 26, [14, 8]); iact('route_sign', gx + 38, gy + 38, 34);
  }
  // ---------- fragment pedestal in front of the forge door ----------
  { const { x, y } = E.fragmentSpot; iact('fragment2', x, y + 22, 34);
    obj(y, (ctx, st) => { const s = sprite('eso', 27); anch(ctx, s, x, y + 6);
      if (!st.flags.forge_restored) return; const k = Math.min(1, (st.fragRise ?? 1)); const hover = 20 + 22 * (1 - Math.pow(1 - k, 3)); const fy = y - hover + Math.sin(st.t / 300) * 2.5;
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; const gr = ctx.createRadialGradient(x, fy, 2, x, fy, 30); gr.addColorStop(0, 'rgba(120,200,255,.9)'); gr.addColorStop(1, 'rgba(90,150,255,0)'); ctx.fillStyle = gr; ctx.fillRect(x - 32, fy - 32, 64, 64); ctx.restore();
      ctx.fillStyle = '#bfe6ff'; ctx.fillRect(Math.round(x) - 3, Math.round(fy) - 6, 6, 12); ctx.fillStyle = '#fff'; ctx.fillRect(Math.round(x) - 1, Math.round(fy) - 3, 2, 4); }, { x, y }); light(x, y - 36, 100, 'forge_restored', [140, 200, 255]);
  }
  // ---------- ambient braziers and workshop lighting ----------
  for (const [x, y] of [[1744, 686], [1840, 686]]) { light(x, y - 8, 56, 'forge_restored', [255, 160, 70]); obj(y, (ctx, st) => { if (st.flags.forge_restored) { const f = st.frame(SHEETS.bonfireLit); ctx.drawImage(f.image, f.sx, f.sy, 32, 32, x - 16, y - 28, 32, 32); } else drawSpr(ctx, nm('ringDark'), x - 14, y - 20); }, { x, y }); }
  // routes ambient NPCs and patrols may use (consumed by ambient.js)
  E.zones = { forge: { x: 1620, y: 690, w: 300, h: 110 }, yard: { x: 1650, y: 940, w: 160, h: 40 }, road: { x: 1580, y: 750, w: 360, h: 36 } };
}
