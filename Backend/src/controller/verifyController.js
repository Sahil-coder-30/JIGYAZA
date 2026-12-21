import userModel from "../models/user.model.js";
import jsonwebtoken from "jsonwebtoken";
import { sendEmail } from "../services/mail.service.js";
import { createOtp, checkOtp, deleteOtp, OTP_TTL } from "../services/otp.service.js";
import { resendOtpEmail } from "../templates/email.template.js";

export async function authVerifyController(req, res, next) {
  try {
    const { token } = req.query;

    if (!token) {
      const err = new Error("Verification token is required.");
      err.statusCode = 400;
      return next(err);
    }

    const decoded = jsonwebtoken.verify(
      token,
      process.env.JWT_SECRET,
    );

    if (decoded.purpose !== "verify-email") {
      const err = new Error("Invalid verification token.");
      err.statusCode = 400;
      return next(err);
    }

    const user = await userModel.findById(decoded.id);

    if (!user) {
      const err = new Error("User not found.");
      err.statusCode = 404;
      return next(err);
    }

    if (user.verified) {
      return res.status(200).json({ message: "Email is already verified.", success: true });
    }

    user.verified = true;
    await user.save();

    return res.status(200).json({ message: "Email successfully verified.", success: true });
  } catch (err) {
    console.error(err);
    err.statusCode = err.statusCode || 400;
    err.message = err.message || "Verification failed.";
    return next(err);
  }
}

export async function authVerifyOtpController(req, res, next) {
  try {
    const { email, otp } = req.body;

    if (!email || !otp) {
      const err = new Error("Email and OTP are required.");
      err.statusCode = 400;
      return next(err);
    }

    const otpStatus = await checkOtp(email, otp);
    if (otpStatus === "expired") {
      const err = new Error(
        "OTP expired or not found. Please request a new one.",
      );
      err.statusCode = 400;
      return next(err);
    }

    if (otpStatus !== "valid") {
      const err = new Error("Invalid OTP. Please try again.");
      err.statusCode = 401;
      return next(err);
    }

    // OTP is valid, mark user as verified
    const user = await userModel.findOne({ email });
    if (!user) {
      const err = new Error("User not found.");
      err.statusCode = 404;
      return next(err);
    }

    user.verified = true;
    await user.save();
    await deleteOtp(email);

    return res.status(200).json({ message: "Email verified successfully." });
  } catch (err) {
    console.error(err);
    err.statusCode = err.statusCode || 500;
    err.message =
      err.message || "Something went wrong during OTP verification.";
    return next(err);
  }
}

export async function authResendOtpController(req, res, next) {
  try {
    // ── 1. Validate body ───────────────────────────────────────────────────
    if (!req.body) {
      const err = new Error("Request body is missing.");
      err.statusCode = 400;
      return next(err);
    }

    const { email } = req.body;

    if (!email) {
      const err = new Error("Email is required.");
      err.statusCode = 400;
      return next(err);
    }
    // ── 2. Find user ───────────────────────────────────────────────────────
    const user = await userModel.findOne({ email });
    if (!user) {
      const err = new Error("No account found with this email address.");
      err.statusCode = 404;
      return next(err);
    }

    if (user.verified) {
      const err = new Error("This email is already verified. You can sign in.");
      err.statusCode = 400;
      return next(err);
    }

    // ── 3. Generate a new OTP (replaces the old one) ───────────────────────
    const otp = await createOtp(email);

    // ── 4. Send branded email ──────────────────────────────────────────────
    await sendEmail(resendOtpEmail({ email, username: user.username, otp }));

    return res.status(200).json({
      message: "New verification code sent to your email.",
      expiresIn: OTP_TTL, // seconds
    });
  } catch (err) {
    console.error("Resend OTP error:", err);
    err.statusCode = err.statusCode || 500;
    err.message =
      err.message || "Something went wrong while resending the code.";
    return next(err);
  }
}

export async function authCheckAutoVerifyController(req, res, next) {
  try {
    const { email } = req.body;

    if (!email) {
      const err = new Error("Email is required.");
      err.statusCode = 400;
      return next(err);
    }

    const user = await userModel.findOne({ email });
    if (!user) {
      const err = new Error("No account found with this email address.");
      err.statusCode = 404;
      return next(err);
    }

    if (!user.verified) {
      return res.status(403).json({
        message: "Email is not verified.",
        email,
      });
    }

    return res.status(200).json({
      message: "Email is already verified.",
      email,
    });
  } catch (err) {
    console.error(err);
    err.statusCode = err.statusCode || 500;
    err.message =
      err.message || "Something went wrong while checking verification status.";
    return next(err);
  }
}
