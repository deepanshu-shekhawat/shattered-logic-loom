import { Router } from 'express';
import { z } from 'zod';
import { PlayerProgress, WorldState, InventoryItem, User, Attempt, Quest, DungeonProgress, DungeonRewardClaim, levelFor } from '../models.js';
import { auth, requireRole, validate, wrap, httpError } from '../middleware.js';
import { sensitiveLimiter, rateEvents } from '../rateLimit.js';
import { cached, cacheStatus, invalidate } from '../cache.js';
import { dbHealth } from '../db.js';
const prog = (p) => ({ xp: p.xp, level: p.level, completed: p.completed, questStates: Object.fromEntries(p.questStates || []), fragments: p.fragments, achievements: p.achievements, region: p.region, position: p.position, deaths: p.deaths });

export const getProgress = wrap(async (req, res) => res.json({ progress: prog(await PlayerProgress.findOne({ userId: req.user._id })) }));

export const putProgressPosition = wrap(async (req, res) => {
  await PlayerProgress.updateOne({ userId: req.user._id }, { $set: { position: req.body } }); res.json({ ok: true });
});

export const postProgressDeath = wrap(async (req, res) => { await PlayerProgress.updateOne({ userId: req.user._id }, { $inc: { deaths: 1 } }); res.json({ ok: true }); });

export const getWorld = wrap(async (req, res) => { const w = await WorldState.findOne({ userId: req.user._id }); res.json({ flags: Object.fromEntries(w.flags), regions: Object.fromEntries(w.regions) }); });

export const getInventory = wrap(async (req, res) => res.json({ items: await InventoryItem.find({ userId: req.user._id }).sort('createdAt').lean() }));

export const getLeaderboard = wrap(async (_req, res) => {
  const { value, hit } = await cached('leaderboard:top20', 30, async () => {
    const rows = await PlayerProgress.find().sort({ xp: -1 }).limit(20).lean();
    const users = await User.find({ _id: { $in: rows.map((r) => r.userId) } }).select('username').lean();
    const m = new Map(users.map((u) => [String(u._id), u.username]));
    return rows.map((r, i) => ({ rank: i + 1, username: m.get(String(r.userId)) || '?', xp: r.xp, level: r.level, quests: r.completed.length, fragments: r.fragments }));
  });
  res.set('X-Cache', hit ? 'HIT' : 'MISS').json({ items: value, cache: hit ? 'HIT' : 'MISS' });
});

export const getOverview = wrap(async (_req, res) => {
  const day = new Date(Date.now() - 24 * 3600 * 1000);
  const [users, active, submits, passed, byStatus, prog] = await Promise.all([User.countDocuments(), User.countDocuments({ lastSeenAt: { $gte: day } }), Attempt.countDocuments({ kind: 'submit' }), Attempt.countDocuments({ kind: 'submit', status: 'passed' }), Attempt.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]), PlayerProgress.find().select('completed').lean()]);
  const quests = await Quest.find().select('qid region').lean(); const rg = new Map(quests.map((q) => [q.qid, q.region]));
  const regionProgress = {}; for (const p of prog) for (const q of p.completed) regionProgress[rg.get(q)] = (regionProgress[rg.get(q)] || 0) + 1;
  res.json({ users, activePlayers24h: active, questCompletions: prog.reduce((a, p) => a + p.completed.length, 0), submissions: { total: submits, passed }, attemptsByStatus: Object.fromEntries(byStatus.map((b) => [b._id, b.n])), regionProgress, questCount: quests.length });
});

export const getUsers = wrap(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page) || 1), limit = 20; const q = req.query.q ? { username: new RegExp(String(req.query.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') } : {};
  const [items, total] = await Promise.all([User.find(q).select('-passwordHash').sort('-createdAt').skip((page - 1) * limit).limit(limit).lean(), User.countDocuments(q)]);
  res.json({ items, total, page, pages: Math.ceil(total / limit) });
});

export const getSystem = wrap(async (_req, res) => {
  res.json({ api: { status: 'ok', uptimeSec: Math.round(process.uptime()), node: process.version }, database: dbHealth(), cache: await cacheStatus(), rateLimitEvents: rateEvents.slice(0, 25), rateLimitTotal: rateEvents.length });
});

// Presentation helper: show live cache HIT/MISS behaviour on demand.
export const getCacheDemo = wrap(async (_req, res) => {
  const a = await cached('demo:time', 10, async () => ({ generatedAt: new Date().toISOString() })); const b = await cached('demo:time', 10, async () => ({ generatedAt: new Date().toISOString() }));
  res.json({ first: { hit: a.hit, ...a.value }, second: { hit: b.hit, ...b.value }, note: 'TTL 10s — call again within 10s to see two hits.' });
});

const DUNGEON_IDS = new Set(['abandoned_house']);
const DUNGEON_REWARD = {
  skeleton_drop: { xp: 8, itemId: 'bone_fragment', itemName: 'Bone Fragment' },
  zombie_drop: { xp: 12, itemId: 'rotted_fang', itemName: 'Rotted Fang' },
  guardian_sigils: { xp: 100, itemId: 'guardian_sigils', itemName: 'Guardian Sigils' },
  storage_chest: { xp: 20, itemId: 'guardian_blade', itemName: 'Guardian Blade' },
};

export const getDungeonProgress = wrap(async (req, res) => {
  if (!DUNGEON_IDS.has(req.params.id)) throw httpError(404, 'Dungeon not found');
  const dp = await DungeonProgress.findOne({ userId: req.user._id });
  res.json({ dungeon: Object.fromEntries(dp?.dungeons?.entries?.() || []) });
});

export const putDungeonState = wrap(async (req, res) => {
  const dungeonId = req.params.id;
  if (!DUNGEON_IDS.has(dungeonId)) throw httpError(404, 'Dungeon not found');
  const { action, id } = req.body;
  if (!['open_chest', 'collect_key', 'collect_collectible', 'defeat_boss', 'complete'].includes(action)) throw httpError(400, 'Unknown dungeon action');
  const validIds = {
    open_chest: ['abandoned_storage_chest'],
    collect_key: ['abandoned_house_key'],
    collect_collectible: ['abandoned_hidden_coin'],
  };
  if (action !== 'complete' && action !== 'defeat_boss' && (!id || !validIds[action]?.includes(id))) throw httpError(400, 'Invalid dungeon object');

  let dp = await DungeonProgress.findOne({ userId: req.user._id });
  if (!dp) dp = await DungeonProgress.create({ userId: req.user._id });
  const state = dp.dungeons.get(dungeonId) || { completed: false, bossDefeated: false, chests: [], keys: [], collectibles: [] };
  if (action === 'open_chest' && !state.chests.includes(id)) state.chests.push(id);
  if (action === 'collect_key' && !state.keys.includes(id)) state.keys.push(id);
  if (action === 'collect_collectible' && !state.collectibles.includes(id)) state.collectibles.push(id);
  if (action === 'defeat_boss') state.bossDefeated = true;
  if (action === 'complete') state.completed = !!state.bossDefeated;
  dp.dungeons.set(dungeonId, state);
  await dp.save();
  res.json({ state: Object.fromEntries([[dungeonId, state]]) });
});

export const postDungeonReward = wrap(async (req, res) => {
  const dungeonId = req.params.id;
  if (!DUNGEON_IDS.has(dungeonId)) throw httpError(404, 'Dungeon not found');
  const { rewardId, encounterId } = req.body;
  const reward = DUNGEON_REWARD[rewardId];
  if (!reward || !encounterId) throw httpError(400, 'Invalid dungeon reward');
  try {
    await DungeonRewardClaim.create({ userId: req.user._id, dungeonId, rewardKey: rewardId, encounterId, xp: reward.xp });
  } catch (e) {
    if (e.code === 11000) return res.json({ awarded: false, alreadyClaimed: true });
    throw e;
  }
  const prog = await PlayerProgress.findOneAndUpdate({ userId: req.user._id }, { $inc: { xp: reward.xp } }, { new: true });
  prog.level = levelFor(prog.xp); await prog.save();
  await InventoryItem.updateOne(
    { userId: req.user._id, itemId: reward.itemId },
    { $setOnInsert: { name: reward.itemName, sourceQuest: `dungeon:${dungeonId}`, qty: 1 } },
    { upsert: true },
  );
  await invalidate('leaderboard');
  res.json({ awarded: true, xp: reward.xp, totalXp: prog.xp, level: prog.level, rewardName: reward.itemName });
});
