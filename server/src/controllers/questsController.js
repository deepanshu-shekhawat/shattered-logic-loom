import { Router } from 'express';
import { z } from 'zod';
import { Quest, Attempt, PlayerProgress, WorldState, InventoryItem, RewardClaim, levelFor, packTest, unpackTest } from '../models.js';
import { auth, requireRole, validate, wrap, httpError } from '../middleware.js';
import { executeLimiter, sensitiveLimiter } from '../rateLimit.js';
import { cached, invalidate } from '../cache.js';
import { execute, LANGUAGES } from '../executor.js';
import { REGIONS, QUESTS } from '../data/quests.js';
const safeFields = '-hidden -__v';
          // hidden tests never leave the server
const publicQuest = (q) => { const o = q.toObject(); delete o.hidden; delete o.__v; return o; };
const prereqsMet = (quest, prog) => quest.prerequisites.every((p) => prog.completed.includes(p));
async function loadForRun(req) {
  const quest = await Quest.findOne({ qid: req.params.qid });
  if (!quest) throw httpError(404, 'Quest not found');
  const prog = await PlayerProgress.findOne({ userId: req.user._id });
  if (!prereqsMet(quest, prog)) throw httpError(403, 'Quest is locked');
  if (!prog.completed.includes(quest.qid) && !prog.questStates.get(quest.qid)) throw httpError(403, 'Accept this quest from its NPC first');
  return { quest, prog };
}


// ---- Admin CRUD ----
const packBody = (b) => ({ ...b, ...(b.tests && { tests: b.tests.map(packTest) }), ...(b.hidden && { hidden: b.hidden.map(packTest) }) });

export const getRegionsMe = wrap(async (req, res) => {
  const prog = await PlayerProgress.findOne({ userId: req.user._id });
  const done = new Set(prog?.completed || []);
  const out = REGIONS.map((g) => {
    const unlocked = g.unlockRequires.every((q) => done.has(q));
    const doneN = g.quests.filter((q) => done.has(q)).length;
    return { id: g.id, name: g.name, implemented: g.implemented, unlocked, total: g.quests.length, completed: doneN,
      percent: g.quests.length ? Math.round((doneN / g.quests.length) * 100) : 0, restored: g.quests.length > 0 && doneN === g.quests.length };
  });
  res.json({ regions: out });
});

export const getRegions = wrap(async (_req, res) => {
  const { value, hit } = await cached('regions:v1', 300, async () => REGIONS);
  res.set('X-Cache', hit ? 'HIT' : 'MISS').json({ regions: value });
});

export const get = wrap(async (req, res) => {
  const { q = '', region, difficulty, topic } = req.query;
  const page = Math.max(1, parseInt(req.query.page) || 1), limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20));
  const { value: all, hit } = await cached('quests:catalog:v1', 300, async () =>
    (await Quest.find().select('-hidden -tests -starter -__v').sort('order').lean()).map((x) => ({ ...x, _id: String(x._id) })));
  const rx = String(q).toLowerCase();
  let list = all.filter((x) => (!region || x.region === region) && (!difficulty || x.difficulty === difficulty) && (!topic || x.topic === topic) && (!rx || `${x.title} ${x.topic} ${x.qid}`.toLowerCase().includes(rx)));
  const total = list.length; list = list.slice((page - 1) * limit, page * limit);
  const prog = await PlayerProgress.findOne({ userId: req.user._id });
  const done = new Set(prog?.completed || []);
  const items = list.map((x) => {
    const stored = prog?.questStates?.get(x.qid);
    const unlocked = x.prerequisites.every((p) => done.has(p));
    return { ...x, status: done.has(x.qid) ? 'PASSED' : !unlocked ? 'LOCKED' : stored || 'AVAILABLE' };
  });
  res.set('X-Cache', hit ? 'HIT' : 'MISS').json({ items, page, limit, total, pages: Math.ceil(total / limit) });
});

export const getQid = wrap(async (req, res) => {
  const q = await Quest.findOne({ qid: req.params.qid }).select(safeFields);
  if (!q) throw httpError(404, 'Quest not found');
  const prog = await PlayerProgress.findOne({ userId: req.user._id });
  const out = publicQuest(q); out.tests = q.tests.map(unpackTest);
  out.status = prog?.completed.includes(q.qid) ? 'PASSED' : prog?.questStates?.get(q.qid) || 'AVAILABLE';
  res.json({ quest: out });
});

export const postQidAccept = wrap(async (req, res) => {
  const quest = await Quest.findOne({ qid: req.params.qid });
  if (!quest) throw httpError(404, 'Quest not found');
  const prog = await PlayerProgress.findOne({ userId: req.user._id });
  if (!prereqsMet(quest, prog)) throw httpError(403, 'Prerequisite quests are not complete yet');
  if (prog.completed.includes(quest.qid)) return res.json({ status: 'PASSED' });
  prog.questStates.set(quest.qid, 'ACCEPTED'); await prog.save();
  res.json({ status: 'ACCEPTED' });
});

export const postQidSubmit = wrap(async (req, res) => {
  const { quest } = await loadForRun(req);
  const all = [...quest.tests, ...quest.hidden].map(unpackTest);
  const result = await execute({ language: req.body.language, code: req.body.code, fn: quest.functionName, tests: all });
  const passedN = result.results.filter((x) => x.passed).length;
  await Attempt.create({ userId: req.user._id, qid: quest.qid, language: req.body.language, code: req.body.code, kind: 'submit', status: result.status, passed: passedN, total: all.length, runtimeMs: result.runtimeMs });
  const visible = quest.tests.length;
  const body = { status: result.status, message: result.message, passed: passedN, total: all.length,
    results: result.results.slice(0, visible), hiddenPassed: result.results.slice(visible).filter((x) => x.passed).length, hiddenTotal: quest.hidden.length };
  if (result.status !== 'passed') return res.json({ ...body, awarded: false });

  // Exactly-once reward: the unique (userId, qid) index makes the claim atomic even under concurrent submits.
  try { await RewardClaim.create({ userId: req.user._id, qid: quest.qid, xp: quest.xp }); }
  catch (e) { if (e.code === 11000) return res.json({ ...body, awarded: false, alreadyCompleted: true, message: 'Already completed — no extra XP.' }); throw e; }
  const claimed = await PlayerProgress.findOneAndUpdate({ userId: req.user._id },
    { $addToSet: { completed: quest.qid }, $inc: { xp: quest.xp, fragments: quest.reward?.fragment ? 1 : 0 } }, { new: true });
  claimed.level = levelFor(claimed.xp); claimed.questStates.set(quest.qid, 'PASSED');
  const next = await Quest.findOne({ prerequisites: quest.qid }).select('qid');
  const ach = [];
  if (claimed.completed.length === 1) ach.push('first_quest');
  if (quest.reward?.fragment) ach.push(`loom_fragment_${claimed.fragments}`);
  const regionQuests = QUESTS.filter((x) => x.region === quest.region).map((x) => x.qid);
  const regionDone = regionQuests.every((id) => claimed.completed.includes(id));
  if (regionDone) ach.push(`region_${quest.region}_restored`);
  if (quest.qid === 'Q09') ach.push('forge_first_link');
  for (const a of ach) if (!claimed.achievements.includes(a)) claimed.achievements.push(a);
  await claimed.save();
  if (quest.restoration?.flag) {
    const w = await WorldState.findOne({ userId: req.user._id });
    w.flags.set(quest.restoration.flag, true);
    if (quest.reward?.fragment) w.regions.set(quest.region, 'restored');
    else if (!w.regions.get(quest.region) || w.regions.get(quest.region) === 'damaged') w.regions.set(quest.region, 'restoring');
    await w.save();
  }
  if (quest.reward?.itemId) await InventoryItem.updateOne({ userId: req.user._id, itemId: quest.reward.itemId }, { $setOnInsert: { name: quest.reward.itemName, sourceQuest: quest.qid, qty: 1 } }, { upsert: true });
  await invalidate('leaderboard');
  res.json({ ...body, awarded: true, xp: quest.xp, totalXp: claimed.xp, level: claimed.level, restoration: quest.restoration, reward: quest.reward, achievements: ach, nextQuest: next?.qid || null });
});

export const getQidAttempts = wrap(async (req, res) => {
  res.json({ items: await Attempt.find({ userId: req.user._id, qid: req.params.qid }).sort('-createdAt').limit(20).select('-code').lean() });
});

export const post = wrap(async (req, res) => {
  if (await Quest.countDocuments() >= 50) throw httpError(409, 'The catalog is capped at exactly 50 quests (Q01–Q50)');
  const q = await Quest.create(packBody(req.body)); await invalidate('quests:', 'regions:'); res.status(201).json({ quest: q });
});

export const putQid = wrap(async (req, res) => {
  const q = await Quest.findOneAndUpdate({ qid: req.params.qid }, { $set: packBody(req.body) }, { new: true, runValidators: true });
  if (!q) throw httpError(404, 'Quest not found'); await invalidate('quests:', 'regions:'); res.json({ quest: q });
});

export const deleteQid = wrap(async (req, res) => {
  const q = await Quest.findOneAndDelete({ qid: req.params.qid });
  if (!q) throw httpError(404, 'Quest not found'); await invalidate('quests:'); res.json({ ok: true });
});

export const postQidRun = wrap(async (req, res) => {
  const { quest } = await loadForRun(req);
  const result = await execute({ language: req.body.language, code: req.body.code, fn: quest.functionName, tests: quest.tests.map(unpackTest) });
  await Attempt.create({ userId: req.user._id, qid: quest.qid, language: req.body.language, code: req.body.code, kind: 'run', status: result.status, passed: result.results.filter((x) => x.passed).length, total: quest.tests.length, runtimeMs: result.runtimeMs });
  res.json({ status: result.status, message: result.message, results: result.results, logs: result.logs, total: quest.tests.length });
});
