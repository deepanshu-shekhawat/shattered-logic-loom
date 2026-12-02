import jwt from 'jsonwebtoken';
import { config } from './config.js';
import { User } from './models.js';
export const httpError = (status, message, extra = {}) => Object.assign(new Error(message), { status, ...extra });
export async function auth(req, _res, next) {
  try {
    const token = req.cookies?.token;
    if (!token) throw httpError(401, 'Not signed in');
    const { id } = jwt.verify(token, config.jwtSecret);
    const user = await User.findById(id);
    if (!user) throw httpError(401, 'Account not found');
    req.user = user; next();
  } catch (e) { next(e.status ? e : httpError(401, 'Invalid session')); }
}
export const requireRole = (role) => (req, _res, next) => (req.user?.role === role ? next() : next(httpError(403, 'Administrator access required')));
export const validate = (schema) => (req, _res, next) => {
  const r = schema.safeParse(req.body);
  if (!r.success) return next(httpError(400, 'Validation failed', { details: r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) }));
  req.body = r.data; next();
};
export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, _req, res, _next) {
  const status = err.status || (err.name === 'ValidationError' ? 400 : err.code === 11000 ? 409 : 500);
  if (status >= 500 && !config.isTest) console.error(err);
  res.status(status).json({ error: status === 500 ? 'Internal server error' : err.code === 11000 ? 'Already exists' : err.message, details: err.details });
}
