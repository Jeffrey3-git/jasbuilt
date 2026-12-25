import rateLimit, { ipKeyGenerator } from 'express-rate-limit';

const WINDOW_MS = 15 * 60 * 1000;

/**
 * The visitor's address. On Render every request arrives through its proxies, so
 * req.ip is theirs, not the visitor's. Cloudflare sets CF-Connecting-IP there and
 * rejects requests that try to supply their own; X-Forwarded-For can be faked.
 * Anywhere else that header proves nothing, so it's ignored.
 */
const clientIp = (req) => {
  const ip = (process.env.RENDER && req.get('CF-Connecting-IP')) || req.ip;
  return ipKeyGenerator(ip); // Groups the many addresses one IPv6 connection can use
};

const limiter = (options) =>
  rateLimit({
    windowMs: WINDOW_MS,
    keyGenerator: clientIp,
    standardHeaders: true,
    legacyHeaders: false,
    validate: { xForwardedForHeader: false }, // Not used, on purpose (see clientIp)
    ...options
  });

const isRead = (req) => ['GET', 'HEAD', 'OPTIONS'].includes(req.method);
const message = { message: 'Too many requests. Wait a few minutes and try again.' };

// A whole campus can share one address, so browsing gets plenty of room.
export const readLimiter = limiter({ limit: 1000, message, skip: (req) => !isRead(req) || req.method === 'OPTIONS' });
export const writeLimiter = limiter({ limit: 200, message, skip: isRead });

// Room for a class signing up together, not for a script making hundreds of accounts.
export const signUpLimiter = limiter({
  limit: 40,
  message: { message: 'Too many new accounts from here. Wait 15 minutes and try again.' }
});

/** Slows down password guessing: only failed attempts count, per account and address. */
export const loginLimiter = limiter({
  limit: 10,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => `${clientIp(req)}|${String(req.body?.emailOrUsername ?? '').trim().toLowerCase()}`,
  message: { message: 'Too many failed sign-ins. Wait 15 minutes and try again.' }
});
