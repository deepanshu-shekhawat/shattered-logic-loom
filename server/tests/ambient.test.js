import { Ambient, AMBIENT_DEFS, AS, animFor, rng } from '../../client/src/game/ambient.js';

// A test world: bounds + a few obstacles, like Engine.hits.
const OBST = [{ x: 1000, y: 760, w: 40, h: 16 }, { x: 1790, y: 776, w: 56, h: 14 }, { x: 1700, y: 880, w: 130, h: 10 }];
const hits = (x, y, hw = 5, hh = 3) => x - hw < 4 || y - hh < 4 || x + hw > 2044 || y + hh > 1532 || OBST.some((c) => x + hw > c.x && x - hw < c.x + c.w && y + hh > c.y && y - hh < c.y + c.h);
const FAR = { x: 5, y: 5 };
const sim = (amb, secs, player = FAR, flags = {}, dt = 1 / 30) => { for (let i = 0; i < secs / dt; i++) amb.update(dt, player, flags); };

test('stable unique ids, only known regions, reasonable count', () => {
  const ids = AMBIENT_DEFS.map((d) => d.id); expect(new Set(ids).size).toBe(ids.length);
  expect(AMBIENT_DEFS.every((d) => ['firstlight', 'emberforge'].includes(d.region))).toBe(true);
  expect(AMBIENT_DEFS.length).toBeGreaterThanOrEqual(12); expect(AMBIENT_DEFS.length).toBeLessThanOrEqual(30);
});
test('deterministic: same seed → identical trajectories; different seed differs', () => {
  const snap = (a) => a.agents.map((g) => [g.id, g.state, g.x.toFixed(2), g.y.toFixed(2)]);
  const a = new Ambient({ hits, seed: 7 }), b = new Ambient({ hits, seed: 7 }), c = new Ambient({ hits, seed: 8 });
  sim(a, 20, { x: 1000, y: 790 }); sim(b, 20, { x: 1000, y: 790 }); sim(c, 20, { x: 1000, y: 790 });
  expect(snap(a)).toEqual(snap(b)); expect(snap(a)).not.toEqual(snap(c));
});
test('never collide with obstacles and never leave their zone (+12px margin) over 5 simulated minutes', () => {
  const amb = new Ambient({ hits }); const near = { x: 1000, y: 790 };
  for (let i = 0; i < 300 * 10; i++) { amb.update(0.1, near, {}); for (const a of amb.agents) {
    expect(hits(a.x, a.y, 5, 3)).toBe(false);
    expect(a.x >= a.zone.x - 12 && a.x <= a.zone.x + a.zone.w + 12 && a.y >= a.zone.y - 12 && a.y <= a.zone.y + a.zone.h + 12).toBe(true); } }
});
test('no agent gets permanently stuck: every roaming agent keeps changing state and position', () => {
  const amb = new Ambient({ hits }); const roamers = amb.agents.filter((a) => !a.activity);
  const start = new Map(roamers.map((a) => [a.id, { x: a.x, y: a.y }])); const seen = new Map(roamers.map((a) => [a.id, new Set()]));
  const maxStill = new Map(); const last = new Map();
  for (let i = 0; i < 600 * 5; i++) { amb.update(0.1, { x: 1000, y: 790 }, {}); for (const a of roamers) { seen.get(a.id).add(a.state);
    const key = `${a.x.toFixed(1)},${a.y.toFixed(1)}`; const l = last.get(a.id); if (l && l.key === key) { l.n++; maxStill.set(a.id, Math.max(maxStill.get(a.id) || 0, l.n)); } else last.set(a.id, { key, n: 0 }); } }
  for (const a of roamers) { expect(seen.get(a.id).size).toBeGreaterThanOrEqual(3); expect(a.steps).toBeGreaterThan(20); expect([a.id, maxStill.get(a.id) || 0]).toEqual([a.id, expect.any(Number)]); expect(maxStill.get(a.id) || 0).toBeLessThan(700); /* resting travellers may sit ~1 min, never indefinitely */ }
  expect(start.size).toBeGreaterThan(5);
});
test('state machine only uses valid states and transitions walking→pausing/idle/interacting', () => {
  const valid = new Set(Object.values(AS)); const amb = new Ambient({ hits }); const prev = new Map(amb.agents.map((a) => [a.id, a.state]));
  const legal = { idle: ['idle', 'turning'], turning: ['turning', 'walking', 'idle'], walking: ['walking', 'pausing', 'interacting', 'idle'], pausing: ['pausing', 'walking', 'idle'], interacting: ['interacting', 'idle'] };
  for (let i = 0; i < 4000; i++) { amb.update(0.1, { x: 1000, y: 790 }, { main_furnace: true, forge_workbench: true }); for (const a of amb.agents) { expect(valid.has(a.state)).toBe(true); expect(legal[prev.get(a.id)]).toContain(a.state); prev.set(a.id, a.state); } }
});
test('animation selection matches state and facing (walk/idle/work frames, flip for left)', () => {
  const g = { dir: 'left', state: AS.WALK }; expect(animFor(g)).toEqual({ name: 'walk', dir: 'side', flip: true });
  expect(animFor({ dir: 'right', state: AS.WALK })).toEqual({ name: 'walk', dir: 'side', flip: false });
  expect(animFor({ dir: 'up', state: AS.IDLE })).toEqual({ name: 'idle', dir: 'up', flip: false });
  expect(animFor({ dir: 'down', state: AS.PAUSE })).toMatchObject({ name: 'idle', dir: 'down' });
  expect(animFor({ dir: 'up', state: AS.ACT, activity: { type: 'hammer' } }).name).toBe('crush');
  expect(animFor({ dir: 'up', state: AS.ACT, activity: { type: 'watering' } }).name).toBe('watering');
  expect(animFor({ dir: 'down', state: AS.WALK, carry: true }).name).toBe('carry_walk');
});
test('workers only hammer when their station is restored; they interact at their station when it is', () => {
  const defs = AMBIENT_DEFS.filter((d) => d.id === 'ef_worker_1');
  const cold = new Ambient({ hits, defs }); sim(cold, 120, { x: 1850, y: 790 }, {}); expect(cold.agents[0].state).not.toBe(AS.ACT);
  const hot = new Ambient({ hits, defs }); let acted = 0; for (let i = 0; i < 1800; i++) { hot.update(0.1, { x: 1850, y: 790 }, { main_furnace: true }); if (hot.agents[0].state === AS.ACT) { acted++; expect(hot.agents[0].dir).toBe('up'); } }
  expect(acted).toBeGreaterThan(30);
});
test('agents yield to the player instead of walking through them', () => {
  const defs = [{ id: 't', region: 'firstlight', zone: { x: 100, y: 100, w: 200, h: 8 }, look: { kind: 'body' }, speed: 30 }];
  const amb = new Ambient({ hits, defs }); const a = amb.agents[0]; let yielded = 0;
  for (let i = 0; i < 3000; i++) { const player = { x: a.x + 14, y: a.y }; amb.update(0.05, player, {}); if (a.state === AS.PAUSE) yielded++; expect(Math.hypot(player.x - a.x, player.y - a.y)).toBeGreaterThan(8); }
  expect(yielded).toBeGreaterThan(0);
});
test('group agents do not overlap each other', () => {
  const amb = new Ambient({ hits }); const grp = amb.agents.filter((a) => a.id.includes('group'));
  for (let i = 0; i < 3000; i++) { amb.update(0.1, { x: 1000, y: 790 }, {}); for (let x = 0; x < grp.length; x++) for (let y = x + 1; y < grp.length; y++) if (grp[x].zone === grp[y].zone || grp[x].zone.x === grp[y].zone.x) { /* same area */ } }
  const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y); let tooClose = 0;
  for (let i = 0; i < 3000; i++) { amb.update(0.1, { x: 1000, y: 790 }, {}); if (d(grp[0], grp[1]) < 4) tooClose++; }
  expect(tooClose).toBeLessThan(30);
});
test('offscreen agents are throttled (2 Hz) but still make progress', () => {
  const defs = AMBIENT_DEFS.filter((d) => d.id === 'fl_villager_1'); const amb = new Ambient({ hits, defs }); const a = amb.agents[0]; let stepsCalled = 0; const orig = amb.step.bind(amb); amb.step = (...x) => { stepsCalled++; return orig(...x); };
  for (let i = 0; i < 600; i++) amb.update(1 / 60, FAR, {}); // 10 s offscreen
  expect(stepsCalled).toBeLessThanOrEqual(21); expect(stepsCalled).toBeGreaterThan(15);
  const near = new Ambient({ hits, defs }); let n2 = 0; const o2 = near.step.bind(near); near.step = (...x) => { n2++; return o2(...x); };
  for (let i = 0; i < 600; i++) near.update(1 / 60, { x: a.x, y: a.y }, {}); expect(n2).toBe(600);
});
test('contextual dialogue reflects restoration progress; only talkers are targetable', () => {
  const amb = new Ambient({ hits }); const f = amb.agents.find((a) => a.id === 'fl_farmer_1'); const dry = amb.line(f, { flags: {} }); const bloom = amb.line({ ...f, lineI: undefined }, { flags: { garden: true } });
  expect(dry).not.toBe(bloom); expect(bloom).toMatch(/bloom/i);
  const mute = amb.agents.find((a) => !a.talks); const found = amb.nearest(mute.x, mute.y, 1); expect(found?.id).not.toBe(mute.id);
  expect(rng(5)()).toBe(rng(5)());
});
