import mongoose from 'mongoose';
import { config } from '../server/src/config.js';
import { connectDb } from '../server/src/db.js';
import { createApp } from '../server/src/app.js';
import { initCache } from '../server/src/cache.js';
import { seed } from '../server/src/seed.js';

let ready;
async function prepare() {
  if (mongoose.connection.readyState === 1) return;
  await connectDb(config.mongoUri);
  initCache();
  await seed();
}

const app = createApp();

export default async function handler(req, res) {
  ready ||= prepare();
  await ready;
  return app(req, res);
}
