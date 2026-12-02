import { Router } from 'express';
import { z } from 'zod';
import { auth, validate } from '../middleware.js';
import { executeLimiter, sensitiveLimiter } from '../rateLimit.js';
import * as C from '../controllers/dungeonController.js';

const r = Router();
const claimBody = z.object({ claimId: z.string().min(1).max(60) });
const codeBody = z.object({ language: z.enum(['javascript', 'python']), code: z.string().min(1).max(20000) });

r.get('/', C.getRoot);
r.get('/:id/state', auth, C.getState);
r.post('/:id/enter', auth, sensitiveLimiter, C.postEnter);
r.post('/:id/claim', auth, sensitiveLimiter, validate(claimBody), C.postClaim);
r.get('/:id/puzzles/:pid', auth, C.getPuzzle);
r.post('/:id/puzzles/:pid/:mode(run|submit)', auth, executeLimiter, validate(codeBody), C.postPuzzleSubmit);
export default r;
