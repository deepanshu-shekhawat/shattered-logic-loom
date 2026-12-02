import { DungeonProgress as LegacyDungeonProgress, DungeonRewardClaim, DungeonRunProgress, DungeonClaim, PlayerProgress, InventoryItem, levelFor } from '../models.js';
import { wrap, httpError } from '../middleware.js';
import { execute } from '../executor.js';
import { DUNGEONS, getDungeon, publicDungeon } from '../data/dungeons.js';
import { invalidate } from '../cache.js';

const load = (req) => { const d = getDungeon(req.params.id); if (!d || !d.implemented) throw httpError(404, 'Unknown dungeon'); return d; };
const LEGACY_REWARD_CLAIMS = {
  skeleton_drop: { skeleton_broken_1: 'kill_sk_corridor_1', skeleton_chamber_1: 'kill_sk_chamber_1' },
  zombie_drop: { zombie_chamber_1: 'kill_zb_chamber_1' },
  guardian_sigils: { skeleton_guardian: 'boss_guardian' },
  storage_chest: { abandoned_storage_chest: 'chest_storage' },
};

async function legacyStateOf(userId, dungeonId) {
  const [progress, rewards] = await Promise.all([
    LegacyDungeonProgress.findOne({ userId }),
    DungeonRewardClaim.find({ userId, dungeonId }).select('rewardKey encounterId'),
  ]);
  const state = progress?.dungeons?.get(dungeonId) || {};
  const claims = new Set();
  for (const [action, oldId, claimId] of [
    ['chests', 'abandoned_storage_chest', 'chest_storage'],
    ['keys', 'abandoned_house_key', 'key_cellar'],
    ['collectibles', 'abandoned_hidden_coin', 'collect_locket'],
  ]) if (state[action]?.includes(oldId)) claims.add(claimId);
  if (state.bossDefeated || state.completed) claims.add('boss_guardian');
  for (const reward of rewards) {
    const claimId = LEGACY_REWARD_CLAIMS[reward.rewardKey]?.[reward.encounterId];
    if (claimId) claims.add(claimId);
  }
  return { state, claims };
}

async function stateOf(userId, d) {
  const [prog, storedClaims, legacy] = await Promise.all([
    DungeonRunProgress.findOne({ userId, dungeonId: d.id }),
    DungeonClaim.find({ userId, dungeonId: d.id }).select('claimId'),
    legacyStateOf(userId, d.id),
  ]);
  const claims = new Set([...storedClaims.map((c) => c.claimId), ...legacy.claims]);
  const claimIds = [...claims];
  const items = claimIds.map((c) => d.claims[c]?.item?.id).filter(Boolean);
  return { dungeonId: d.id, completed: !!(prog?.completed || legacy.state.completed), visits: prog?.visits || 0, claims: claimIds, bossDefeated: !!(prog?.bossDefeated || legacy.state.bossDefeated || claims.has('boss_guardian')),
    chests: claimIds.filter((c) => d.claims[c]?.kind === 'chest'), keys: claimIds.filter((c) => d.claims[c]?.kind === 'key'),
    collectibles: claimIds.filter((c) => d.claims[c]?.kind === 'collectible'), puzzles: claimIds.filter((c) => d.claims[c]?.kind === 'puzzle'), items };
}

export const getRoot = wrap(async (_req, res) => res.json({ dungeons: Object.values(DUNGEONS).map(publicDungeon) }));
export const getState = wrap(async (req, res) => res.json(await stateOf(req.user._id, load(req))));

/** Called when the player walks in: starts the visit clock used for plausibility checks. Never resets progress. */
export const postEnter = wrap(async (req, res) => {
  const d = load(req);
  await DungeonRunProgress.updateOne({ userId: req.user._id, dungeonId: d.id }, { $set: { enteredAt: new Date() }, $inc: { visits: 1 } }, { upsert: true });
  res.json(await stateOf(req.user._id, d));
});

async function award(user, d, claimId, def) {
  // The unique (user, dungeon, claim) index allows only one concurrent request to grant this claim.
  try { await DungeonClaim.create({ userId: user._id, dungeonId: d.id, claimId, kind: def.kind, xp: def.xp }); }
  catch (e) { if (e.code === 11000) return null; throw e; }
  // 2. Grant (amounts come from the registry, never from the request).
  const prog = await PlayerProgress.findOneAndUpdate({ userId: user._id }, { $inc: { xp: def.xp } }, { new: true });
  prog.level = levelFor(prog.xp);
  const ach = def.kind === 'boss' ? ['dungeon_' + d.id] : def.kind === 'chest' && claimId === 'chest_storage' ? ['first_chest'] : [];
  for (const a of ach) if (!prog.achievements.includes(a)) prog.achievements.push(a);
  await prog.save();
  if (def.item) await InventoryItem.updateOne({ userId: user._id, itemId: def.item.id }, { $setOnInsert: { name: def.item.name, sourceQuest: `dungeon:${d.id}`, qty: 1 } }, { upsert: true });
  if (def.completes) await DungeonRunProgress.updateOne({ userId: user._id, dungeonId: d.id }, { $set: { bossDefeated: true, completed: true, completedAt: new Date() } }, { upsert: true });
  await invalidate('leaderboard');
  return { xp: def.xp, totalXp: prog.xp, level: prog.level, item: def.item || null, achievements: ach };
}

export const postClaim = wrap(async (req, res) => {
  const d = load(req); const claimId = req.body.claimId; const def = d.claims[claimId];
  if (!def) throw httpError(400, 'Unknown claim');
  if (def.kind === 'puzzle') throw httpError(400, 'Puzzle rewards are granted by solving the puzzle');
  const current = await stateOf(req.user._id, d); const have = current.claims;
  if (have.includes(claimId)) return res.json({ awarded: false, alreadyClaimed: true, state: current });
  if (def.requires && !def.requires.every((r) => have.includes(r))) throw httpError(403, 'Requirements for this reward are not met');
  if (def.requiresAny && !def.requiresAny.some((r) => have.includes(r))) throw httpError(403, 'Requirements for this reward are not met');
  const prog = await DungeonRunProgress.findOne({ userId: req.user._id, dungeonId: d.id });
  if (!prog?.enteredAt) throw httpError(403, 'Enter the dungeon first');
  if ((Date.now() - prog.enteredAt.getTime()) / 1000 < (def.minSeconds || 0)) throw httpError(429, 'That was too fast to be real — keep exploring.');
  const r = await award(req.user, d, claimId, def);
  res.json({ awarded: !!r, alreadyClaimed: !r, ...(r || {}), state: await stateOf(req.user._id, d) });
});

export const getPuzzle = wrap(async (req, res) => {
  const d = load(req); const pz = d.puzzles[req.params.pid]; if (!pz) throw httpError(404, 'Unknown puzzle');
  const { hidden, tests, ...pub } = pz; res.json({ puzzle: { ...pub, qid: pz.id, xp: Object.values(d.claims).find((c) => c.puzzle === pz.id)?.xp, tests: tests.map((t) => ({ args: t.args, expected: t.expected, label: t.label })) } }); // hidden tests never leave the server
});

export const postPuzzleSubmit = wrap(async (req, res) => {
  const d = load(req); const pz = d.puzzles[req.params.pid]; if (!pz) throw httpError(404, 'Unknown puzzle');
  const run = req.params.mode === 'run'; const all = run ? pz.tests : [...pz.tests, ...pz.hidden];
  const result = await execute({ language: req.body.language, code: req.body.code, fn: pz.functionName, tests: all });
  const passedN = result.results.filter((x) => x.passed).length;
  const body = { status: result.status, message: result.message, passed: passedN, total: all.length, results: result.results.slice(0, pz.tests.length), hiddenPassed: result.results.slice(pz.tests.length).filter((x) => x.passed).length, hiddenTotal: run ? 0 : pz.hidden.length };
  if (run || result.status !== 'passed') return res.json({ ...body, awarded: false });
  const claimId = Object.keys(d.claims).find((k) => d.claims[k].puzzle === pz.id);
  if (!claimId) throw httpError(500, 'Puzzle reward is not configured');
  const def = d.claims[claimId];
  const prog = await DungeonRunProgress.findOne({ userId: req.user._id, dungeonId: d.id });
  if (!prog?.enteredAt) throw httpError(403, 'Enter the dungeon first');
  if ((Date.now() - prog.enteredAt.getTime()) / 1000 < (def.minSeconds || 0)) throw httpError(429, 'That was too fast to be real — keep exploring.');
  const current = await stateOf(req.user._id, d);
  if (current.claims.includes(claimId)) return res.json({ ...body, awarded: false, alreadySolved: true, state: current });
  const r = await award(req.user, d, claimId, d.claims[claimId]);
  res.json({ ...body, awarded: !!r, alreadySolved: !r, ...(r || {}), state: await stateOf(req.user._id, d) });
});
