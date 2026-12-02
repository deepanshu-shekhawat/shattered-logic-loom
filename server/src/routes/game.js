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

game.get('/dungeons/:id', auth, C.getDungeonProgress);

game.post('/dungeons/:id/state', auth, sensitiveLimiter, validate(z.object({
  action: z.enum(['open_chest', 'collect_key', 'collect_collectible', 'defeat_boss', 'complete']),
  id: z.string().max(64).optional(),
})), C.putDungeonState);

game.post('/dungeons/:id/reward', auth, sensitiveLimiter, validate(z.object({
  rewardId: z.enum(['skeleton_drop', 'zombie_drop', 'guardian_sigils', 'storage_chest']),
  encounterId: z.string().min(1).max(128),
})), C.postDungeonReward);

export const admin = Router();

admin.use(auth, requireRole('admin'));

admin.get('/overview', C.getOverview);

admin.get('/users', C.getUsers);

admin.get('/system', C.getSystem);
// Presentation helper: show live cache HIT/MISS behaviour on demand.
admin.get('/cache-demo', C.getCacheDemo);
