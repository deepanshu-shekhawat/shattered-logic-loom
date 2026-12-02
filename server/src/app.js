import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import { errorHandler, httpError } from './middleware.js';
import authRoutes from './routes/auth.js';
import questRoutes from './routes/quests.js';
import dungeonRoutes from './routes/dungeons.js';
import { game, admin } from './routes/game.js';
export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' }, contentSecurityPolicy: false }));
  app.use(cors({ origin: config.clientOrigin, credentials: true }));
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());
  app.get('/api/health', (_req, res) => res.json({ ok: true, db: mongoose.connection.readyState === 1 }));
  app.use('/api/auth', authRoutes);
  app.use('/api/quests', questRoutes);
  app.use('/api/dungeons', dungeonRoutes);
  app.use('/api', game);
  app.use('/api/admin', admin);
  app.use('/api', (_req, _res, next) => next(httpError(404, 'Not found')));
  // Single-container deployment: serve the built client when present.
  const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'client', 'dist');
  if (fs.existsSync(dist)) { app.use(express.static(dist, { maxAge: '1h' })); app.get(/^\/(?!api).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html'))); }
  app.use(errorHandler);
  return app;
}
