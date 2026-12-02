import request from 'supertest';
import mongoose from 'mongoose';
import { jest } from '@jest/globals';
process.env.NODE_ENV = 'test'; process.env.TEST_LIMIT = '3';
const { createApp } = await import('../src/app.js');
const { connectDb } = await import('../src/db.js');
const { rateEvents } = await import('../src/rateLimit.js');
jest.setTimeout(30000);
beforeAll(() => connectDb(process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017/loom_test_rl'));
afterAll(() => mongoose.disconnect());
test('login is rate limited with HTTP 429 and a meaningful message', async () => {
  const app = createApp(); let last;
  for (let i = 0; i < 5; i++) last = await request(app).post('/api/auth/login').send({ email: 'a@b.io', password: 'whatever1' });
  expect(last.status).toBe(429); expect(last.body.error).toMatch(/Too many login attempts/); expect(last.body.limiter).toBe('login');
  expect(rateEvents[0].limiter).toBe('login');
});
