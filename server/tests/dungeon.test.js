import request from 'supertest';
import mongoose from 'mongoose';
import { jest } from '@jest/globals';
process.env.NODE_ENV = 'test';
const { createApp } = await import('../src/app.js');
const { connectDb } = await import('../src/db.js');
const { seed } = await import('../src/seed.js');
const { DungeonProgress, DungeonRewardClaim } = await import('../src/models.js');
const uri = process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017/loom_test';
jest.setTimeout(120000);

let app;
beforeAll(async () => { await connectDb(uri); await mongoose.connection.dropDatabase(); await seed(); app = createApp(); });
afterAll(async () => { await mongoose.disconnect(); });

test('dungeon state and rewards persist exactly once', async () => {
  const a = request.agent(app);
  await a.post('/api/auth/register').send({ username: 'dungeonhero', email: 'dungeonhero@test.io', password: 'password123' });

  expect((await a.get('/api/dungeons/abandoned_house')).status).toBe(200);
  expect((await a.post('/api/dungeons/abandoned_house/state').send({ action: 'collect_key', id: 'abandoned_house_key' })).status).toBe(200);
  expect((await a.post('/api/dungeons/abandoned_house/state').send({ action: 'open_chest', id: 'abandoned_storage_chest' })).status).toBe(200);
  expect((await a.post('/api/dungeons/abandoned_house/state').send({ action: 'defeat_boss' })).status).toBe(200);
  expect((await a.post('/api/dungeons/abandoned_house/state').send({ action: 'complete' })).status).toBe(200);

  const first = await a.post('/api/dungeons/abandoned_house/reward').send({ rewardId: 'guardian_sigils', encounterId: 'skeleton_guardian' });
  const duplicate = await a.post('/api/dungeons/abandoned_house/reward').send({ rewardId: 'guardian_sigils', encounterId: 'skeleton_guardian' });
  expect(first.status).toBe(200);
  expect(first.body.awarded).toBe(true);
  expect(duplicate.body.awarded).toBe(false);
  expect((await a.get('/api/progress')).body.progress.xp).toBe(100);
  expect((await a.get('/api/inventory')).body.items.map((x) => x.itemId)).toContain('guardian_sigils');
  expect(await DungeonRewardClaim.countDocuments()).toBe(1);

  const stored = await a.get('/api/dungeons/abandoned_house');
  expect(JSON.stringify(stored.body)).toContain('bossDefeated');
  expect(await DungeonProgress.countDocuments()).toBeGreaterThanOrEqual(1);
});

test('dungeon state rejects unknown dungeon objects', async () => {
  const a = request.agent(app);
  await a.post('/api/auth/register').send({ username: 'dungeonhero2', email: 'dungeonhero2@test.io', password: 'password123' });
  expect((await a.post('/api/dungeons/abandoned_house/state').send({ action: 'open_chest', id: 'not-a-real-chest' })).status).toBe(400);
  expect((await a.post('/api/dungeons/not_real/state').send({ action: 'complete' })).status).toBe(404);
});

test('abandoned house has a connected reusable dungeon registry', async () => {
  const { DUNGEONS, DUNGEON_ENEMY_CONFIG, isDungeonRoomTile } = await import('../../client/src/game/dungeon.js');
  expect(DUNGEONS.abandoned_house.name).toBe('The Abandoned House');
  expect(DUNGEON_ENEMY_CONFIG.skeleton.detect).toBeGreaterThan(DUNGEON_ENEMY_CONFIG.zombie.detect);
  expect(DUNGEON_ENEMY_CONFIG.boss.hp).toBeGreaterThan(DUNGEON_ENEMY_CONFIG.skeleton.hp);
  expect(isDungeonRoomTile(7, 24)).toBe(true);
  expect(isDungeonRoomTile(54, 31)).toBe(true);
  expect(isDungeonRoomTile(1, 1)).toBe(false);
});
