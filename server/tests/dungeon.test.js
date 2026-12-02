import request from 'supertest';
import mongoose from 'mongoose';
import { jest } from '@jest/globals';

process.env.NODE_ENV = 'test';
const { createApp } = await import('../src/app.js');
const { connectDb } = await import('../src/db.js');
const { seed } = await import('../src/seed.js');
const { DUNGEONS } = await import('../src/data/dungeons.js');
const { PlayerProgress, InventoryItem, DungeonClaim, DungeonRunProgress, DungeonProgress: LegacyDungeonProgress, DungeonRewardClaim } = await import('../src/models.js');
const { ABANDONED_HOUSE, AH_REACH } = await import('../../client/src/game/dungeons/abandonedHouse.js');
const { compile, reach, rectTiles } = await import('../../client/src/game/dungeons/compile.js');

const uri = process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017/loom_test';
jest.setTimeout(120000);
let app, n = 0;

beforeAll(async () => { await connectDb(uri); await mongoose.connection.dropDatabase(); await seed(); app = createApp(); });
afterAll(async () => { await mongoose.disconnect(); });

const user = async () => {
  const a = request.agent(app); n++;
  const r = await a.post('/api/auth/register').send({ username: `dg${n}`, email: `dg${n}@t.io`, password: 'password123' });
  return { a, id: r.body.user?.id || r.body.user?._id };
};
const age = (id, seconds = 120) => DungeonRunProgress.updateOne(
  { userId: id, dungeonId: 'abandoned_house' },
  { $set: { enteredAt: new Date(Date.now() - seconds * 1000) } },
);
const STACK = 'function sealRunes(ops){const s=[];for(const o of ops){if(o==="POP")s.pop();else s.push(o)}return s}';

test('registry exposes only the implemented dungeon and keeps puzzle hidden tests private', async () => {
  const { a } = await user();
  const list = (await a.get('/api/dungeons')).body.dungeons;
  expect(list.map((d) => d.id)).toEqual(['abandoned_house']);
  expect(list[0].implemented).toBe(true);
  const puzzle = (await a.get('/api/dungeons/abandoned_house/puzzles/p_boss_gate')).body.puzzle;
  expect(puzzle.hidden).toBeUndefined();
  expect(puzzle.tests.length).toBeGreaterThan(0);
  expect((await a.get('/api/dungeons/forgotten_crypt/state')).status).toBe(404);
});

test('claims require authentication and a dungeon visit; invalid and client-defined claims are rejected', async () => {
  expect((await request(app).get('/api/dungeons/abandoned_house/state')).status).toBe(401);
  const { a, id } = await user();
  expect((await a.post('/api/dungeons/abandoned_house/claim').send({ claimId: 'kill_sk_corridor_1' })).status).toBe(403);
  await a.post('/api/dungeons/abandoned_house/enter');
  expect((await a.post('/api/dungeons/abandoned_house/claim').send({ claimId: 'not-a-claim' })).status).toBe(400);
  expect((await a.post('/api/dungeons/abandoned_house/claim').send({ claimId: 'puzzle_boss_gate' })).status).toBe(400);
  await age(id);
  const reward = await a.post('/api/dungeons/abandoned_house/claim').send({ claimId: 'kill_sk_corridor_1', xp: 99999 });
  expect(reward.body.xp).toBe(DUNGEONS.abandoned_house.claims.kill_sk_corridor_1.xp);
});

test('anti-speedrun timing is enforced server-side', async () => {
  const { a } = await user();
  await a.post('/api/dungeons/abandoned_house/enter');
  expect((await a.post('/api/dungeons/abandoned_house/claim').send({ claimId: 'kill_sk_corridor_2' })).status).toBe(429);
});

test('rewards use server values and the unique claim ledger prevents concurrent duplicates', async () => {
  const { a, id } = await user();
  await a.post('/api/dungeons/abandoned_house/enter');
  await age(id);
  const before = (await PlayerProgress.findOne({ userId: id })).xp;
  const first = await a.post('/api/dungeons/abandoned_house/claim').send({ claimId: 'kill_sk_corridor_1', xp: 99999 });
  expect(first.body.awarded).toBe(true);
  expect(first.body.xp).toBe(DUNGEONS.abandoned_house.claims.kill_sk_corridor_1.xp);
  expect((await a.post('/api/dungeons/abandoned_house/claim').send({ claimId: 'kill_sk_corridor_1' })).body.awarded).toBe(false);

  const claims = await Promise.all(Array.from({ length: 4 }, () => a.post('/api/dungeons/abandoned_house/claim').send({ claimId: 'chest_storage' })));
  expect(claims.filter((r) => r.body.awarded).length).toBe(1);
  expect(await DungeonClaim.countDocuments({ userId: id, claimId: 'chest_storage' })).toBe(1);
  expect(await InventoryItem.countDocuments({ userId: id, itemId: 'rusty_lantern' })).toBe(1);
  expect((await PlayerProgress.findOne({ userId: id })).xp - before).toBe(28);
});

test('reward prerequisites gate the cellar key, locked chest and guardian', async () => {
  const { a, id } = await user();
  await a.post('/api/dungeons/abandoned_house/enter');
  await age(id);
  const claim = (claimId) => a.post('/api/dungeons/abandoned_house/claim').send({ claimId });

  expect((await claim('key_cellar')).status).toBe(403);
  expect((await claim('chest_locked')).status).toBe(403);
  expect((await claim('boss_guardian')).status).toBe(403);
  await claim('kill_zb_chamber_2');
  expect((await claim('key_cellar')).body.awarded).toBe(true);
  expect((await claim('chest_locked')).body.awarded).toBe(true);
  const boss = await claim('boss_guardian');
  expect(boss.body.awarded).toBe(true);
  expect(boss.body.state.completed).toBe(true);
  expect(boss.body.state.bossDefeated).toBe(true);
});

test('stack puzzle only awards after visible and hidden tests pass, once', async () => {
  const { a, id } = await user();
  await a.post('/api/dungeons/abandoned_house/enter');
  await age(id);
  const path = '/api/dungeons/abandoned_house/puzzles/p_boss_gate';
  expect((await a.post(`${path}/run`).send({ language: 'javascript', code: STACK })).body.awarded).toBe(false);
  const wrong = await a.post(`${path}/submit`).send({ language: 'javascript', code: 'function sealRunes(ops){return ops.filter(x=>x!=="POP")}' });
  expect(wrong.body.awarded).toBe(false);
  expect(wrong.body.status).not.toBe('passed');
  const solved = await a.post(`${path}/submit`).send({ language: 'javascript', code: STACK });
  expect(solved.body.status).toBe('passed');
  expect(solved.body.awarded).toBe(true);
  expect((await a.post(`${path}/submit`).send({ language: 'javascript', code: STACK })).body.awarded).toBe(false);
  expect((await a.post('/api/dungeons/abandoned_house/claim').send({ claimId: 'boss_guardian' })).body.awarded).toBe(true);
});

test('visits and unique progress persist per user, including legacy dungeon records', async () => {
  const first = await user(); const second = await user();
  await first.a.post('/api/dungeons/abandoned_house/enter');
  await age(first.id);
  await first.a.post('/api/dungeons/abandoned_house/claim').send({ claimId: 'collect_locket' });
  await first.a.post('/api/dungeons/abandoned_house/enter');
  const state = (await first.a.get('/api/dungeons/abandoned_house/state')).body;
  expect(state.collectibles).toEqual(['collect_locket']);
  expect(state.visits).toBe(2);
  expect((await second.a.get('/api/dungeons/abandoned_house/state')).body.claims).toEqual([]);

  const legacy = await user();
  const old = await LegacyDungeonProgress.findOne({ userId: legacy.id });
  old.dungeons.set('abandoned_house', {
    completed: true, bossDefeated: true, chests: ['abandoned_storage_chest'],
    keys: ['abandoned_house_key'], collectibles: ['abandoned_hidden_coin'],
  });
  await old.save();
  await DungeonRewardClaim.create({ userId: legacy.id, dungeonId: 'abandoned_house', rewardKey: 'skeleton_drop', encounterId: 'skeleton_broken_1', xp: 8 });
  const migrated = (await legacy.a.get('/api/dungeons/abandoned_house/state')).body;
  expect(migrated.completed).toBe(true);
  expect(migrated.claims).toEqual(expect.arrayContaining(['chest_storage', 'key_cellar', 'collect_locket', 'boss_guardian', 'kill_sk_corridor_1']));
  await legacy.a.post('/api/dungeons/abandoned_house/enter');
  await age(legacy.id);
  const xpBefore = (await PlayerProgress.findOne({ userId: legacy.id })).xp;
  expect((await legacy.a.post('/api/dungeons/abandoned_house/claim').send({ claimId: 'chest_storage' })).body.alreadyClaimed).toBe(true);
  expect((await PlayerProgress.findOne({ userId: legacy.id })).xp).toBe(xpBefore);
});

test('room layout is connected in order and gates unlock only after their configured claims', async () => {
  const c = compile(ABANDONED_HOUSE);
  const canReach = (claims, secretOpen, point) => {
    const blocked = new Set();
    for (const door of ABANDONED_HOUSE.doors) {
      const open = door.openWhen
        ? door.openWhen.claims.every((claim) => claims.has(claim))
        : (door.openWhenAny || []).some((claim) => claims.has(claim));
      if (!open) for (const i of rectTiles(door.r, c.W)) blocked.add(i);
    }
    if (ABANDONED_HOUSE.secret && !secretOpen) for (const i of rectTiles(ABANDONED_HOUSE.secret.r, c.W)) blocked.add(i);
    const seen = reach(c, ABANDONED_HOUSE.spawn.tx, ABANDONED_HOUSE.spawn.ty, (i) => blocked.has(i));
    return !!seen[point[1] * c.W + point[0]];
  };
  const claims = new Set();
  expect(canReach(claims, false, AH_REACH.storage_chest)).toBe(true);
  expect(canReach(claims, false, AH_REACH.combat)).toBe(true);
  expect(canReach(claims, false, AH_REACH.hidden)).toBe(false);
  expect(canReach(claims, true, AH_REACH.hidden)).toBe(true);
  expect(canReach(claims, true, AH_REACH.locked)).toBe(false);
  claims.add('key_cellar');
  expect(canReach(claims, true, AH_REACH.locked)).toBe(true);
  expect(canReach(claims, true, AH_REACH.boss)).toBe(false);
  claims.add('puzzle_boss_gate');
  expect(canReach(claims, true, AH_REACH.boss)).toBe(true);
  expect(canReach(claims, true, AH_REACH.exit_room)).toBe(false);
  claims.add('boss_guardian');
  expect(canReach(claims, true, AH_REACH.exit_room)).toBe(true);
});
