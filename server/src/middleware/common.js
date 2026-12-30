import rateLimit from 'express-rate-limit';
import { ZodError } from 'zod';
import { ApiError } from '../utils/http.js';
import { env } from '../config/env.js';

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.isProd ? 20 : 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many attempts, please try again later.' },
});

export const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 600,
  standardHeaders: true,
  legacyHeaders: false,
});

/** validate(schema, 'body' | 'query') — replaces the request part with parsed data */
export const validate =
  (schema, part = 'body') =>
  (req, _res, next) => {
    const r = schema.safeParse(req[part]);
    if (!r.success) return next(r.error);
    if (part === 'query') Object.defineProperty(req, 'query', { value: r.data, writable: true });
    else req[part] = r.data;
    next();
  };

export const notFound = (req, _res, next) => next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`));

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, _req, res, _next) {
  if (err instanceof ZodError) {
    const details = err.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
    return res.status(400).json({ message: details[0]?.message ? `Validation failed: ${details[0].message}` : 'Validation failed', details });
  }
  if (err instanceof ApiError) {
    return res.status(err.status).json({ message: err.message, ...(err.details ? { details: err.details } : {}) });
  }
  if (err?.name === 'ValidationError') {
    const details = Object.values(err.errors).map((e) => ({ path: e.path, message: e.message }));
    return res.status(400).json({ message: details[0]?.message || 'Validation failed', details });
  }
  if (err?.name === 'CastError') return res.status(400).json({ message: `Invalid ${err.path}` });
  if (err?.code === 11000) {
    const field = Object.keys(err.keyPattern || {})[0] || 'value';
    return res.status(409).json({ message: `That ${field} is already in use` });
  }
  console.error(err);
  res.status(500).json({ message: env.isProd ? 'Internal server error' : err.message });
}
