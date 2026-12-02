import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { config } from '../config.js';
import { User, PlayerProgress, WorldState } from '../models.js';
import { auth, validate, wrap, httpError } from '../middleware.js';
import { loginLimiter, registerLimiter } from '../rateLimit.js';
import * as C from '../controllers/authController.js';

// request validation schemas
const reg = z.object({ username: z.string().trim().min(3).max(24).regex(/^[\w-]+$/, 'letters, numbers, _ and - only'), email: z.string().trim().email(), password: z.string().min(8).max(100) });

const r = Router();


r.post('/register', registerLimiter, validate(reg), C.postRegister);

r.post('/login', loginLimiter, validate(z.object({ email: z.string().email(), password: z.string().min(1) })), C.postLogin);

r.post('/logout', C.postLogout);

r.get('/me', auth, C.getMe);

export default r;
