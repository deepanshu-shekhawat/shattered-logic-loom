import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { config } from '../config.js';
import { User, PlayerProgress, WorldState, DungeonProgress } from '../models.js';
import { auth, validate, wrap, httpError } from '../middleware.js';
import { loginLimiter, registerLimiter } from '../rateLimit.js';
const cookieOpts = { httpOnly: true, sameSite: 'lax', secure: config.isProd, maxAge: 7 * 24 * 3600 * 1000, path: '/' };
const pub = (u) => ({ id: u.id, username: u.username, email: u.email, role: u.role });
const issue = (res, u) => res.cookie('token', jwt.sign({ id: u.id }, config.jwtSecret, { expiresIn: '7d' }), cookieOpts);

export const postRegister = wrap(async (req, res) => {
  const { username, email, password } = req.body;
  if (await User.findOne({ $or: [{ email: email.toLowerCase() }, { username }] })) throw httpError(409, 'Username or email already taken');
  const u = await User.create({ username, email, passwordHash: await bcrypt.hash(password, 10) });
  await PlayerProgress.create({ userId: u._id }); await WorldState.create({ userId: u._id }); await DungeonProgress.create({ userId: u._id });
  issue(res, u); res.status(201).json({ user: pub(u) });
});

export const postLogin = wrap(async (req, res) => {
  const u = await User.findOne({ email: req.body.email.toLowerCase() });
  if (!u || !(await bcrypt.compare(req.body.password, u.passwordHash))) throw httpError(401, 'Invalid email or password');
  u.lastSeenAt = new Date(); await u.save();
  if (!(await PlayerProgress.exists({ userId: u._id }))) { await PlayerProgress.create({ userId: u._id }); await WorldState.create({ userId: u._id }); }
  if (!(await DungeonProgress.exists({ userId: u._id }))) await DungeonProgress.create({ userId: u._id });
  issue(res, u); res.json({ user: pub(u) });
});

export const postLogout = (_req, res) => { res.clearCookie('token', { ...cookieOpts, maxAge: undefined }); res.json({ ok: true }); };
export const getMe = (req, res) => res.json({ user: pub(req.user) });
