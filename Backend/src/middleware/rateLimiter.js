import redis from "../config/dgCache.js";

// Fixed window rate limiter, counters live in Redis.
export const rateLimiter = ({
  name,
  limit,
  windowSec,
  keyBy = (req) => req.ip,
  message = "Too many requests. Please try again later.",
}) => async (req, res, next) => {
  try {
    const key = `rate_limit:${name}:${keyBy(req)}`;
    // Creates the counter with its expiry only if it does not exist yet
    await redis.set(key, 0, "EX", windowSec, "NX");
    const count = await redis.incr(key);

    if (count > limit) {
      let ttl = await redis.ttl(key);
      if (ttl < 0) {
        // The key expired between SET and INCR, so it lost its expiry
        await redis.expire(key, windowSec);
        ttl = windowSec;
      }
      res.set("Retry-After", String(ttl));
      const err = new Error(message);
      err.statusCode = 429;
      return next(err);
    }
    next();
  } catch (err) {
    next(err);
  }
};

// Per IP: 20 requests every 15 minutes, counted separately for each route
export const authLimiter = (name) =>
  rateLimiter({ name, limit: 20, windowSec: 15 * 60 });

// The register page polls /auto-verify every 5 seconds, so it needs a higher limit
export const autoVerifyLimiter = rateLimiter({
  name: "auto-verify",
  limit: 60,
  windowSec: 60,
});

// Per email: 3 codes every 10 minutes (use after emailValidator)
export const otpEmailLimiter = (name) =>
  rateLimiter({
    name: `${name}:email`,
    limit: 3,
    windowSec: 10 * 60,
    keyBy: (req) => req.body.email,
    message: "Too many OTP requests. Please wait 10 minutes before trying again.",
  });
