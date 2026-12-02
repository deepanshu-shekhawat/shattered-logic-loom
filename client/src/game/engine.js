import { Ambient, animFor, AS } from './ambient.js';
import { preload, sheet, bodyPath, playerSheets, tintSheet, tintMul, feetOf, NPC_ANIMS, crop, sprite, drawSpr } from './assets.js';
import { S, makeEnemy, stepEnemy, damageEnemy, swingTargets, applyPlayerHit } from './combat.js';
import { buildInterior } from './dungeonWorld.js';
import { getLayout } from './dungeons/registry.js';
import { buildWorld, WPX, HPX, T, CENTER, waterBlocked, mulberry, ABANDONED_SITE } from './worldgen.js';
import { inEmber, EMBER_FLAGS } from './emberforge.js';
const NULL_AMB = { agents: [], update() {}, nearest: () => null, line: () => '' };
const inVillageXY = (x, y) => Math.abs(x - CENTER.x) < 22 * T && Math.abs(y - CENTER.y) < 20 * T;

const DIRS = { down: 'down', up: 'up', left: 'side', right: 'side' };
export const NPC_DEFS = {
  mira: { name: 'Mira', title: 'Village Architect', anim: 'peasant' },
  bram: { name: 'Bram', title: 'Blacksmith', anim: 'knight' },
  sera: { name: 'Sera', title: 'Archivist', anim: 'wizard' },
  nyx: { name: 'Nyx', title: 'Rune Keeper', anim: 'rogue' },
};
export class Engine {
  constructor(canvas, cb) { this.canvas = canvas; this.ctx = canvas.getContext('2d'); this.cb = cb; this.keys = new Set(); this.flags = {}; this.paused = false; this.locked = false; this.t = 0; this.scale = 3; this.cam = { x: 0, y: 0 }; this.sheets = new Map(); this.stats = { fps: 0 }; }
  async init(saved) {
    await preload();
    this.world = buildWorld();
    const ps = playerSheets();
    this.pSheets = Object.fromEntries(Object.entries(ps).map(([k, v]) => [k, tintSheet(v)]));
    this.pFeet = feetOf(ps.idle_down);
    this.player = { x: saved?.x || this.world.spawn.x, y: saved?.y || this.world.spawn.y, dir: 'down', hp: 5, maxHp: 5, action: null, hurtUntil: 0, moving: false, running: false, dead: false };
    if (!saved?.x) { this.player.x = CENTER.x + 40; this.player.y = CENTER.y + 90; }
    this.npcs = Object.entries(this.world.npcSpots).map(([id, p]) => { const d = NPC_DEFS[id]; const a = NPC_ANIMS[d.anim]; const sh = sheet(a.idle); return { id, ...d, x: p.x, y: p.y, sh, feet: feetOf(sh), flip: false }; });
    this.portraits = {};
    for (const n of this.npcs) { const f = n.feet; const c = crop(n.sh, 0, { x: Math.max(0, f.left - 3), y: Math.max(0, f.top - 1), w: Math.min(n.sh.w, f.right - f.left + 7), h: Math.min(n.sh.h - f.top, Math.round((f.feetY - f.top) * 0.55)) }); this.portraits[n.id] = c.toDataURL(); }
    // corrupted creatures roam the wilds (outside village + sealed enclaves)
    const rnd = mulberry(77); this.enemies = []; this.fx = []; this.pickups = []; this.shake = 0; this.dg = { claims: new Set(), doorOpen: {}, secretOpen: false };
    while (this.enemies.length < 16) {
      const x = 80 + rnd() * (WPX - 160), y = 80 + rnd() * (HPX - 160);
      if (Math.abs(x - CENTER.x) < 26 * T && Math.abs(y - CENTER.y) < 24 * T) continue; if (waterBlocked(this.world, x, y) || this.hits(x, y, 6, 4)) continue;
      if (this.world.sites.some((s) => Math.hypot(x / T - s.tx, y / T - s.ty) < 11)) continue; if (Math.hypot(x / T - ABANDONED_SITE.tx, y / T - ABANDONED_SITE.ty) < 9) continue;
      const kind = rnd() < 0.5 ? 'orc' : 'skeleton'; rnd(); rnd();
      this.enemies.push(makeEnemy('wild_' + kind, x, y));
    }
    // Emberforge patrols (fixed homes so layout is deterministic)
    for (const [kind, x, y] of [['skeleton', 1712, 962], ['orc', 1818, 962], ['skeleton', 1640, 640]]) this.enemies.push(makeEnemy('wild_' + kind, x, y, { region: 'emberforge' }));
    try { this.collected = JSON.parse(localStorage.getItem('loom_collected') || '{}'); } catch { this.collected = {}; }
    this.ambient = new Ambient({ hits: (x, y, hw, hh) => this.hits(x, y, hw, hh) }); this.ambSheets = new Map();
    this.gateOpen = {}; this.mgOpen = 0; this.region = null; this.fragT0 = 0;
    this.resize(); this.cam.x = this.player.x; this.cam.y = this.player.y; this.setFlags(this.flags);
  }
  setFlags(f) {
    const prev = this.flags || {}; this.flags = { ...f }; if (!this.world) return;
    const first = !this.flagsSeen; this.flagsSeen = true;
    if (this.flags.loom_fragment && !prev.loom_fragment && !first) { this.gateAnim = this.t; this.cb.onToast?.('The seal on the eastern road dissolves — the way to Emberforge is open.'); }
    if (this.flags.loom_fragment && first) this.gateOpen.emberforge = 1;
    if (this.flags.forge_restored && !prev.forge_restored) { if (first) { this.mgOpen = 1; this.fragT0 = -1e9; } else { this.mgAnim = this.t; this.fragT0 = this.t; this.cb.onToast?.('The machinery gate grinds open — the second Loom fragment rises!'); } }
    this.syncGates();
  }
  syncGates() { const g = this.world?.gates.find((x) => x.id === 'emberforge'); if (g?.collider) g.collider.off = (this.gateOpen.emberforge ?? 0) > 0.55; const m = this.world?.ember?.machGate; if (m) m.collider.off = this.mgOpen > 0.55; }
  talk(id) { const a = this.ambient.agents.find((x) => x.id === id); if (!a) return null; a.dir = this.player.x < a.x ? 'left' : 'right'; a.target = null; a.state = AS.PAUSE; a.timer = 3.5; a.moving = false; return { name: a.name, line: this.ambient.line(a, { flags: this.flags }) }; }
  ambLook(a) {
    const key = a.id; let L = this.ambSheets.get(key); if (L) return L;
    if (a.look.kind === 'npc') { const n = NPC_ANIMS[a.look.npc]; const idle = sheet(n.idle), run = sheet(n.run); L = { npc: true, idle, run, fi: feetOf(idle), fr: feetOf(run) }; }
    else { const o = { shirt: a.look.shirt, pants: a.look.pants }; const get = (nm, d) => tintSheet(sheet(bodyPath(nm, d)), o); L = { npc: false, get, cache: {} }; L.feet = feetOf(get('idle', 'down')); }
    this.ambSheets.set(key, L); return L;
  }
  drawAgent(g, a) {
    const L = this.ambLook(a), an = animFor(a); let sh, feet, once = false;
    if (L.npc) { const moving = a.state === AS.WALK; sh = moving ? L.run : L.idle; feet = moving ? L.fr : L.fi; an.flip = a.dir === 'left'; }
    else { const k = an.name + an.dir; sh = L.cache[k] || (L.cache[k] = L.get(an.name, an.dir)); feet = L.feet; }
    const f = a.state === AS.ACT ? this.pick(sh, a.actT * 1000) : this.pick(sh, this.t + a.steps * 0 + (a.id.length * 130));
    const x = Math.round(a.x), y = Math.round(a.y); g.fillStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.ellipse(x, y, 7, 3, 0, 0, 6.3); g.fill();
    if (an.flip) { g.save(); g.translate(x, 0); g.scale(-1, 1); g.drawImage(f.image, f.sx, f.sy, sh.w, sh.h, -feet.cx, y - feet.feetY, sh.w, sh.h); g.restore(); } else g.drawImage(f.image, f.sx, f.sy, sh.w, sh.h, x - feet.cx, y - feet.feetY, sh.w, sh.h);
  }
  collect(id) { if (this.collected[id]) return false; this.collected[id] = true; try { localStorage.setItem('loom_collected', JSON.stringify(this.collected)); } catch { /* ignore */ } return true; }
  resize() { const c = this.canvas; const dpr = 1; c.width = c.clientWidth * dpr; c.height = c.clientHeight * dpr; this.scale = Math.max(2, Math.min(5, Math.round(Math.min(c.width / 380, c.height / 230)))); this.light = this.light || document.createElement('canvas'); this.light.width = c.width; this.light.height = c.height; }
  start() { this.running = true; let last = performance.now(), fa = 0, fc = 0; const loop = (now) => { if (!this.running) return; const dt = Math.min(0.05, (now - last) / 1000); last = now; fa += dt; fc++; if (fa >= 1) { this.stats.fps = fc; fa = 0; fc = 0; } this.t = now; if (!this.paused) this.update(dt); this.render(); this.raf = requestAnimationFrame(loop); }; this.raf = requestAnimationFrame(loop); this.saveTimer = setInterval(() => { const q = this.savePos(); this.cb.onPosition?.(q.x, q.y); }, 8000); }
  stop() { this.running = false; cancelAnimationFrame(this.raf); clearInterval(this.saveTimer); }
  key(code, down) { if (down) this.keys.add(code); else this.keys.delete(code); }
  // ---- collision ----
  hits(x, y, hw = 5, hh = 3) {
    const w = this.world, WP = w.WPX, HP = w.HPX;
    if (x - hw < 4 || y - hh < 4 || x + hw > WP - 4 || y + hh > HP - 4) return true;
    if (w.solid) { const sl = (px, py) => w.solid[Math.floor(py / T) * w.W + Math.floor(px / T)]; if (sl(x - hw, y - hh) || sl(x + hw, y - hh) || sl(x - hw, y + hh) || sl(x + hw, y + hh)) return true; }
    else if (waterBlocked(w, x - hw, y - hh) || waterBlocked(w, x + hw, y - hh) || waterBlocked(w, x - hw, y + hh) || waterBlocked(w, x + hw, y + hh)) return true;
    for (const c of w.colliders) if (!c.off && x + hw > c.x && x - hw < c.x + c.w && y + hh > c.y && y - hh < c.y + c.h) return true;
    return false;
  }
  move(e, dx, dy, hw = 5, hh = 3) { if (!this.hits(e.x + dx, e.y, hw, hh)) e.x += dx; if (!this.hits(e.x, e.y + dy, hw, hh)) e.y += dy; }
  // ---- update ----
  update(dt) {
    const p = this.player, k = this.keys, now = this.t;
    if (p.action && now - p.action.t0 > p.action.dur) { if (p.action.type === 'death') { if (!p.action.respawned) { p.action.respawned = true; if (now - p.action.t0 > p.action.dur + 900) this.respawn(); } } else p.action = null; }
    if (p.action?.type === 'death' && now - p.action.t0 > p.action.dur + 900) this.respawn();
    p.moving = false;
    if (this.fade) { const f = this.fade; const el = now - f.t0; if (f.phase === 'out' && el >= f.dur) { f.fn(); f.phase = 'in'; f.t0 = now; } else if (f.phase === 'in' && el >= f.dur) this.fade = null; }
    if (p.kx || p.ky) { this.move(p, p.kx * dt, p.ky * dt); p.kx *= Math.pow(0.0005, dt); p.ky *= Math.pow(0.0005, dt); if (Math.abs(p.kx) < 2 && Math.abs(p.ky) < 2) p.kx = p.ky = 0; }
    if (!this.locked && !this.fade && !p.dead && !(p.action && p.action.type !== 'hit')) {
      let ax = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0), ay = (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0);
      if (ax || ay) { const l = Math.hypot(ax, ay); p.running = k.has('ShiftLeft') || k.has('ShiftRight'); const sp = (p.running ? 92 : 58) * dt; this.move(p, (ax / l) * sp, (ay / l) * sp); p.moving = true; p.dir = Math.abs(ax) > Math.abs(ay) ? (ax > 0 ? 'right' : 'left') : ay > 0 ? 'down' : 'up'; }
    }
    // derive door state from server flags unless a transition animation is playing (robust to load order)
    if (this.gateAnim === undefined) { const v = this.flags.loom_fragment ? 1 : 0; if (this.gateOpen.emberforge !== v) { this.gateOpen.emberforge = v; this.syncGates(); } }
    if (this.mgAnim === undefined) { const v = this.flags.forge_restored ? 1 : 0; if (this.mgOpen !== v) { this.mgOpen = v; this.syncGates(); } if (v && !this.fragT0) this.fragT0 = -1e9; }
    if (this.gateAnim !== undefined) { this.gateOpen.emberforge = Math.min(1, (now - this.gateAnim) / 1400); this.syncGates(); if (this.gateOpen.emberforge >= 1) this.gateAnim = undefined; }
    if (this.mgAnim !== undefined) { this.mgOpen = Math.min(1, (now - this.mgAnim) / 1800); this.syncGates(); if (this.mgOpen >= 1) this.mgAnim = undefined; }
    if (!this.interior) { const r = inEmber(p.x, p.y) ? 'emberforge' : (Math.abs(p.x - CENTER.x) < 22 * T && Math.abs(p.y - CENTER.y) < 20 * T) ? 'firstlight' : 'wilds'; if (r !== this.region) { const old = this.region; this.region = r; this.cb.onRegion?.(r, old); } }
    this.ambient.update(dt, p, this.flags);
    // npc facing + interaction target
    if (this.interior) this.updateInterior(dt);
    for (const n of this.npcs) n.flip = this.player.x < n.x;
    let best = null, bd = 1e9;
    for (const n of this.npcs) { const d = Math.hypot(p.x - n.x, p.y - n.y); if (d < 34 && d < bd) { best = { kind: 'npc', id: n.id, name: n.name }; bd = d; } }
    if (!best || best.kind !== 'npc') { const a = this.ambient.nearest(p.x, p.y, 30); if (a && Math.hypot(p.x - a.x, p.y - a.y) < bd) { best = { kind: 'amb', id: a.id, name: a.name, x: a.x, y: a.y }; bd = Math.hypot(p.x - a.x, p.y - a.y); } }
    for (const it of this.world.interactables) { const d = Math.hypot(p.x - it.x, p.y - it.y); if (d < it.r && d < bd) { best = it; bd = d; } }
    this.target = this.locked || this.fade ? null : best; this.cb.onPrompt?.(this.target);
    // enemies
    for (const e of this.enemies) this.updateEnemy(e, dt);
    this.fx = this.fx.filter((f) => this.t - f.t0 < f.dur); this.stepPickups(dt);
    // camera (pixel-perfect: integer world px)
    const vw = this.canvas.width / this.scale, vh = this.canvas.height / this.scale;
    const WP = this.world.WPX, HP = this.world.HPX; const tx = WP <= vw ? WP / 2 : Math.max(vw / 2, Math.min(WP - vw / 2, p.x)), ty = HP <= vh ? HP / 2 : Math.max(vh / 2, Math.min(HP - vh / 2, p.y - 10));
    this.cam.x += (tx - this.cam.x) * Math.min(1, dt * 8); this.cam.y += (ty - this.cam.y) * Math.min(1, dt * 8);
  }
  respawn() {
    const p = this.player; p.hp = p.maxHp; p.dead = false; p.action = null; p.kx = p.ky = 0; this.cb.onHp?.(p.hp, p.maxHp);
    if (this.interior) { p.x = this.world.spawn.x; p.y = this.world.spawn.y; this.spawnInteriorEnemies(); this.cb.onBoss?.(null); this.cb.onToast?.('You collapse… and wake in the entrance. The house has stirred again.'); return; }
    p.x = CENTER.x; p.y = CENTER.y + 50; this.cb.onToast?.('You wake beside the village bonfire.');
  }
  addFx(x, y, text, color = '#fff', big = false) { this.fx.push({ x, y, text, color, big, t0: this.t, dur: big ? 1100 : 800, dx: (Math.random() - 0.5) * 10 }); }
  hurt(dmg, from) {
    const p = this.player; if (!applyPlayerHit(p, this.t, dmg, from || { x: p.x, y: p.y + 1 })) return; this.cb.onHp?.(p.hp, p.maxHp); this.addFx(p.x, p.y - 26, '-' + dmg, '#ff6b5e', dmg > 1); this.shake = this.t + (dmg > 1 ? 260 : 120);
    if (p.hp <= 0) { p.dead = true; p.action = { type: 'death', t0: this.t, dur: 800 }; this.cb.onDeath?.(); } else p.action = { type: 'hit', t0: this.t, dur: 300 };
  }
  attack() {
    const p = this.player; if (p.dead || this.locked || this.fade || (p.action && p.action.type !== 'hit')) return; p.action = { type: 'slice', t0: this.t, dur: 420 };
    setTimeout(() => {
      if (this.player !== p || p.dead) return; const sv = this.enemies;
      for (const e of swingTargets(p, sv, 30)) {
        const r = damageEnemy(e, 1, this.t, p); if (!r) continue;
        this.addFx(e.x, e.y - 30 * (e.cfg.scale || 1), r.crit ? r.dealt + '!' : String(r.dealt), r.crit ? '#ffd24a' : '#ffffff', r.crit);
        if (r.killed) { this.addFx(e.x, e.y - 44 * (e.cfg.scale || 1), e.cfg.tier === 'boss' ? 'GUARDIAN DEFEATED' : 'defeated', '#f4d58d', e.cfg.tier === 'boss'); this.onEnemyDeath(e); }
        else if (e.cfg.tier === 'boss') this.cb.onBoss?.({ name: e.cfg.name, hp: e.hp, max: e.maxHp });
      }
    }, 160);
  }
  onEnemyDeath(e) {
    const showDrop = () => {
      if (e.drops && this.interior && !this.dg.claims.has(e.drops)) this.pickups.push({ kind: 'key', claim: e.drops, x: e.x, y: e.y, t0: this.t });
    };
    const granted = this.cb.onKill?.(e);
    if (e.drops && granted?.then) granted.then((result) => { if (result) showDrop(); }).catch((error) => this.cb.onToast?.(error.message));
    else showDrop();
    if (e.cfg.tier === 'boss') { this.shake = this.t + 500; this.cb.onBoss?.(null); }
  }
  interact() { return this.target; }
  updateEnemy(e, dt) {
    if (e.state === S.DEAD) { if (e.respawn && this.t - e.dieAt > 25000) { e.state = S.IDLE; e.hp = e.maxHp; e.x = e.hx; e.y = e.hy; e.vx = e.vy = 0; } return; }
    const p = this.player, village = !this.interior && inVillageXY(p.x, p.y);
    const env = { player: p, now: this.t, hits: (x, y, hw, hh) => this.hits(x, y, hw, hh), enemies: this.enemies, maxAttackers: 2, noLos: !this.interior, playerTargetable: !village,
      hurtPlayer: (dmg, en, power) => this.hurt(dmg, en),
      move: (en, dx, dy, hw, hh) => { if (!this.interior && inVillageXY(en.x + dx, en.y + dy)) return; this.move(en, dx, dy, hw, hh); },
      allowed: (x, y) => this.interior || !inVillageXY(x, y) };
    const before = e.state; stepEnemy(e, dt, env); if (e.cfg.tier === 'boss' && !e.dormant && (e.state !== before || e.hp !== e.lastBar)) { e.lastBar = e.hp; this.cb.onBoss?.({ name: e.cfg.name, hp: e.hp, max: e.maxHp, vulnerable: !!e.vulnerable, power: !!e.atk?.power }); }
  }
  // ---- interiors (dungeons + ordinary houses) ----
  esp(e) {
    const c = e.cfg, key = c.sprite + (c.tint ? c.tint.join() : ''); this.espC = this.espC || new Map(); let v = this.espC.get(key); if (v) return v;
    const a = NPC_ANIMS[c.sprite === 'zombie' ? 'orc' : c.sprite]; let idle = sheet(a.idle), run = sheet(a.run), death = sheet(a.death);
    if (c.sprite === 'zombie') { const m = c.tint || [150, 190, 140]; [idle, run, death] = [idle, run, death].map((sh) => tintMul(sh, m, c.tier === 'elite' ? 0.7 : 0.5)); }
    else if (c.tint) [idle, run, death] = [idle, run, death].map((sh) => tintMul(sh, c.tint, 0.85));
    v = { idle, run, death, fi: feetOf(idle), fr: feetOf(run) }; this.espC.set(key, v); return v;
  }
  enterInterior(id, state) {
    const L = getLayout(id); if (!L || this.interior || this.fade) return false; const p = this.player;
    this.fade = { t0: this.t, dur: 320, phase: 'out', fn: () => {
      this.ow = { world: this.world, enemies: this.enemies, npcs: this.npcs, ambient: this.ambient, pos: { x: p.x, y: p.y, dir: p.dir }, region: this.region };
      this.interiors = this.interiors || {}; this.world = this.interiors[id] || (this.interiors[id] = buildInterior(L)); this.interior = L; this.npcs = []; this.ambient = NULL_AMB; this.pickups = []; this.fx = [];
      p.x = this.world.spawn.x; p.y = this.world.spawn.y; p.dir = 'down'; p.kx = p.ky = 0; this.encTriggered = {}; this.curRoom = null; this.setDungeonState(state || {});
      this.spawnInteriorEnemies(); this.cam.x = p.x; this.cam.y = p.y; this.keys.clear(); this.cb.onInterior?.(L);
    } }; return true;
  }
  exitInterior() {
    if (!this.interior || this.fade) return false; const p = this.player;
    this.fade = { t0: this.t, dur: 320, phase: 'out', fn: () => {
      const o = this.ow; this.world = o.world; this.enemies = o.enemies; this.npcs = o.npcs; this.ambient = o.ambient; p.x = o.pos.x; p.y = o.pos.y; p.dir = o.pos.dir; p.kx = p.ky = 0; this.interior = null; this.pickups = []; this.fx = []; this.ow = null;
      this.region = o.region; this.cam.x = p.x; this.cam.y = p.y; this.keys.clear(); this.cb.onBoss?.(null); this.cb.onInterior?.(null); this.cb.onRoom?.(null);
    } }; return true;
  }
  /** Position to persist: while inside, the OVERWORLD position (so a reload never strands the player in an interior). */
  savePos() { const p = this.interior && this.ow ? this.ow.pos : this.player; return { x: Math.round(p.x), y: Math.round(p.y) }; }
  setDungeonState(state) {
    const claims = new Set(state.claims || []); this.dg.claims = claims; if (!this.interior) return; const L = this.interior;
    if (L.secret) this.dg.secretOpen = this.dg.secretOpen || false; this.syncDoors();
  }
  syncDoors() {
    const w = this.world; if (!w?.doors) return; const cl = this.dg.claims;
    for (const d of w.doors) { const open = (d.openWhen?.claims || []).length ? d.openWhen.claims.every((c) => cl.has(c)) : (d.openWhenAny || []).some((c) => cl.has(c)); this.dg.doorOpen[d.id] = open; d.collider.off = open; }
    if (w.secret) w.secret.off = !!this.dg.secretOpen;
  }
  openSecret() { this.dg.secretOpen = true; this.syncDoors(); this.shake = this.t + 300; }
  spawnInteriorEnemies() {
    const L = this.interior, list = []; if (!L) return;
    for (const d of L.enemies || []) {
      if (d.claim && this.dg.claims.has(d.claim) && d.type === 'skeleton_guardian') continue; // the boss stays defeated
      const x = d.tx * T + 8, y = d.ty * T + 8; const e = makeEnemy(d.type, x, y, { id: d.id, claim: d.claim, room: d.room, drops: d.drops, respawn: false, dormant: !!d.room, patrol: d.patrol?.map(([a, b]) => ({ x: a * T + 8, y: b * T + 8 })) });
      list.push(e);
    }
    this.enemies = list; this.encTriggered = {};
  }
  updateInterior(dt) {
    const L = this.interior, p = this.player, now = this.t; if (!L) return;
    const room = this.world.roomAt(Math.floor(p.x / T), Math.floor(p.y / T)); if (room && room !== this.curRoom) { this.curRoom = room; this.cb.onRoom?.(L.rooms[room], room); }
    for (const [k, enc] of Object.entries(L.encounters || {})) {
      if (this.encTriggered[k]) continue; const [x1, y1, x2, y2] = enc.enter; const tx = p.x / T, ty = p.y / T;
      if (tx >= x1 && tx <= x2 + 1 && ty >= y1 && ty <= y2 + 1) { this.encTriggered[k] = true; for (const e of this.enemies) if (e.room === k && e.state !== S.DEAD) { e.dormant = false; e.alerted = now + 150 + Math.random() * 1100; }
        const boss = this.enemies.find((e) => e.room === k && e.cfg.tier === 'boss'); if (boss) { this.cb.onBoss?.({ name: boss.cfg.name, hp: boss.hp, max: boss.maxHp }); this.cb.onToast?.('The Skeleton Guardian rises!'); this.shake = now + 400; } else this.cb.onToast?.('Something stirs in the chamber…'); }
    }
  }
  stepPickups(dt) {
    const p = this.player; for (const k of this.pickups) { const d = Math.hypot(p.x - k.x, p.y - k.y); if (d < 15 && !p.dead) { k.done = true; this.cb.onPickup?.(k); } }
    this.pickups = this.pickups.filter((k) => !k.done);
  }
  // ---- rendering ----
  frame(base, key) { let sh = this.sheets.get(base); if (!sh) { sh = sheet(base); this.sheets.set(base, sh); } return this.pick(sh, this.t); }
  pick(sh, t0) { const total = sh.d.reduce((a, b) => a + b, 0); let m = t0 % total, i = 0; while (m >= sh.d[i]) { m -= sh.d[i]; i++; } return { image: sh.image, sx: (i % sh.cols) * sh.w, sy: Math.floor(i / sh.cols) * sh.h }; }
  pickOnce(sh, el) { const total = sh.d.reduce((a, b) => a + b, 0); let m = Math.min(el, total - 1), i = 0; while (m >= sh.d[i]) { m -= sh.d[i]; i++; } return { image: sh.image, sx: (i % sh.cols) * sh.w, sy: Math.floor(i / sh.cols) * sh.h }; }
  playerDraw(ctx) {
    const p = this.player; let name = 'idle', once = false;
    if (p.action?.type === 'death') { name = 'death'; once = true; } else if (p.action?.type === 'slice') { name = 'slice'; once = true; } else if (p.action?.type === 'hit') { name = 'hit'; once = true; } else if (p.action?.type === 'collect') { name = 'collect'; once = true; } else if (p.moving) name = p.running ? 'run' : 'walk';
    const sh = this.pSheets[`${name}_${DIRS[p.dir]}`]; const f = once ? this.pickOnce(sh, this.t - p.action.t0) : this.pick(sh, this.t);
    const flip = p.dir === 'left'; const x = Math.round(p.x), y = Math.round(p.y);
    ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(x, y, 7, 3, 0, 0, 6.3); ctx.fill();
    if (p.hurtUntil > this.t && Math.floor(this.t / 80) % 2 && !p.dead) ctx.globalAlpha = 0.5;
    const ox = this.pFeet.cx, oy = this.pFeet.feetY;
    if (flip) { ctx.save(); ctx.translate(x, 0); ctx.scale(-1, 1); ctx.drawImage(f.image, f.sx, f.sy, sh.w, sh.h, -ox, y - oy, sh.w, sh.h); ctx.restore(); } else ctx.drawImage(f.image, f.sx, f.sy, sh.w, sh.h, x - ox, y - oy, sh.w, sh.h);
    ctx.globalAlpha = 1;
  }
  drawChar(ctx, sh, feet, x, y, flip, once, el) { const f = once ? this.pickOnce(sh, el) : this.pick(sh, this.t); x = Math.round(x); y = Math.round(y); ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(x, y, 7, 3, 0, 0, 6.3); ctx.fill(); if (flip) { ctx.save(); ctx.translate(x, 0); ctx.scale(-1, 1); ctx.drawImage(f.image, f.sx, f.sy, sh.w, sh.h, -feet.cx, y - feet.feetY, sh.w, sh.h); ctx.restore(); } else ctx.drawImage(f.image, f.sx, f.sy, sh.w, sh.h, x - feet.cx, y - feet.feetY, sh.w, sh.h); }
  drawEnemy(g, e) {
    const sp = this.esp(e), c = e.cfg, sc = c.scale || 1, x = Math.round(e.x), y = Math.round(e.y), dead = e.state === S.DEAD;
    const run = e.state === S.CHASE || e.state === S.PATROL; const sh = dead ? sp.death : run ? sp.run : sp.idle, ft = run || dead ? sp.fr : sp.fi;
    const f = dead ? this.pickOnce(sh, this.t - e.dieAt) : this.pick(sh, this.t + (e.id.length * 97));
    const winding = e.state === S.ATTACK && e.atk?.phase === 'windup', prog = winding ? e.atk.prog : 0; const back = winding ? (e.flip ? 1 : -1) * prog * 3 : 0;
    g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(x, y, 7 * sc, 3 * sc, 0, 0, 6.3); g.fill();
    if (winding) { const r = e.atk.power ? e.atk.radius : c.range + 4; g.save(); g.fillStyle = `rgba(255,50,40,${0.10 + 0.28 * prog})`; g.strokeStyle = `rgba(255,90,60,${0.35 + 0.5 * prog})`; g.beginPath(); g.ellipse(x, y, r, r * 0.6, 0, 0, 6.3); g.fill(); if (e.atk.power) { g.beginPath(); g.ellipse(x, y, r * prog, r * prog * 0.6, 0, 0, 6.3); g.stroke(); } g.restore(); }
    g.save(); g.translate(x + back, y); if (e.hitAt && this.t - e.hitAt < 120) g.globalAlpha = 0.5; if (e.state === S.RECOVER && !dead && Math.floor(this.t / 120) % 2) g.globalAlpha = 0.8; g.scale((e.flip ? -1 : 1) * sc, sc);
    g.drawImage(f.image, f.sx, f.sy, sh.w, sh.h, -ft.cx, -ft.feetY, sh.w, sh.h); if (winding) { g.globalCompositeOperation = 'source-atop'; }
    g.restore(); g.globalAlpha = 1;
    if (winding) { g.fillStyle = '#ff5a48'; g.fillRect(x - 1 + back, y - (sp.fi.feetY - sp.fi.top) * sc - 8, 2, 5); g.fillRect(x - 1 + back, y - (sp.fi.feetY - sp.fi.top) * sc - 2, 2, 2); }
    if (e.state === S.RECOVER && !dead) { g.fillStyle = '#ffe27a'; for (let i = 0; i < 3; i++) { const a = this.t / 200 + i * 2.1; g.fillRect(Math.round(x + Math.cos(a) * 6), Math.round(y - (sp.fi.feetY - sp.fi.top) * sc - 4 + Math.sin(a) * 2), 2, 2); } }
    if (!dead && e.hp < e.maxHp && c.tier !== 'boss') { const w = 16, top = y - (sp.fi.feetY - sp.fi.top) * sc - 6; g.fillStyle = '#000'; g.fillRect(x - w / 2 - 1, top - 1, w + 2, 4); g.fillStyle = '#5a1a1a'; g.fillRect(x - w / 2, top, w, 2); g.fillStyle = c.tier === 'elite' ? '#ffb347' : '#d33'; g.fillRect(x - w / 2, top, Math.max(0, Math.round((w * e.hp) / e.maxHp)), 2); }
  }
  drawPickup(g, k) { const b = Math.sin((this.t - k.t0) / 200) * 2, x = Math.round(k.x), y = Math.round(k.y); g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(x, y, 5, 2, 0, 0, 6.3); g.fill(); g.save(); g.globalCompositeOperation = 'lighter'; const gr = g.createRadialGradient(x, y - 8, 1, x, y - 8, 14); gr.addColorStop(0, 'rgba(255,230,150,.7)'); gr.addColorStop(1, 'rgba(255,200,80,0)'); g.fillStyle = gr; g.fillRect(x - 14, y - 22, 28, 28); g.restore(); const s = sprite('res', 13); g.drawImage(s.image, s.x, s.y, s.w, s.h, x - s.w, Math.round(y - 12 + b - s.h), s.w * 2, s.h * 2); }
  render() {
    const c = this.canvas, ctx = this.ctx, S = this.scale, w = this.world; if (!w) return;
    if (c.width !== c.clientWidth || c.height !== c.clientHeight) this.resize();
    ctx.imageSmoothingEnabled = false; ctx.fillStyle = this.interior ? '#050408' : '#10150d'; ctx.fillRect(0, 0, c.width, c.height);
    const vw = c.width / S, vh = c.height / S; const sh = this.shake > this.t ? (Math.random() - 0.5) * 3 : 0; const cx = Math.round(this.cam.x - vw / 2 + sh), cy = Math.round(this.cam.y - vh / 2 + sh);
    ctx.save(); ctx.scale(S, S); ctx.translate(-cx, -cy);
    ctx.drawImage(w.ground, 0, 0);
    const st = { t: this.t, flags: this.flags, frame: (b, k) => this.frame(b, k), gateOpen: this.gateOpen, mgOpen: this.mgOpen, collected: this.collected, fragRise: Math.max(0, (this.t - this.fragT0) / 3000), dg: this.dg };
    const vis = []; const m = 160;
    for (const o of w.objs) if (o.x === undefined || (o.x > cx - m && o.x < cx + vw + m && o.y > cy - 40 && o.y < cy + vh + m + 120)) vis.push(o);
    const draws = vis.map((o) => ({ y: o.back ? -1 : o.y, f: (g) => o.draw(g, st) }));
    for (const n of this.npcs) draws.push({ y: n.y, f: (g) => this.drawChar(g, n.sh, n.feet, n.x, n.y, n.flip) });
    for (const a of this.ambient.agents) if (Math.abs(a.x - this.cam.x) < vw / 2 + 40 && Math.abs(a.y - this.cam.y) < vh / 2 + 60) draws.push({ y: a.y, f: (g) => this.drawAgent(g, a) });
    for (const e of this.enemies) { if (e.state === S.DEAD && e.respawn && this.t - e.dieAt > 20000) continue; draws.push({ y: e.y, f: (g) => this.drawEnemy(g, e) }); }
    for (const k of this.pickups) draws.push({ y: k.y, f: (g) => this.drawPickup(g, k) });
    draws.push({ y: this.player.y, f: (g) => this.playerDraw(g) });
    draws.sort((a, b) => a.y - b.y); for (const d of draws) d.f(ctx);
    // interaction marker
    if (this.target) { const tx = this.target.x ?? this.npcs.find((n) => n.id === this.target.id)?.x, ty = (this.target.y ?? 0) - (this.target.kind === 'npc' ? 40 : 28); const bob = Math.sin(this.t / 200) * 2; const nx = this.target.kind === 'npc' ? this.npcs.find((n) => n.id === this.target.id) : null; const mx = nx ? nx.x : tx, my = nx ? nx.y - 42 : ty; ctx.fillStyle = '#f4d58d'; ctx.fillRect(Math.round(mx) - 5, Math.round(my + bob) - 5, 10, 10); ctx.fillStyle = '#2b1d12'; ctx.fillRect(Math.round(mx) - 3, Math.round(my + bob) - 3, 6, 6); ctx.fillStyle = '#f4d58d'; ctx.fillRect(Math.round(mx) - 1, Math.round(my + bob) - 2, 2, 4); }
    for (const f of this.fx) { const a = (this.t - f.t0) / f.dur; ctx.globalAlpha = 1 - a * a; ctx.font = (f.big ? 'bold 12px' : 'bold 8px') + ' monospace'; ctx.textAlign = 'center'; const x = Math.round(f.x + f.dx * a), y = Math.round(f.y - a * 18); ctx.fillStyle = '#000'; ctx.fillText(f.text, x + 1, y + 1); ctx.fillStyle = f.color; ctx.fillText(f.text, x, y); } ctx.globalAlpha = 1; ctx.textAlign = 'start';
    ctx.restore();
    // ---- lighting / restoration mood ----
    const set = this.region === 'emberforge' ? EMBER_FLAGS : ['bonfire', 'bridge', 'granary', 'garden', 'lanterns', 'workbench', 'fences', 'loom_fragment'];
    const done = set.filter((f) => this.flags[f]).length * (8 / set.length);
    const dark = w.dark ?? (0.46 - 0.34 * (done / 8)); const lg = this.light.getContext('2d'); lg.globalCompositeOperation = 'source-over'; lg.clearRect(0, 0, c.width, c.height); lg.fillStyle = `rgba(14,10,38,${dark})`; lg.fillRect(0, 0, c.width, c.height);
    lg.globalCompositeOperation = 'destination-out';
    for (const l of w.lights) { if (l.flag && !this.flags[l.flag]) continue; const x = (l.x - cx) * S, y = (l.y - cy) * S, r = l.r * S * (1 + Math.sin(this.t / 260 + l.x) * 0.03); const g = lg.createRadialGradient(x, y, r * 0.1, x, y, r); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)'); lg.fillStyle = g; lg.fillRect(x - r, y - r, r * 2, r * 2); }
    const px = (this.player.x - cx) * S, py = (this.player.y - cy - 12) * S; const pg = lg.createRadialGradient(px, py, 10, px, py, 70 * S); pg.addColorStop(0, 'rgba(0,0,0,.55)'); pg.addColorStop(1, 'rgba(0,0,0,0)'); lg.fillStyle = pg; lg.fillRect(px - 70 * S, py - 70 * S, 140 * S, 140 * S);
    ctx.drawImage(this.light, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    for (const l of w.lights) { if (l.flag && !this.flags[l.flag]) continue; const x = (l.x - cx) * S, y = (l.y - cy) * S, r = l.r * S * 0.7; const col = l.color || [255, 150, 60]; const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${col},.22)`); g.addColorStop(1, `rgba(${col},0)`); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); }
    ctx.globalCompositeOperation = 'source-over';
    if (this.fade) { const f = this.fade, a = Math.min(1, (this.t - f.t0) / f.dur); ctx.fillStyle = `rgba(0,0,0,${f.phase === 'out' ? a : 1 - a})`; ctx.fillRect(0, 0, c.width, c.height); }
    const vg = ctx.createRadialGradient(c.width / 2, c.height / 2, Math.min(c.width, c.height) * 0.45, c.width / 2, c.height / 2, Math.max(c.width, c.height) * 0.75); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.45)'); ctx.fillStyle = vg; ctx.fillRect(0, 0, c.width, c.height);
  }
}
