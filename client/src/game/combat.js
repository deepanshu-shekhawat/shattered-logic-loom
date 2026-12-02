// One configurable enemy AI for the whole game (overworld creatures AND dungeon enemies). DOM-free so it is unit-tested in Jest.
// States: IDLE · PATROL · DETECT · CHASE · ATTACK(windup→strike) · RECOVER · HURT · DEAD.
// Behaviour differences between skeletons, zombies and the guardian boss are DATA in ENEMY_TYPES, not separate code paths.
export const S = { IDLE: 'idle', PATROL: 'patrol', DETECT: 'detect', CHASE: 'chase', ATTACK: 'attack', RECOVER: 'recover', HURT: 'hurt', DEAD: 'dead' };

export const ENEMY_TYPES = {
  // wild (overworld) — mirrors the original behaviour: hp 3, chase within 85px, contact hit every 1.2s, never enters the village
  wild_skeleton: { name: 'Skeleton', sprite: 'skeleton', hp: 3, speed: 34, wanderSpeed: 14, detect: 85, lose: 120, range: 13, windup: 0, strikeMs: 0, recover: 0, cooldown: 1200, damage: 1, knock: 90, mode: 'wander', tier: 'normal', hw: 6, hh: 4 },
  wild_orc: { name: 'Orc', sprite: 'orc', hp: 3, speed: 34, wanderSpeed: 14, detect: 85, lose: 120, range: 13, windup: 0, strikeMs: 0, recover: 0, cooldown: 1200, damage: 1, knock: 90, mode: 'wander', tier: 'normal', hw: 6, hh: 4 },
  // dungeon
  skeleton: { name: 'Skeleton', sprite: 'skeleton', hp: 3, speed: 36, wanderSpeed: 16, detect: 72, lose: 150, range: 17, windup: 420, strikeMs: 140, recover: 650, cooldown: 900, damage: 1, knock: 95, lunge: 8, mode: 'patrol', tier: 'normal', hw: 6, hh: 4, xpLabel: 'Skeleton' },
  zombie: { name: 'Zombie', sprite: 'zombie', hp: 5, speed: 20, wanderSpeed: 9, detect: 64, lose: 130, range: 15, windup: 600, strikeMs: 160, recover: 900, cooldown: 1300, damage: 1, knock: 55, lunge: 6, mode: 'wander', tier: 'normal', hw: 6, hh: 4 },
  zombie_elite: { name: 'Elite Zombie', sprite: 'zombie', hp: 9, speed: 24, wanderSpeed: 9, detect: 80, lose: 150, range: 17, windup: 520, strikeMs: 160, recover: 800, cooldown: 1100, damage: 2, knock: 40, lunge: 8, mode: 'wander', tier: 'elite', scale: 1.15, tint: [140, 255, 140], hw: 7, hh: 4 },
  skeleton_guardian: { name: 'Skeleton Guardian', sprite: 'skeleton', hp: 18, speed: 30, wanderSpeed: 0, detect: 400, lose: 600, range: 22, windup: 560, strikeMs: 180, recover: 700, cooldown: 900, damage: 1, knock: 0, lunge: 12, mode: 'idle', tier: 'boss', scale: 1.5, tint: [255, 200, 150], hw: 9, hh: 5, recoverMult: 2,
    power: { every: 3, windup: 1150, recover: 1700, damage: 2, radius: 36, lunge: 0 }, // telegraphed slam; long recovery = the damage window
  },
};
export const typeOf = (k) => ENEMY_TYPES[k];

export function makeEnemy(kind, x, y, o = {}) {
  const c = ENEMY_TYPES[kind]; if (!c) throw new Error('Unknown enemy type ' + kind);
  return { id: o.id || kind + ':' + Math.round(x) + ',' + Math.round(y), kind, cfg: c, x, y, hx: x, hy: y, hp: c.hp, maxHp: c.hp, state: o.dormant ? S.IDLE : (c.mode === 'patrol' ? S.PATROL : S.IDLE), dormant: !!o.dormant, flip: false, vx: 0, vy: 0,
    patrol: o.patrol || null, pi: 0, wait: 0, wx: 0, wy: 0, wanderT: Math.random() * 2, attackN: 0, atk: null, cdUntil: 0, until: 0, hitAt: -1e9, dieAt: 0, stuck: 0, region: o.region || null, claim: o.claim || null, drops: o.drops || null, room: o.room || null, bossBar: c.tier === 'boss', respawn: o.respawn ?? true, ...o.extra };
}

// Line of sight: walls (env.hits) block detection so enemies don't aggro through rooms.
export function los(env, ax, ay, bx, by) {
  if (env.noLos) return true;
  const d = Math.hypot(bx - ax, by - ay), n = Math.ceil(d / 6); for (let i = 1; i < n; i++) { const t = i / n; if (env.hits(ax + (bx - ax) * t, ay + (by - ay) * t, 1, 1)) return false; } return true;
}

function steer(e, env, tx, ty, speed, dt) {
  const dx = tx - e.x, dy = ty - e.y, d = Math.hypot(dx, dy) || 1; let ux = dx / d, uy = dy / d;
  if (e.stuck > 0.25) { const a = (e.stuckDir || 1) * 1.1; const c = Math.cos(a), s = Math.sin(a); [ux, uy] = [ux * c - uy * s, ux * s + uy * c]; }
  const ox = e.x, oy = e.y; env.move(e, ux * speed * dt, uy * speed * dt, e.cfg.hw, e.cfg.hh);
  const moved = Math.hypot(e.x - ox, e.y - oy);
  if (moved < speed * dt * 0.3) { e.stuck += dt; if (e.stuck > 0.9) { e.stuck = 0.3; e.stuckDir = -(e.stuckDir || 1); } } else e.stuck = Math.max(0, e.stuck - dt * 2);
  if (Math.abs(dx) > 1) e.flip = dx < 0; return moved;
}
const physics = (e, env, dt) => { if (Math.abs(e.vx) > 1 || Math.abs(e.vy) > 1) { env.move(e, e.vx * dt, e.vy * dt, e.cfg.hw, e.cfg.hh); } e.vx *= Math.pow(0.0008, dt); e.vy *= Math.pow(0.0008, dt); };

/** Advance one enemy. env = { player:{x,y,dead}, now, hits(x,y,hw,hh), move(e,dx,dy,hw,hh), hurtPlayer(dmg,e,power), enemies, maxAttackers, playerAllowed(), allowed(x,y) } */
export function stepEnemy(e, dt, env) {
  const c = e.cfg, now = env.now, p = env.player;
  if (e.state === S.DEAD) return;
  physics(e, env, dt);
  const d = Math.hypot(p.x - e.x, p.y - e.y);
  const canSee = !p.dead && env.playerTargetable !== false && d < c.detect && los(env, e.x, e.y, p.x, p.y);
  const awake = !e.dormant;
  const attackers = () => env.enemies.reduce((n, o) => n + (o !== e && o.state === S.ATTACK ? 1 : 0), 0);
  switch (e.state) {
    case S.HURT: if (now >= e.until) { e.state = S.CHASE; } return;
    case S.RECOVER: e.vulnerable = true; if (now >= e.until) { e.vulnerable = false; e.state = d < c.lose && !p.dead ? S.CHASE : S.IDLE; } return;
    case S.ATTACK: {
      const a = e.atk; e.flip = p.x < e.x;
      if (a.phase === 'windup') { a.prog = Math.min(1, (now - a.t0) / a.windup); if (now - a.t0 >= a.windup) { a.phase = 'strike'; a.t1 = now; const reach = a.power ? a.radius : c.range + 4; e.vx += (p.x - e.x) / (d || 1) * (a.lunge || 0) * 9; e.vy += (p.y - e.y) / (d || 1) * (a.lunge || 0) * 9; const dd = Math.hypot(p.x - e.x, p.y - e.y); if (!p.dead && dd <= reach && (a.power || dd <= c.range + 8)) env.hurtPlayer(a.damage, e, !!a.power); } }
      else if (now - a.t1 >= (c.strikeMs || 0)) { e.state = S.RECOVER; e.until = now + a.recover; e.cdUntil = now + c.cooldown; e.atk = null; e.lastWasPower = a.power; }
      return;
    }
    default: break;
  }
  // ---- detection / aggro ----
  if (awake && canSee && e.state !== S.CHASE) { if (e.state !== S.DETECT) { e.state = S.DETECT; e.until = now + (c.tier === 'boss' ? 0 : 220); } if (now >= e.until) e.state = S.CHASE; }
  else if (e.state === S.DETECT && !canSee) e.state = c.mode === 'patrol' ? S.PATROL : S.IDLE;
  if (e.alerted && awake && !p.dead && (e.state === S.IDLE || e.state === S.PATROL || e.state === S.DETECT) && now >= e.alerted) e.state = S.CHASE; // encounter trigger
  if (e.state === S.DETECT) { e.flip = p.x < e.x; return; }
  if (e.state === S.CHASE) {
    if (p.dead || d > c.lose || env.playerTargetable === false) { e.state = c.mode === 'patrol' ? S.PATROL : S.IDLE; e.alerted = 0; return; }
    if (d <= c.range && now >= e.cdUntil && attackers() < (env.maxAttackers ?? 2) && los(env, e.x, e.y, p.x, p.y)) {
      if (c.windup === 0) { env.hurtPlayer(c.damage, e, false); e.cdUntil = now + c.cooldown; e.flip = p.x < e.x; return; } // wild creatures: instant contact hit
      e.attackN++; const pw = c.power && e.attackN % c.power.every === 0; e.state = S.ATTACK;
      e.atk = pw ? { phase: 'windup', t0: now, power: true, windup: c.power.windup, recover: c.power.recover, damage: c.power.damage, radius: c.power.radius, lunge: c.power.lunge, prog: 0 } : { phase: 'windup', t0: now, power: false, windup: c.windup, recover: c.recover, damage: c.damage, lunge: c.lunge, prog: 0 };
      return;
    }
    if (d > c.range * 0.8) steer(e, env, p.x, p.y, c.speed, dt); else e.flip = p.x < e.x;
    return;
  }
  // ---- idle / patrol / wander ----
  if (!awake) return;
  if (c.mode === 'patrol' && e.patrol?.length) {
    const w = e.patrol[e.pi]; if (e.wait > 0) { e.wait -= dt; return; }
    steer(e, env, w.x, w.y, c.wanderSpeed, dt); if (Math.hypot(w.x - e.x, w.y - e.y) < 3 || e.stuck > 0.8) { e.pi = (e.pi + 1) % e.patrol.length; e.wait = 0.7 + Math.random() * 0.8; e.stuck = 0; }
    e.state = e.wait > 0 ? S.IDLE : S.PATROL; return;
  }
  if (c.mode === 'wander' || (c.mode === 'patrol' && !e.patrol)) {
    e.wanderT -= dt; if (e.wanderT < 0) { e.wanderT = 1.5 + Math.random() * 3; const a = Math.random() * 6.283, m = Math.random() < 0.55; e.wx = m ? Math.cos(a) : 0; e.wy = m ? Math.sin(a) : 0; }
    if (e.wx || e.wy) { let tx = e.x + e.wx * 20, ty = e.y + e.wy * 20; if (Math.hypot(e.x - e.hx, e.y - e.hy) > 60) { tx = e.hx; ty = e.hy; } if (env.allowed && !env.allowed(tx, ty)) { e.wx = e.wy = 0; return; } steer(e, env, tx, ty, c.wanderSpeed, dt); e.state = S.PATROL; } else e.state = S.IDLE;
    return;
  }
  e.state = S.IDLE;
}

/** Apply damage to an enemy; returns {dealt, killed, crit} or null if ignored. Boss ignores stagger except while recovering. */
export function damageEnemy(e, amount, now, from, o = {}) {
  if (e.state === S.DEAD) return null;
  const c = e.cfg; const crit = e.state === S.RECOVER && (c.recoverMult || 1) > 1; const dealt = Math.max(1, Math.round(amount * (crit ? c.recoverMult : 1)));
  e.hp -= dealt; e.hitAt = o.now ?? now;
  const d = Math.hypot(e.x - from.x, e.y - from.y) || 1; const k = (o.knock ?? 1) * c.knock; e.vx += ((e.x - from.x) / d) * k; e.vy += ((e.y - from.y) / d) * k;
  if (e.hp <= 0) { e.hp = 0; e.state = S.DEAD; e.dieAt = now; e.atk = null; e.vulnerable = false; return { dealt, killed: true, crit }; }
  e.dormant = false; e.alerted = now; // being hit always wakes an enemy
  if (c.tier !== 'boss' && e.state !== S.RECOVER) { e.state = S.HURT; e.until = now + 260; e.atk = null; }
  else if (c.tier === 'boss' && e.state !== S.RECOVER && e.state !== S.ATTACK) e.state = S.CHASE;
  return { dealt, killed: false, crit };
}

/** Enemies inside the player's swing: within `reach` and in front (dot > -4). */
export function swingTargets(p, enemies, reach = 30) {
  const f = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[p.dir] || [0, 1];
  return enemies.filter((e) => { if (e.state === S.DEAD) return false; const dx = e.x - p.x, dy = e.y - p.y; return Math.hypot(dx, dy) < reach + (e.cfg.tier === 'boss' ? 8 : 0) && dx * f[0] + dy * f[1] > -4; });
}

/** Player invulnerability + knockback. Returns false when the hit was ignored (i-frames / dead). */
export function applyPlayerHit(p, now, dmg, from, iframes = 1100) {
  if (p.dead || now < p.hurtUntil) return false;
  p.hp = Math.max(0, p.hp - dmg); p.hurtUntil = now + iframes;
  const d = Math.hypot(p.x - from.x, p.y - from.y) || 1; p.kx = ((p.x - from.x) / d) * (dmg > 1 ? 150 : 100); p.ky = ((p.y - from.y) / d) * (dmg > 1 ? 150 : 100);
  return true;
}
