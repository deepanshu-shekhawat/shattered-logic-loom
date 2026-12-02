import request from 'supertest';
import mongoose from 'mongoose';
import { jest } from '@jest/globals';
process.env.NODE_ENV = 'test';
const { createApp } = await import('../src/app.js');
const { connectDb } = await import('../src/db.js');
const { seed } = await import('../src/seed.js');
const { cacheStatus } = await import('../src/cache.js');
const { Quest } = await import('../src/models.js');
const uri = process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017/loom_test';
jest.setTimeout(60000);
let app; const agent = () => request.agent(app);
const GOOD = { javascript: { Q01: 'function totalWeight(c){return c.reduce((a,b)=>a+b,0)}' }, python: { Q01: 'def totalWeight(c):\n    return sum(c)' } };
beforeAll(async () => { await connectDb(uri); await mongoose.connection.dropDatabase(); await seed(); app = createApp(); });
afterAll(async () => { await mongoose.disconnect(); });
async function player(name) {
  const a = agent(); const r = await a.post('/api/auth/register').send({ username: name, email: `${name}@t.io`, password: 'password123' });
  expect(r.status).toBe(201); return a;
}
test('auth: validation, duplicate, cookie is httpOnly, me', async () => {
  expect((await request(app).post('/api/auth/register').send({ username: 'x', email: 'bad', password: '1' })).status).toBe(400);
  const a = agent(); const r = await a.post('/api/auth/register').send({ username: 'hero1', email: 'hero1@t.io', password: 'password123' });
  expect(r.headers['set-cookie'][0]).toMatch(/HttpOnly/);
  expect((await a.get('/api/auth/me')).body.user.username).toBe('hero1');
  expect((await request(app).post('/api/auth/register').send({ username: 'hero1', email: 'hero1@t.io', password: 'password123' })).status).toBe(409);
  expect((await request(app).post('/api/auth/login').send({ email: 'hero1@t.io', password: 'wrongwrong' })).status).toBe(401);
  expect((await request(app).get('/api/quests')).status).toBe(401);
});
test('quest catalog: pagination/filter, never exposes hidden tests, cache MISS then HIT', async () => {
  const a = await player('hero2');
  const r1 = await a.get('/api/quests?limit=3'); const r2 = await a.get('/api/quests?topic=Strings');
  expect(r1.body.items).toHaveLength(3); expect(r1.body.total).toBe(16); expect(r1.body.items[1].status).toBe('LOCKED');
  expect(r2.body.items.every((q) => q.topic === 'Strings')).toBe(true);
  expect(JSON.stringify(r1.body)).not.toMatch(/hidden|expectedJson/);
  expect(r2.headers['x-cache']).toBe('HIT'); expect((await cacheStatus()).hits).toBeGreaterThan(0);
  const one = await a.get('/api/quests/Q01'); expect(one.body.quest.hidden).toBeUndefined(); expect(one.body.quest.tests[0].args).toBeDefined();
});
test('gameplay: accept → fail → pass awards XP exactly once, restores world, grants item', async () => {
  const a = await player('hero3');
  expect((await a.post('/api/quests/Q01/run').send({ language: 'javascript', code: 'function totalWeight(){return 0}' })).status).toBe(403);
  expect((await a.post('/api/quests/Q02/accept')).status).toBe(403);
  expect((await a.post('/api/quests/Q01/accept')).body.status).toBe('ACCEPTED');
  const bad = await a.post('/api/quests/Q01/submit').send({ language: 'javascript', code: 'function totalWeight(c){return 1}' });
  expect(bad.body.status).toBe('failed'); expect(bad.body.awarded).toBe(false);
  expect((await a.get('/api/progress')).body.progress.xp).toBe(0);
  const ok = await a.post('/api/quests/Q01/submit').send({ language: 'python', code: GOOD.python.Q01 });
  expect(ok.body).toMatchObject({ status: 'passed', awarded: true, xp: 50, hiddenTotal: 3, hiddenPassed: 3 });
  const again = await a.post('/api/quests/Q01/submit').send({ language: 'javascript', code: GOOD.javascript.Q01 });
  expect(again.body.awarded).toBe(false);
  expect((await a.get('/api/progress')).body.progress.xp).toBe(50);
  expect((await a.get('/api/world')).body.flags.bonfire).toBe(true);
  expect((await a.get('/api/inventory')).body.items[0].itemId).toBe('ember_coal');
  expect((await a.get('/api/quests/Q01/attempts')).body.items.length).toBeGreaterThanOrEqual(3);
});
test('concurrent winning submits award XP only once', async () => {
  const a = await player('hero4'); await a.post('/api/quests/Q01/accept');
  const rs = await Promise.all([1, 2, 3].map(() => a.post('/api/quests/Q01/submit').send({ language: 'javascript', code: GOOD.javascript.Q01 })));
  expect(rs.filter((r) => r.body.awarded).length).toBe(1);
  expect((await a.get('/api/progress')).body.progress.xp).toBe(50);
});
test('sandbox: compile error, infinite loop timeout, forbidden import', async () => {
  const a = await player('hero5'); await a.post('/api/quests/Q01/accept');
  expect((await a.post('/api/quests/Q01/run').send({ language: 'javascript', code: 'function totalWeight( {' })).body.status).toBe('compile_error');
  expect((await a.post('/api/quests/Q01/run').send({ language: 'javascript', code: 'function totalWeight(c){while(1){}}' })).body.status).toBe('timeout');
  const imp = await a.post('/api/quests/Q01/run').send({ language: 'python', code: 'import os\ndef totalWeight(c): return 1' });
  expect(imp.body.status).toBe('compile_error');
});
test('RBAC + admin CRUD + system diagnostics', async () => {
  const a = await player('hero6');
  expect((await a.get('/api/admin/overview')).status).toBe(403);
  const adm = agent(); await adm.post('/api/auth/login').send({ email: 'admin@loom.test', password: 'ChangeMe123!' });
  expect((await adm.get('/api/admin/overview')).body.users).toBeGreaterThan(3);
  const sys = (await adm.get('/api/admin/system')).body; expect(sys.database.state).toBe('connected'); expect(sys.cache.backend).toBeDefined();
  const upd = await adm.put('/api/quests/Q01').send({ xp: 55 }); expect(upd.body.quest.xp).toBe(55);
  expect((await a.put('/api/quests/Q01').send({ xp: 9999 })).status).toBe(403);
  await adm.put('/api/quests/Q01').send({ xp: 50 });
  const lb = await a.get('/api/leaderboard'); expect(lb.body.items.length).toBeGreaterThan(0);
  expect((await Quest.countDocuments())).toBe(16);
});
