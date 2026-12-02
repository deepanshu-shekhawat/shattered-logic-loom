import { Router } from 'express';
import { z } from 'zod';
import { PlayerProgress, WorldState, InventoryItem, User, Attempt, Quest } from '../models.js';
import { auth, requireRole, validate, wrap } from '../middleware.js';
import { sensitiveLimiter, rateEvents } from '../rateLimit.js';
import { cached, cacheStatus } from '../cache.js';
import { dbHealth } from '../db.js';
import * as C from '../controllers/gameController.js';


export const game = Router();

game.get('/progress', auth, C.getProgress);

game.put('/progress/position', auth, sensitiveLimiter, validate(z.object({ x: z.number().min(0).max(100000), y: z.number().min(0).max(100000) })), C.putProgressPosition);

game.post('/progress/death', auth, C.postProgressDeath);

game.get('/world', auth, C.getWorld);

game.get('/inventory', auth, C.getInventory);

game.get('/leaderboard', auth, C.getLeaderboard);

export const admin = Router();

admin.use(auth, requireRole('admin'));

admin.get('/overview', C.getOverview);

admin.get('/users', C.getUsers);

admin.get('/system', C.getSystem);
// Presentation helper: show live cache HIT/MISS behaviour on demand.
admin.get('/cache-demo', C.getCacheDemo);
