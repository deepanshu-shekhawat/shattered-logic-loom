import { Ambient, animFor, AS } from './ambient.js';
import { preload, sheet, bodyPath, playerSheets, tintSheet, feetOf, NPC_ANIMS, crop } from './assets.js';
import { buildWorld, WPX, HPX, T, CENTER, waterBlocked, mulberry } from './worldgen.js';
import { inEmber, EMBER_FLAGS } from './emberforge.js';
import { buildDungeon, DUNGEON_ENEMY_CONFIG } from './dungeon.js';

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
    const rnd = mulberry(77); this.enemies = [];
    while (this.enemies.length < 16) {
      const x = 80 + rnd() * (WPX - 160), y = 80 + rnd() * (HPX - 160);
      if (Math.abs(x - CENTER.x) < 26 * T && Math.abs(y - CENTER.y) < 24 * T) continue; if (waterBlocked(this.world, x, y) || this.hits(x, y, 6, 4)) continue;
      if (this.world.sites.some((s) => Math.hypot(x / T - s.tx, y / T - s.ty) < 11)) continue;
      const kind = rnd() < 0.5 ? 'orc' : 'skeleton'; const a = NPC_ANIMS[kind]; const idle = sheet(a.idle), run = sheet(a.run), death = sheet(a.death);
      this.enemies.push({ kind, x, y, hx: x, hy: y, hp: 3, idle, run, death, feetI: feetOf(idle), feetR: feetOf(run), flip: false, state: 'idle', wander: rnd() * 3, vx: 0, vy: 0, dieAt: 0, cd: 0, seed: rnd() * 1000 });
    }
    // Emberforge patrols (fixed homes so layout is deterministic)
    for (const [kind, x, y] of [['skeleton', 1712, 962], ['orc', 1818, 962], ['skeleton', 1640, 640]]) { const a = NPC_ANIMS[kind]; const idle = sheet(a.idle), run = sheet(a.run), death = sheet(a.death); this.enemies.push({ kind, x, y, hx: x, hy: y, hp: 3, idle, run, death, feetI: feetOf(idle), feetR: feetOf(run), flip: false, state: 'idle', wander: 1, vx: 0, vy: 0, dieAt: 0, cd: 0, seed: x, region: 'emberforge' }); }
    try { this.collected = JSON.parse(localStorage.getItem('loom_collected') || '{}'); } catch { this.collected = {}; }
    this.ambient = new Ambient({ hits: (x, y, hw, hh) => this.hits(x, y, hw, hh) }); this.ambSheets = new Map();
    this.gateOpen = {}; this.mgOpen = 0; this.region = null; this.fragT0 = 0;
    this.overworldWorld = this.world;
    this.overworldNpcs = this.npcs;
    this.overworldEnemies = this.enemies;
    this.indicators = [];
    this.inDungeon = false;
    try { this.dungeonProgress = JSON.parse(localStorage.getItem('loom_dungeon_progress') || '{}'); } catch { this.dungeonProgress = {}; }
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
  enterDungeon(id) {
    if (this.inDungeon) return;
    this.overworldWorld = this.world;
    this.overworldNpcs = this.npcs;
    this.overworldEnemies = this.enemies;
    this.overworldPosition = { x: this.player.x, y: this.player.y, dir: this.player.dir };
    this.world = buildDungeon(id);
    this.inDungeon = true;
    this.region = 'dungeon';
    this.npcs = [];
    this.ambientPaused = true;
    this.player.x = this.world.spawn.x;
    this.player.y = this.world.spawn.y;
    this.player.dir = 'down';
    this.keys.clear();
    this.enemies = [];
    for (const spec of this.world.enemies) {
      const kind = spec.type;
      const animKind = kind === 'zombie' ? 'zombie' : kind === 'boss' ? 'skeleton' : 'skeleton';
      const a = NPC_ANIMS[animKind];
      const idle = sheet(a.idle), run = sheet(a.run), death = sheet(a.death);
      const cfg = DUNGEON_ENEMY_CONFIG[kind];
      let idleUsed = idle, runUsed = run, deathUsed = death;
      if (kind === 'zombie') {
        for (const pair of [['idle', idle], ['run', run], ['death', death]]) {
          const c = document.createElement('canvas'); c.width = pair[1].image.width; c.height = pair[1].image.height;
          const x = c.getContext('2d'); x.drawImage(pair[1].image, 0, 0);
          const data = x.getImageData(0, 0, c.width, c.height); const p = data.data;
          for (let i = 0; i < p.length; i += 4) if (p[i + 3] > 20) { p[i] = Math.round(p[i] * 0.55); p[i + 1] = Math.min(255, Math.round(p[i + 1] * 1.12)); p[i + 2] = Math.round(p[i + 2] * 0.55); }
          x.putImageData(data, 0, 0);
          const tinted = { ...pair[1], image: c };
          if (pair[0] === 'idle') idleUsed = tinted;
          if (pair[0] === 'run') runUsed = tinted;
          if (pair[0] === 'death') deathUsed = tinted;
        }
      }
      this.enemies.push({ kind, dungeon: true, id: spec.id, x: spec.x, y: spec.y, hx: spec.x, hy: spec.y, hp: cfg.hp, maxHp: cfg.hp,
        idle: idleUsed, run: runUsed, death: deathUsed, feetI: feetOf(idleUsed), feetR: feetOf(runUsed),
        flip: false, state: 'idle', wander: 1 + Math.random() * 2, vx: 0, vy: 0, dieAt: 0, cd: this.t + ((this.enemies.length + 1) * 350),
        patrol: spec.patrol, seed: Math.random() * 1000, label: cfg.label, config: cfg });
    }
    this.keysInDungeon = new Set(this.dungeonProgress[this.world.id]?.keys || []);
    if (this.keysInDungeon.size) this.world.lockedCollider.off = true;
    this.dungeonOpenChests = new Set(this.dungeonProgress[this.world.id]?.chests || []);
    this.dungeonCollectibles = new Set(this.dungeonProgress[this.world.id]?.collectibles || []);
    this.cam.x = this.player.x; this.cam.y = this.player.y;
    this.cb.onDungeon?.(true, this.world);
  }
  exitDungeon() {
    if (!this.inDungeon) return;
    this.world = this.overworldWorld;
    this.npcs = this.overworldNpcs;
    this.enemies = this.overworldEnemies;
    this.ambientPaused = false;
    this.inDungeon = false;
    this.player.x = this.overworldPosition?.x || this.world.spawn.x;
    this.player.y = this.overworldPosition?.y || this.world.spawn.y;
    this.player.dir = this.overworldPosition?.dir || 'down';
    this.player.action = null;
    this.keys.clear();
    this.cam.x = this.player.x; this.cam.y = this.player.y;
    this.region = null;
    this.cb.onDungeonState?.('complete');
    this.cb.onDungeon?.(false);
  }
  openDungeonChest(id) {
    if (this.dungeonOpenChests.has(id)) return false;
    this.dungeonOpenChests.add(id);
    this.dungeonProgress[this.world.id] = { ...(this.dungeonProgress[this.world.id] || {}), chests: [...this.dungeonOpenChests] };
    localStorage.setItem('loom_dungeon_progress', JSON.stringify(this.dungeonProgress));
    return true;
  }
  collectDungeonKey(id) {
    if (this.keysInDungeon.has(id)) return false;
    this.keysInDungeon.add(id); this.world.lockedCollider.off = true;
    this.dungeonProgress[this.world.id] = { ...(this.dungeonProgress[this.world.id] || {}), keys: [...this.keysInDungeon] };
    localStorage.setItem('loom_dungeon_progress', JSON.stringify(this.dungeonProgress));
    return true;
  }
  collectDungeonItem(id) {
    if (this.dungeonCollectibles.has(id)) return false;
    this.dungeonCollectibles.add(id);
    this.dungeonProgress[this.world.id] = { ...(this.dungeonProgress[this.world.id] || {}), collectibles: [...this.dungeonCollectibles] };
    localStorage.setItem('loom_dungeon_progress', JSON.stringify(this.dungeonProgress));
    return true;
  }
  resize() { const c = this.canvas; const dpr = 1; c.width = c.clientWidth * dpr; c.height = c.clientHeight * dpr; this.scale = Math.max(2, Math.min(5, Math.round(Math.min(c.width / 380, c.height / 230)))); this.light = this.light || document.createElement('canvas'); this.light.width = c.width; this.light.height = c.height; }
  start() { this.running = true; let last = performance.now(), fa = 0, fc = 0; const loop = (now) => { if (!this.running) return; const dt = Math.min(0.05, (now - last) / 1000); last = now; fa += dt; fc++; if (fa >= 1) { this.stats.fps = fc; fa = 0; fc = 0; } this.t = now; if (!this.paused) this.update(dt); this.render(); this.raf = requestAnimationFrame(loop); }; this.raf = requestAnimationFrame(loop); this.saveTimer = setInterval(() => this.cb.onPosition?.(Math.round(this.player.x), Math.round(this.player.y)), 8000); }
  stop() { this.running = false; cancelAnimationFrame(this.raf); clearInterval(this.saveTimer); }
  key(code, down) { if (down) this.keys.add(code); else this.keys.delete(code); }
  // ---- collision ----
  hits(x, y, hw = 5, hh = 3) {
    const maxX = this.world?.WPX || WPX, maxY = this.world?.HPX || HPX;
    if (x - hw < 4 || y - hh < 4 || x + hw > maxX - 4 || y + hh > maxY - 4) return true;
    if (waterBlocked(this.world, x - hw, y - hh) || waterBlocked(this.world, x + hw, y - hh) || waterBlocked(this.world, x - hw, y + hh) || waterBlocked(this.world, x + hw, y + hh)) return true;
    for (const c of this.world.colliders) if (!c.off && x + hw > c.x && x - hw < c.x + c.w && y + hh > c.y && y - hh < c.y + c.h) return true;
    return false;
  }
  move(e, dx, dy, hw = 5, hh = 3) { if (!this.hits(e.x + dx, e.y, hw, hh)) e.x += dx; if (!this.hits(e.x, e.y + dy, hw, hh)) e.y += dy; }
  // ---- update ----
  update(dt) {
    const p = this.player, k = this.keys, now = this.t;
    this.indicators = (this.indicators || []).filter((i) => now - i.t0 < i.life);
    if (p.action && now - p.action.t0 > p.action.dur) { if (p.action.type === 'death') { if (!p.action.respawned) { p.action.respawned = true; if (now - p.action.t0 > p.action.dur + 900) this.respawn(); } } else p.action = null; }
    if (p.action?.type === 'death' && now - p.action.t0 > p.action.dur + 900) this.respawn();
    p.moving = false;
    if (!this.locked && !p.dead && !(p.action && p.action.type !== 'hit')) {
      let ax = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0), ay = (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0);
      if (ax || ay) { const l = Math.hypot(ax, ay); p.running = k.has('ShiftLeft') || k.has('ShiftRight'); const sp = (p.running ? 92 : 58) * dt; this.move(p, (ax / l) * sp, (ay / l) * sp); p.moving = true; p.dir = Math.abs(ax) > Math.abs(ay) ? (ax > 0 ? 'right' : 'left') : ay > 0 ? 'down' : 'up'; }
    }
    // derive door state from server flags unless a transition animation is playing (robust to load order)
    if (this.gateAnim === undefined) { const v = this.flags.loom_fragment ? 1 : 0; if (this.gateOpen.emberforge !== v) { this.gateOpen.emberforge = v; this.syncGates(); } }
    if (this.mgAnim === undefined) { const v = this.flags.forge_restored ? 1 : 0; if (this.mgOpen !== v) { this.mgOpen = v; this.syncGates(); } if (v && !this.fragT0) this.fragT0 = -1e9; }
    if (this.gateAnim !== undefined) { this.gateOpen.emberforge = Math.min(1, (now - this.gateAnim) / 1400); this.syncGates(); if (this.gateOpen.emberforge >= 1) this.gateAnim = undefined; }
    if (this.mgAnim !== undefined) { this.mgOpen = Math.min(1, (now - this.mgAnim) / 1800); this.syncGates(); if (this.mgOpen >= 1) this.mgAnim = undefined; }
    if (!this.inDungeon) {
      const r = inEmber(p.x, p.y) ? 'emberforge' : (Math.abs(p.x - CENTER.x) < 22 * T && Math.abs(p.y - CENTER.y) < 20 * T) ? 'firstlight' : 'wilds'; if (r !== this.region) { const old = this.region; this.region = r; this.cb.onRegion?.(r, old); }
      this.ambient.update(dt, p, this.flags);
    }
    // npc facing + interaction target
    for (const n of this.npcs) n.flip = this.player.x < n.x;
    let best = null, bd = 1e9;
    for (const n of this.npcs) { const d = Math.hypot(p.x - n.x, p.y - n.y); if (d < 34 && d < bd) { best = { kind: 'npc', id: n.id, name: n.name }; bd = d; } }
    if (!this.inDungeon && (!best || best.kind !== 'npc')) { const a = this.ambient.nearest(p.x, p.y, 30); if (a && Math.hypot(p.x - a.x, p.y - a.y) < bd) { best = { kind: 'amb', id: a.id, name: a.name, x: a.x, y: a.y }; bd = Math.hypot(p.x - a.x, p.y - a.y); } }
    for (const it of this.world.interactables) { const d = Math.hypot(p.x - it.x, p.y - it.y); if (d < it.r && d < bd) { best = it; bd = d; } }
    this.target = this.locked ? null : best; this.cb.onPrompt?.(this.target);
    // enemies
    for (const e of this.enemies) this.updateEnemy(e, dt);
    // camera (pixel-perfect: integer world px)
    const vw = this.canvas.width / this.scale, vh = this.canvas.height / this.scale;
    const maxX = this.world?.WPX || WPX, maxY = this.world?.HPX || HPX;
    const tx = Math.max(vw / 2, Math.min(maxX - vw / 2, p.x)), ty = Math.max(vh / 2, Math.min(maxY - vh / 2, p.y - 10));
    this.cam.x += (tx - this.cam.x) * Math.min(1, dt * 8); this.cam.y += (ty - this.cam.y) * Math.min(1, dt * 8);
  }
  respawn() { const p = this.player; p.hp = p.maxHp; p.dead = false; p.action = null; if (this.inDungeon) { p.x = this.world.spawn.x; p.y = this.world.spawn.y; this.cb.onToast?.('The dungeon returns you to the entrance.'); } else { p.x = CENTER.x; p.y = CENTER.y + 50; this.cb.onToast?.('You wake beside the village bonfire.'); } this.cb.onHp?.(p.hp, p.maxHp); }
  hurt(dmg) { const p = this.player; if (p.dead || this.t < p.hurtUntil) return; p.hp -= dmg; p.hurtUntil = this.t + 1100; this.cb.onHp?.(p.hp, p.maxHp);
    if (p.hp <= 0) { p.dead = true; p.action = { type: 'death', t0: this.t, dur: 800 }; this.cb.onDeath?.(); } else p.action = { type: 'hit', t0: this.t, dur: 300 }; }
  attack() { const p = this.player; if (p.dead || this.locked || (p.action && p.action.type !== 'hit')) return; p.action = { type: 'slice', t0: this.t, dur: 420 };
    setTimeout(() => { const f = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[p.dir];     for (const e of this.enemies) { if (e.state === 'dead') continue; const dx = e.x - p.x, dy = e.y - p.y; if (Math.hypot(dx, dy) < 30 && dx * f[0] + dy * f[1] > -4) { e.hp--; e.hit = this.t; e.vx = f[0] * 90; e.vy = f[1] * 90; this.indicators.push({ x: e.x, y: e.y - 18, text: '-1', t0: this.t, life: 700 }); if (e.hp <= 0) { e.state = 'dead'; e.dieAt = this.t; if (e.dungeon) { this.cb.onDungeonReward?.(e.config.reward, e.id); if (e.kind === 'boss') { this.dungeonProgress[this.world.id] = { ...(this.dungeonProgress[this.world.id] || {}), bossDefeated: true }; localStorage.setItem('loom_dungeon_progress', JSON.stringify(this.dungeonProgress)); this.cb.onDungeonState?.('defeat_boss'); } } } } } }, 160); }
  interact() { return this.target; }
  updateEnemy(e, dt) {
    if (e.dungeon) {
      if (e.state === 'dead') return;
      const p = this.player, d = Math.hypot(p.x - e.x, p.y - e.y);
      const cfg = e.config;
      let sx = 0, sy = 0;
      if (e.state === 'telegraph') {
        if (this.t >= e.telegraphUntil) {
          e.state = 'recover';
          e.recoverUntil = this.t + 650;
          if (Math.hypot(p.x - e.x, p.y - e.y) < cfg.attackRange + 8) this.hurt(cfg.damage);
        }
      } else if (e.state === 'recover') {
        if (this.t >= e.recoverUntil) { e.state = 'idle'; e.cd = this.t + cfg.attackCooldown; }
      } else if (d < cfg.detect && !p.dead) {
        e.state = 'detect';
        e.flip = p.x < e.x;
        if (d <= cfg.attackRange) {
          if (this.t >= e.cd) {
            if (e.kind === 'boss') { e.state = 'telegraph'; e.telegraphUntil = this.t + cfg.telegraph; e.cd = this.t + cfg.attackCooldown; }
            else { e.state = 'attack'; this.hurt(cfg.damage); e.cd = this.t + cfg.attackCooldown; setTimeout(() => { if (e.state === 'attack') e.state = 'idle'; }, 280); }
          }
        } else {
          sx = ((p.x - e.x) / d) * cfg.speed;
          sy = ((p.y - e.y) / d) * cfg.speed;
          e.state = 'run';
        }
      } else {
        e.state = 'idle';
        e.wander -= dt;
        if (e.wander < 0) {
          e.wander = 2 + Math.random() * 3;
          const a = Math.random() * Math.PI * 2;
          e.wx = Math.cos(a) * 10;
          e.wy = Math.sin(a) * 10;
        }
        if (e.wx || e.wy) {
          sx = e.wx; sy = e.wy; e.state = 'run'; e.flip = sx < 0;
          const box = e.patrol;
          if (box && (e.x < box.x || e.x > box.x + box.w || e.y < box.y || e.y > box.y + box.h)) {
            sx = (box.x + box.w / 2 - e.x) * 0.35;
            sy = (box.y + box.h / 2 - e.y) * 0.35;
          }
        }
      }
      sx += e.vx; sy += e.vy; e.vx *= 0.72; e.vy *= 0.72;
      this.move(e, sx * dt, sy * dt, 6, 4);
      return;
    }
    if (e.state === 'dead') { if (this.t - e.dieAt > 25000) { e.state = 'idle'; e.hp = 3; e.x = e.hx; e.y = e.hy; } return; }
    const p = this.player, d = Math.hypot(p.x - e.x, p.y - e.y); const inVillage = Math.abs(p.x - CENTER.x) < 22 * T && Math.abs(p.y - CENTER.y) < 20 * T;
    let sx = 0, sy = 0;
    if (d < 85 && !p.dead && !inVillage) { e.state = 'run'; sx = ((p.x - e.x) / d) * 34; sy = ((p.y - e.y) / d) * 34; e.flip = p.x < e.x; if (d < 13 && this.t > e.cd) { e.cd = this.t + 1200; this.hurt(1); } }
    else { e.state = 'idle'; e.wander -= dt; if (e.wander < 0) { e.wander = 1.5 + Math.random() * 3; const a = Math.random() * 6.28, m = Math.random() < 0.5; e.wx = m ? Math.cos(a) * 14 : 0; e.wy = m ? Math.sin(a) * 14 : 0; } if (e.wx || e.wy) { sx = e.wx; sy = e.wy; e.state = 'run'; e.flip = sx < 0; if (Math.hypot(e.x - e.hx, e.y - e.hy) > 60) { sx = (e.hx - e.x) * 0.3; sy = (e.hy - e.y) * 0.3; } } }
    sx += e.vx; sy += e.vy; e.vx *= 0.8; e.vy *= 0.8;
    if (Math.abs(e.x + sx * dt - CENTER.x) < 22 * T && Math.abs(e.y + sy * dt - CENTER.y) < 20 * T) return;
    this.move(e, sx * dt, sy * dt, 6, 4);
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
  render() {
    const c = this.canvas, ctx = this.ctx, S = this.scale, w = this.world; if (!w) return;
    if (c.width !== c.clientWidth || c.height !== c.clientHeight) this.resize();
    ctx.imageSmoothingEnabled = false; ctx.fillStyle = '#10150d'; ctx.fillRect(0, 0, c.width, c.height);
    const vw = c.width / S, vh = c.height / S; const cx = Math.round(this.cam.x - vw / 2), cy = Math.round(this.cam.y - vh / 2);
    ctx.save(); ctx.scale(S, S); ctx.translate(-cx, -cy);
    ctx.drawImage(w.ground, 0, 0);
    const st = { t: this.t, flags: this.flags, frame: (b, k) => this.frame(b, k), gateOpen: this.gateOpen, mgOpen: this.mgOpen, collected: this.collected, fragRise: Math.max(0, (this.t - this.fragT0) / 3000) };
    const vis = []; const m = 160;
    for (const o of w.objs) if (o.x === undefined || (o.x > cx - m && o.x < cx + vw + m && o.y > cy - 40 && o.y < cy + vh + m + 120)) vis.push(o);
    const draws = vis.map((o) => ({ y: o.back ? -1 : o.y, f: (g) => o.draw(g, st) }));
    for (const n of this.npcs) draws.push({ y: n.y, f: (g) => this.drawChar(g, n.sh, n.feet, n.x, n.y, n.flip) });
    for (const a of this.ambient.agents) if (Math.abs(a.x - this.cam.x) < vw / 2 + 40 && Math.abs(a.y - this.cam.y) < vh / 2 + 60) draws.push({ y: a.y, f: (g) => this.drawAgent(g, a) });
    for (const e of this.enemies) { if (e.state === 'dead' && this.t - e.dieAt > 20000) continue; draws.push({ y: e.y, f: (g) => { if (e.state === 'dead') this.drawChar(g, e.death, e.feetR, e.x, e.y, e.flip, true, this.t - e.dieAt); else { const sh = e.state === 'run' || e.state === 'detect' ? e.run : e.idle, ft = e.state === 'run' || e.state === 'detect' ? e.feetR : e.feetI; if (e.hit && this.t - e.hit < 120) g.globalAlpha = 0.55; this.drawChar(g, sh, ft, e.x, e.y, e.flip); g.globalAlpha = 1; if (e.state === 'telegraph') { g.strokeStyle = '#d95b55'; g.lineWidth = 2; g.beginPath(); g.arc(e.x, e.y, 22 + Math.sin(this.t / 60) * 3, 0, Math.PI * 2); g.stroke(); } if (e.dungeon && e.hp < e.maxHp) { g.fillStyle = '#26190f'; g.fillRect(Math.round(e.x - 12), Math.round(e.y - e.feetI.feetY - 7), 24, 4); g.fillStyle = e.kind === 'boss' ? '#b94fcb' : '#b5483a'; g.fillRect(Math.round(e.x - 11), Math.round(e.y - e.feetI.feetY - 6), 22 * Math.max(0, e.hp / e.maxHp), 2); } } } }); }
    for (const i of this.indicators || []) draws.push({ y: i.y, f: (g) => { g.globalAlpha = Math.max(0, 1 - (this.t - i.t0) / i.life); g.fillStyle = '#ffe7a5'; g.font = 'bold 8px monospace'; g.fillText(i.text, i.x - 4, i.y - (this.t - i.t0) / 35); g.globalAlpha = 1; } });
    draws.push({ y: this.player.y, f: (g) => this.playerDraw(g) });
    draws.sort((a, b) => a.y - b.y); for (const d of draws) d.f(ctx);
    // interaction marker
    if (this.target) { const tx = this.target.x ?? this.npcs.find((n) => n.id === this.target.id)?.x, ty = (this.target.y ?? 0) - (this.target.kind === 'npc' ? 40 : 28); const bob = Math.sin(this.t / 200) * 2; const nx = this.target.kind === 'npc' ? this.npcs.find((n) => n.id === this.target.id) : null; const mx = nx ? nx.x : tx, my = nx ? nx.y - 42 : ty; ctx.fillStyle = '#f4d58d'; ctx.fillRect(Math.round(mx) - 5, Math.round(my + bob) - 5, 10, 10); ctx.fillStyle = '#2b1d12'; ctx.fillRect(Math.round(mx) - 3, Math.round(my + bob) - 3, 6, 6); ctx.fillStyle = '#f4d58d'; ctx.fillRect(Math.round(mx) - 1, Math.round(my + bob) - 2, 2, 4); }
    ctx.restore();
    if (this.inDungeon) {
      const boss = this.enemies.find((e) => e.kind === 'boss');
      if (boss && boss.state !== 'dead' && Math.hypot(boss.x - this.player.x, boss.y - this.player.y) < 180) {
        const w = Math.min(280, c.width - 40);
        ctx.fillStyle = '#26190f'; ctx.fillRect((c.width - w) / 2, 58, w, 18);
        ctx.fillStyle = '#8b4c9c'; ctx.fillRect((c.width - w) / 2 + 3, 61, (w - 6) * Math.max(0, boss.hp / boss.maxHp), 12);
        ctx.fillStyle = '#f4d58d'; ctx.font = 'bold 10px Georgia'; ctx.textAlign = 'center'; ctx.fillText('SKELETON GUARDIAN', c.width / 2, 54); ctx.textAlign = 'left';
      }
    }
    // ---- lighting / restoration mood ----
    const set = this.region === 'emberforge' ? EMBER_FLAGS : ['bonfire', 'bridge', 'granary', 'garden', 'lanterns', 'workbench', 'fences', 'loom_fragment'];
    const done = set.filter((f) => this.flags[f]).length * (8 / set.length);
    const dark = 0.46 - 0.34 * (done / 8); const lg = this.light.getContext('2d'); lg.globalCompositeOperation = 'source-over'; lg.clearRect(0, 0, c.width, c.height); lg.fillStyle = `rgba(14,10,38,${dark})`; lg.fillRect(0, 0, c.width, c.height);
    lg.globalCompositeOperation = 'destination-out';
    for (const l of w.lights) { if (l.flag && !this.flags[l.flag]) continue; const x = (l.x - cx) * S, y = (l.y - cy) * S, r = l.r * S * (1 + Math.sin(this.t / 260 + l.x) * 0.03); const g = lg.createRadialGradient(x, y, r * 0.1, x, y, r); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)'); lg.fillStyle = g; lg.fillRect(x - r, y - r, r * 2, r * 2); }
    const px = (this.player.x - cx) * S, py = (this.player.y - cy - 12) * S; const pg = lg.createRadialGradient(px, py, 10, px, py, 70 * S); pg.addColorStop(0, 'rgba(0,0,0,.55)'); pg.addColorStop(1, 'rgba(0,0,0,0)'); lg.fillStyle = pg; lg.fillRect(px - 70 * S, py - 70 * S, 140 * S, 140 * S);
    ctx.drawImage(this.light, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    for (const l of w.lights) { if (l.flag && !this.flags[l.flag]) continue; const x = (l.x - cx) * S, y = (l.y - cy) * S, r = l.r * S * 0.7; const col = l.color || [255, 150, 60]; const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${col},.22)`); g.addColorStop(1, `rgba(${col},0)`); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); }
    ctx.globalCompositeOperation = 'source-over';
    const vg = ctx.createRadialGradient(c.width / 2, c.height / 2, Math.min(c.width, c.height) * 0.45, c.width / 2, c.height / 2, Math.max(c.width, c.height) * 0.75); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.45)'); ctx.fillStyle = vg; ctx.fillRect(0, 0, c.width, c.height);
  }
}
