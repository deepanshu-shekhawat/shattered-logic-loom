import rateLimit from 'express-rate-limit';
import { config } from './config.js';
export const rateEvents = [];
const mk = (name, windowMs, limit, message) => rateLimit({
  windowMs, limit: config.isTest ? (Number(process.env.TEST_LIMIT) || 1000) : limit, standardHeaders: true, legacyHeaders: false,
  handler: (req, res) => {
    rateEvents.unshift({ limiter: name, ip: req.ip, path: req.originalUrl, at: new Date().toISOString() });
    rateEvents.length = Math.min(rateEvents.length, 100);
    res.status(429).json({ error: message, limiter: name, retryAfterSec: Math.ceil(windowMs / 1000) });
  },
});
export const loginLimiter = mk('login', 15 * 60_000, 10, 'Too many login attempts. The Order asks you to wait before trying again.');
export const registerLimiter = mk('register', 60 * 60_000, 10, 'Too many registrations from this address. Try again later.');
export const executeLimiter = mk('execute', 60_000, Number(process.env.EXECUTE_RATE_MAX) || 20, 'Easy there, apprentice: code execution is limited to 20 runs per minute.');
export const sensitiveLimiter = mk('sensitive', 60_000, 60, 'Too many requests to a sensitive route. Slow down.');
