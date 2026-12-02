// Ambient living-world NPCs. Pure game-world logic (no React, no canvas): the Engine owns one Ambient
// instance, calls update(dt, player) every frame and renders agents from their plain state objects.
// Deterministic (seeded RNG), never persisted, collision identical to the player's `hits`.
export const AS = { IDLE: 'idle', WALK: 'walking', PAUSE: 'pausing', TURN: 'turning', ACT: 'interacting' };
export const AGENT_HW = 5, AGENT_HH = 3;

export function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hashId = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const inRect = (r, x, y, m = 0) => x >= r.x - m && x <= r.x + r.w + m && y >= r.y - m && y <= r.y + r.h + m;

// ---------------------------------------------------------------------------------------------
// Definitions. `look` selects sprite family: Body_A tinted outfit ('body') or a Pixel Crawler NPC sheet.
// Lines may be strings or (ctx) => string so dialogue reflects restoration progress.
const V = (id, region, zone, look, speed, extra = {}) => ({ id, region, zone, look, speed, ...extra });
export const AMBIENT_DEFS = [
  // ---- Firstlight Village ----
  V('fl_villager_1', 'firstlight', { x: 900, y: 730, w: 250, h: 110 }, { kind: 'body', shirt: [176, 84, 60], pants: [70, 60, 48] }, 26, { name: 'Villager', talks: true, lines: (c) => [c.flags.bonfire ? 'The bonfire is back! The plaza feels alive again.' : 'It has been so quiet since the Loom broke.', c.flags.loom_fragment ? 'They say the road east is open now.' : 'Mira says a stranger might fix it all.'] }),
  V('fl_villager_2', 'firstlight', { x: 760, y: 740, w: 170, h: 90 }, { kind: 'body', shirt: [96, 140, 96], pants: [60, 58, 78] }, 22, { name: 'Villager', talks: true, lines: (c) => [c.flags.lanterns ? 'The lanterns make the evenings bearable.' : 'Nobody lights the lanterns anymore.'] }),
  V('fl_villager_3', 'firstlight', { x: 1060, y: 700, w: 160, h: 130 }, { kind: 'body', shirt: [200, 170, 90], pants: [90, 70, 52] }, 24, { name: 'Villager' }),
  V('fl_farmer_1', 'firstlight', { x: 700, y: 650, w: 125, h: 50 }, { kind: 'body', shirt: [120, 150, 70], pants: [100, 80, 50] }, 18, { name: 'Farmer', talks: true, activity: { type: 'watering', at: { x: 745, y: 728 }, dir: 'up' }, lines: (c) => [c.flags.garden ? 'Look at those blooms! The soil remembers.' : 'Nothing grows while the Loom is broken. Still, I water.'] }),
  V('fl_farmer_2', 'firstlight', { x: 700, y: 650, w: 125, h: 50 }, { kind: 'body', shirt: [150, 120, 60], pants: [80, 70, 90] }, 18, { name: 'Farmer', activity: { type: 'watering', at: { x: 805, y: 728 }, dir: 'up' } }),
  V('fl_worker_1', 'firstlight', { x: 880, y: 805, w: 70, h: 40 }, { kind: 'body', shirt: [150, 70, 60], pants: [60, 50, 50] }, 16, { name: 'Carpenter', talks: true, activity: { type: 'hammer', at: { x: 912, y: 824 }, dir: 'up' }, lines: (c) => [c.flags.workbench ? 'A proper bench again — I can finally work.' : 'Give me a bench and I will give you a village.'] }),
  V('fl_guard_1', 'firstlight', { x: 1000, y: 640, w: 50, h: 24 }, { kind: 'npc', npc: 'knight' }, 16, { name: 'Gate Guard', talks: true, lines: (c) => [c.flags.loom_fragment ? 'The eastern seal has dissolved. Stay on the road.' : 'The eastern gate stays sealed until the Loom is mended.', 'Beasts roam the wilds. Keep your blade ready.'] }),
  V('fl_traveller_1', 'firstlight', { x: 960, y: 820, w: 130, h: 60 }, { kind: 'npc', npc: 'rogue' }, 20, { name: 'Traveller', talks: true, rest: { x: 1060, y: 846 }, lines: () => ['Long road from the Crossroads. I am resting my feet.'] }),
  V('fl_group_a', 'firstlight', { x: 1000, y: 790, w: 60, h: 40 }, { kind: 'body', shirt: [90, 110, 170], pants: [60, 60, 60] }, 20, { name: 'Villager' }),
  V('fl_group_b', 'firstlight', { x: 1000, y: 790, w: 60, h: 40 }, { kind: 'body', shirt: [170, 110, 150], pants: [70, 55, 55] }, 20, { name: 'Villager' }),
  // ---- Emberforge ----
  V('ef_worker_1', 'emberforge', { x: 1850, y: 790, w: 60, h: 36 }, { kind: 'body', shirt: [120, 60, 50], pants: [50, 45, 45] }, 18, { name: 'Smith’s Assistant', talks: true, activity: { type: 'hammer', at: { x: 1872, y: 812 }, dir: 'up', needs: 'main_furnace' }, lines: (c) => [c.flags.main_furnace ? 'The anvil is hot again — hear that ring?' : 'No heat, no hammering. We wait for Bram’s apprentice.'] }),
  V('ef_worker_2', 'emberforge', { x: 1620, y: 860, w: 70, h: 40 }, { kind: 'body', shirt: [150, 100, 50], pants: [60, 50, 40] }, 18, { name: 'Toolwright', talks: true, activity: { type: 'hammer', at: { x: 1652, y: 884 }, dir: 'up', needs: 'forge_workbench' }, lines: (c) => [c.flags.forge_workbench ? 'Every tool back on its hook. Beautiful.' : 'The bench is broken. I cannot fix a thing.'] }),
  V('ef_worker_3', 'emberforge', { x: 1640, y: 700, w: 160, h: 70 }, { kind: 'body', shirt: [100, 120, 130], pants: [60, 60, 70] }, 22, { name: 'Clerk', talks: true, lines: (c) => [c.flags.workorders ? 'Work orders are flowing in order. A clerk’s dream.' : 'Work orders everywhere — priority means nothing now.', 'A queue only works if the front is served first.'] }),
  V('ef_worker_4', 'emberforge', { x: 1700, y: 940, w: 170, h: 40 }, { kind: 'body', shirt: [140, 90, 40], pants: [70, 60, 50] }, 22, { name: 'Hauler', talks: true, carry: true, lines: (c) => [c.flags.conveyor ? 'The conveyor does the hauling now. My back thanks you.' : 'I carry everything by hand since the belt jammed.'] }),
  V('ef_guard_1', 'emberforge', { x: 1590, y: 750, w: 50, h: 36 }, { kind: 'npc', npc: 'knight' }, 16, { name: 'Gate Guard', talks: true, lines: (c) => [c.flags.forge_restored ? 'Forge restored! The machinery gate is open.' : 'Stay clear of the machinery gate until the forge runs again.'] }),
  V('ef_guard_2', 'emberforge', { x: 1700, y: 700, w: 230, h: 100 }, { kind: 'npc', npc: 'knight' }, 18, { name: 'Forge Guard', patrol: [{ x: 1700, y: 770 }, { x: 1800, y: 780 }, { x: 1900, y: 770 }, { x: 1800, y: 756 }] }),
  V('ef_traveller_1', 'emberforge', { x: 1760, y: 780, w: 120, h: 60 }, { kind: 'npc', npc: 'wizard' }, 20, { name: 'Wandering Mage', talks: true, rest: { x: 1740, y: 800 }, lines: (c) => [c.flags.forge_restored ? 'A forge rebuilt on logic. The Loom approves.' : 'Silent forges mean broken data structures. I have seen it before.'] }),
  V('ef_group_a', 'emberforge', { x: 1760, y: 736, w: 40, h: 30 }, { kind: 'body', shirt: [80, 100, 150], pants: [60, 55, 55] }, 18, { name: 'Apprentice', talks: true, lines: () => ['Bram says a stack is last-in, first-out. Like plates by the furnace.'] }),
  V('ef_group_b', 'emberforge', { x: 1760, y: 736, w: 40, h: 30 }, { kind: 'body', shirt: [150, 80, 100], pants: [60, 60, 70] }, 18, { name: 'Apprentice' }),
];

export class Ambient {
  /** @param {{hits:(x:number,y:number,hw:number,hh:number)=>boolean, defs?:object[], seed?:number}} o */
  constructor({ hits, defs = AMBIENT_DEFS, seed = 1237 }) {
    this.hits = hits; this.t = 0;
    this.agents = defs.map((d) => this.spawn({ ...d, zone: this.coverZone(d) }, seed));
  }
  // zones always contain the agent's own destinations (station, rest spot, patrol points) so it can reach them
  coverZone(d) {
    const pts = [d.activity?.at, d.rest, ...(d.patrol || [])].filter(Boolean); let { x, y, w, h } = d.zone, x2 = x + w, y2 = y + h;
    for (const p of pts) { x = Math.min(x, p.x - 4); y = Math.min(y, p.y - 4); x2 = Math.max(x2, p.x + 4); y2 = Math.max(y2, p.y + 4); }
    return { x, y, w: x2 - x, h: y2 - y };
  }
  spawn(d, seed) {
    const r = rng(hashId(d.id) ^ seed); const a = { ...d, rnd: r, state: AS.IDLE, timer: 0.3 + r() * 2.5, dir: ['down', 'up', 'left', 'right'][Math.floor(r() * 4)], target: null, stuck: 0, acc: 0, patrolI: 0, moving: false, actT: 0, yieldT: 0, x: 0, y: 0, steps: 0 };
    // deterministic free spawn point inside the zone
    for (let i = 0; i < 80; i++) { const x = d.zone.x + r() * d.zone.w, y = d.zone.y + r() * d.zone.h; if (!this.hits(x, y, AGENT_HW + 2, AGENT_HH + 2) && !this.agentsNear?.(x, y)) { a.x = x; a.y = y; break; } }
    if (!a.x) { a.x = d.zone.x + d.zone.w / 2; a.y = d.zone.y + d.zone.h / 2; }
    return a;
  }
  /** Pick the next destination: patrol waypoint, activity station, rest spot or random free point in the zone. */
  pickTarget(a, flags = {}) {
    const r = a.rnd;
    if (a.patrol) { const p = a.patrol[a.patrolI++ % a.patrol.length]; return { x: p.x, y: p.y, kind: 'patrol' }; }
    if (a.activity && (!a.activity.needs || flags[a.activity.needs]) && r() < 0.7) return { ...a.activity.at, kind: 'activity' };
    if (a.rest && !a.avoid && r() < 0.4) return { ...a.rest, kind: 'rest' };
    for (let i = 0; i < 20; i++) { const x = a.zone.x + r() * a.zone.w, y = a.zone.y + r() * a.zone.h; if (!this.hits(x, y, AGENT_HW, AGENT_HH) && !(a.avoid && Math.hypot(x - a.avoid.x, y - a.avoid.y) < 40)) return { x, y, kind: 'wander' }; }
    return null;
  }
  setState(a, s, timer) { a.state = s; a.timer = timer; a.moving = s === AS.WALK; }
  blockedByAgent(a, nx, ny) { for (const o of this.agents) if (o !== a && Math.abs(o.x - nx) < 9 && Math.abs(o.y - ny) < 6 && Math.hypot(o.x - nx, o.y - ny) < Math.hypot(o.x - a.x, o.y - a.y)) return true; return false; }
  step(a, dt, player, flags) {
    const r = a.rnd;
    const dp = player ? Math.hypot(player.x - a.x, player.y - a.y) : 1e9;
    switch (a.state) {
      case AS.IDLE:
        a.timer -= dt; if (a.timer <= 0) { const t = this.pickTarget(a, flags); a.avoid = null; if (t) { a.target = t; a.stuck = 0; this.setState(a, AS.TURN, 0.15 + r() * 0.2); } else a.timer = 1; }
        break;
      case AS.TURN: { // face the heading before walking
        if (a.target) a.dir = Math.abs(a.target.x - a.x) > Math.abs(a.target.y - a.y) ? (a.target.x > a.x ? 'right' : 'left') : a.target.y > a.y ? 'down' : 'up';
        a.timer -= dt; if (a.timer <= 0) this.setState(a, a.target ? AS.WALK : AS.IDLE, 0); break;
      }
      case AS.WALK: {
        const tg = a.target; if (!tg) { this.setState(a, AS.IDLE, 1); break; }
        const dx = tg.x - a.x, dy = tg.y - a.y, d = Math.hypot(dx, dy);
        if (d < 2.5) { a.target = null; this.arrive(a, tg, flags); break; }
        if (dp < 20 && dp > 0 && ((player.x - a.x) * dx + (player.y - a.y) * dy) > 0) { a.yieldT = 0.8; this.setState(a, AS.PAUSE, 0.8); break; } // give way to the player
        const sp = a.speed * (a.carry ? 0.85 : 1) * dt, vx = (dx / d) * sp, vy = (dy / d) * sp;
        let nx = a.x + vx, ny = a.y + vy, moved = false; const ox = a.x, oy = a.y;
        const zr = { x: a.zone.x, y: a.zone.y, w: a.zone.w, h: a.zone.h };
        if (!this.blockedByAgent(a, nx, ny)) {
          if (inRect(zr, nx, a.y, 12) && !this.hits(nx, a.y, AGENT_HW, AGENT_HH)) { a.x = nx; moved = true; }
          if (inRect(zr, a.x, ny, 12) && !this.hits(a.x, ny, AGENT_HW, AGENT_HH)) { a.y = ny; moved = true; }
        }
        moved = Math.hypot(a.x - ox, a.y - oy) > sp * 0.25;
        if (moved) { a.stuck = 0; a.dir = Math.abs(vx) > Math.abs(vy) ? (vx > 0 ? 'right' : 'left') : vy > 0 ? 'down' : 'up'; a.steps++; }
        else { a.stuck += dt; if (a.stuck > 0.7) { a.target = null; a.stuck = 0; this.setState(a, AS.PAUSE, 0.4 + r() * 0.6); } } // never stay stuck: re-plan
        break;
      }
      case AS.PAUSE:
        a.timer -= dt; if (a.yieldT > 0 && dp < 20) a.yieldWait = (a.yieldWait || 0) + dt;
        if (a.yieldWait > 1.6) { a.yieldWait = 0; a.yieldT = 0; a.avoid = player ? { x: player.x, y: player.y } : null; a.target = null; this.setState(a, AS.IDLE, 0.2); break; } // player blocks the way: re-plan elsewhere
        if (a.timer <= 0) { if (a.yieldT > 0 && a.target && dp < 20) a.timer = 0.3; else { a.yieldWait = 0; a.yieldT = 0; this.setState(a, a.target ? AS.WALK : AS.IDLE, 1 + r() * 3); } } break;
      case AS.ACT:
        a.actT += dt; a.timer -= dt; if (a.timer <= 0 || (a.activity?.needs && !flags[a.activity.needs])) { a.actT = 0; this.setState(a, AS.IDLE, 1 + r() * 3); } break;
      default: this.setState(a, AS.IDLE, 1);
    }
  }
  arrive(a, tg, flags) {
    const r = a.rnd;
    if (tg.kind === 'activity') { a.dir = a.activity.dir; a.x = tg.x; a.y = tg.y; if (this.hits(a.x, a.y, AGENT_HW, AGENT_HH)) { a.x -= 0; } this.setState(a, AS.ACT, 6 + r() * 8); a.actT = 0; }
    else if (tg.kind === 'rest') this.setState(a, AS.PAUSE, 6 + r() * 10);
    else this.setState(a, AS.PAUSE, 1 + r() * 3.5);
    if (a.state === AS.PAUSE) a.yieldT = 0;
  }
  /** Advance the ambient world. Agents outside `range` px from the player (cheap, offscreen) update at 2 Hz. */
  update(dt, player, flags = {}, range = 460) {
    this.t += dt;
    for (const a of this.agents) {
      const far = player && (Math.abs(player.x - a.x) > range || Math.abs(player.y - a.y) > range);
      if (far) { a.acc += dt; if (a.acc < 0.5) continue; const d = Math.min(a.acc, 0.5); a.acc = 0; this.step(a, d, null, flags); }
      else { const d = a.acc + dt; a.acc = 0; this.step(a, Math.min(d, 0.5), player, flags); }
    }
  }
  nearest(px, py, maxD = 30) { let b = null, bd = maxD; for (const a of this.agents) { if (!a.talks) continue; const d = Math.hypot(px - a.x, py - a.y); if (d < bd) { b = a; bd = d; } } return b; }
  line(a, ctx) { const ls = typeof a.lines === 'function' ? a.lines(ctx) : a.lines; if (!ls?.length) return ''; a.lineI = ((a.lineI ?? -1) + 1) % ls.length; return ls[a.lineI]; }
}

/** Which animation/frame set an agent should show — pure, shared by renderer and tests. */
export function animFor(a) {
  const side = a.dir === 'left' || a.dir === 'right', d = side ? 'side' : a.dir, flip = a.dir === 'left';
  if (a.state === AS.ACT) return { name: a.activity.type === 'watering' ? 'watering' : 'crush', dir: d, flip };
  if (a.state === AS.WALK) return { name: a.carry ? 'carry_walk' : 'walk', dir: d, flip };
  return { name: a.carry && a.state !== AS.ACT ? 'carry_idle' : 'idle', dir: d, flip };
}
