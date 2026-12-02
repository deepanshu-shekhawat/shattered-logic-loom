import bcrypt from 'bcryptjs';
import { config } from './config.js';
import { connectDb } from './db.js';
import { Quest, User, PlayerProgress, WorldState, packTest } from './models.js';
import { QUESTS } from './data/quests.js';
export async function seed() {
  for (const q of QUESTS) await Quest.updateOne({ qid: q.qid }, { $set: { ...q, tests: q.tests.map(packTest), hidden: q.hidden.map(packTest) } }, { upsert: true });
  const email = (process.env.ADMIN_EMAIL || 'admin@loom.test').toLowerCase();
  if (!(await User.findOne({ email }))) await User.create({ username: 'archmage', email, role: 'admin', passwordHash: await bcrypt.hash(process.env.ADMIN_PASSWORD || 'ChangeMe123!', 10) });
  // demo player (role: player) for the CS1237 demo — a fresh save, safe to delete
  const pe = 'player@loom.test';
  if (!(await User.findOne({ email: pe }))) { const u = await User.create({ username: 'demo_player', email: pe, role: 'player', passwordHash: await bcrypt.hash(process.env.DEMO_PLAYER_PASSWORD || 'Player123!', 10) }); await PlayerProgress.create({ userId: u._id }); await WorldState.create({ userId: u._id }); }
}
if (process.argv[1]?.endsWith('seed.js')) { await connectDb(config.mongoUri); await seed(); console.log(`Seeded ${QUESTS.length} quests + admin`); process.exit(0); }
