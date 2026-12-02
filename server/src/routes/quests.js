import { Router } from 'express';
import { z } from 'zod';
import { Quest, Attempt, PlayerProgress, WorldState, InventoryItem, RewardClaim, levelFor, packTest, unpackTest } from '../models.js';
import { auth, requireRole, validate, wrap, httpError } from '../middleware.js';
import { executeLimiter, sensitiveLimiter } from '../rateLimit.js';
import { cached, invalidate } from '../cache.js';
import { execute, LANGUAGES } from '../executor.js';
import { REGIONS, QUESTS } from '../data/quests.js';
import * as C from '../controllers/questsController.js';

// request validation schemas
const codeBody = z.object({ language: z.enum(LANGUAGES), code: z.string().max(20000) });
const testSchema = z.object({ args: z.array(z.any()), expected: z.any(), label: z.string().optional() });
const questBody = z.object({
  qid: z.string().regex(/^Q(0[1-9]|[1-4]\d|50)$/), title: z.string().min(2), region: z.string(), giver: z.string(), topic: z.string(),
  difficulty: z.enum(['Easy', 'Medium', 'Hard']), statement: z.string().min(5), functionName: z.string().regex(/^[A-Za-z_]\w*$/), xp: z.number().int().min(0).max(5000),
  tests: z.array(testSchema).min(1), hidden: z.array(testSchema).default([]), prerequisites: z.array(z.string()).default([]),
  story: z.string().optional(), starter: z.object({ javascript: z.string().optional(), python: z.string().optional() }).optional(), hints: z.array(z.string()).default([]),
  constraints: z.array(z.string()).default([]), examples: z.array(z.any()).default([]), objectives: z.array(z.string()).default([]),
  complexity: z.any().optional(), restoration: z.any().optional(), reward: z.any().optional(), inputFormat: z.string().optional(), outputFormat: z.string().optional(), visualizer: z.string().optional(), order: z.number().optional(),
});

const r = Router();


r.get('/regions/me', auth, C.getRegionsMe);

r.get('/regions', C.getRegions);

r.get('/', auth, C.get);

r.get('/:qid', auth, C.getQid);

r.post('/:qid/run', auth, executeLimiter, validate(codeBody), C.postQidRun);

r.post('/:qid/accept', auth, sensitiveLimiter, C.postQidAccept);

r.post('/:qid/submit', auth, executeLimiter, validate(codeBody), C.postQidSubmit);

r.get('/:qid/attempts', auth, C.getQidAttempts);

r.post('/', auth, requireRole('admin'), validate(questBody), C.post);

r.put('/:qid', auth, requireRole('admin'), validate(questBody.partial()), C.putQid);

r.delete('/:qid', auth, requireRole('admin'), C.deleteQid);

export default r;
