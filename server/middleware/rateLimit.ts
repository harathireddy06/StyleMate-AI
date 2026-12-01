import { Request, Response, NextFunction } from 'express';
import { AuthRequest } from './auth.ts';

interface RateBucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, RateBucket>();

export function rateLimit(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const authReq = req as AuthRequest;
    const key = `${req.path}:${authReq.user?.uid || req.ip || 'anon'}`;
    const now = Date.now();
    const existing = buckets.get(key);

    if (!existing || existing.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }

    if (existing.count >= maxRequests) {
      const retryAfterSec = Math.ceil((existing.resetAt - now) / 1000);
      res.status(429).json({
        error: `Rate limit reached. Please wait ${retryAfterSec}s before trying again.`,
      });
      return;
    }

    existing.count += 1;
    next();
  };
}
