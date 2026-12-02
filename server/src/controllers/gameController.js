import { Router } from 'express';
import { z } from 'zod';
import { PlayerProgress, WorldState, InventoryItem, User, Attempt, Quest } from '../models.js';
import { auth, requireRole, validate, wrap } from '../middleware.js';
import { sensitiveLimiter, rateEvents } from '../rateLimit.js';
import { cached, cacheStatus } from '../cache.js';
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
