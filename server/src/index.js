import { config } from './config.js';
import { connectDb } from './db.js';
import { createApp } from './app.js';
import { initCache } from './cache.js';
import { seed } from './seed.js';
await connectDb(config.mongoUri);
initCache();
await seed();
createApp().listen(config.port, () => console.log(`Loom API on :${config.port}`));
