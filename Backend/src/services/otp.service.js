import crypto from "crypto";
import redis from "../config/dgCache.js";

export const OTP_TTL = 300; // 5 min expiry
export const MAX_OTP_ATTEMPTS = 5;

// `key` is the email, optionally prefixed by the flow: "reset:<email>", "create-password:<email>"
export async function createOtp(key) {
  const otp = crypto.randomInt(100000, 1000000).toString();
  await redis.del(`otp_attempts:${key}`);
  await redis.setex(`otp:${key}`, OTP_TTL, otp);
  return otp;
}

// Returns "valid", "invalid" or "expired". Throws a 429 once the attempts are used up.
export async function checkOtp(key, otp) {
  const storedOtp = await redis.get(`otp:${key}`);
  if (!storedOtp) return "expired";

  // Count the attempt before comparing, so parallel guesses cannot skip the limit
  const attempts = await redis.incr(`otp_attempts:${key}`);
  await redis.expire(`otp_attempts:${key}`, OTP_TTL);

  const isValid = storedOtp === String(otp);
  if (isValid && attempts <= MAX_OTP_ATTEMPTS) return "valid";

  if (attempts >= MAX_OTP_ATTEMPTS) {
    await redis.del(`otp:${key}`);
    const err = new Error("Too many wrong attempts. Please request a new code.");
    err.statusCode = 429;
    throw err;
  }
  return "invalid";
}

export async function deleteOtp(key) {
  await redis.del(`otp:${key}`, `otp_attempts:${key}`);
}
