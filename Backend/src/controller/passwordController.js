import userModel from "../models/user.model.js";
import jsonwebtoken from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { sendEmail } from "../services/mail.service.js";
import { FRONTEND_URL } from "../config/urls.js";
import { createOtp, checkOtp, deleteOtp } from "../services/otp.service.js";
import { resetPasswordEmail, createPasswordEmail } from "../templates/email.template.js";

export async function authForgetPasswordController(req, res, next) {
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

    if (user.verified === false) {
      const err = new Error(
        "Email not verified. Please verify your email before resetting password.",
      );
      err.statusCode = 403;
      return next(err);
    }

    const otp = await createOtp(`reset:${email}`);

    const resetUrl = `${FRONTEND_URL}/forgot-password?email=${encodeURIComponent(email)}&otp=${otp}`;

    await sendEmail(resetPasswordEmail({ email, username: user.username, otp, resetUrl }));

    return res.status(200).json({
      message: "Password reset OTP sent to your email successfully.",
      email,
    });
  } catch (err) {
    console.error(err);
    err.statusCode = err.statusCode || 500;
    err.message =
      err.message || "Something went wrong while sending reset code.";
    return next(err);
  }
}

export async function authResetPasswordController(req, res, next) {
  try {
    const { email, otp, password } = req.body;

    if (!email || !otp || !password) {
      const err = new Error("Email, OTP and new password are required.");
      err.statusCode = 400;
      return next(err);
    }

    const otpStatus = await checkOtp(`reset:${email}`, otp);
    if (otpStatus !== "valid") {
      const err = new Error("Invalid or expired OTP.");
      err.statusCode = 400;
      return next(err);
    }
    const user = await userModel.findOne({ email }).select("+password");
    if (!user) {
      const err = new Error("No account found with this email address.");
      err.statusCode = 404;
      return next(err);
    }


    if(user.verified === false) {
      const err = new Error(
        "Email not verified. Please verify your email before resetting password.",
      );
      err.statusCode = 403;
      return next(err);
    }

    const isSamePassword = await bcrypt.compare(password, user.password);
    if (isSamePassword) {
      const err = new Error("New password cannot be the same as the old password.");
      err.statusCode = 400;
      return next(err);
    }

    user.password = password;
    await user.save();
    
    await deleteOtp(`reset:${email}`);

    return res.status(200).json({
      message:
        "Password reset successfully. You can now log in with your new password.",
    });
  } catch (err) {
    console.error(err);
    err.statusCode = err.statusCode || 500;
    err.message =
      err.message || "Something went wrong while resetting password.";
    return next(err);
  }
}

export async function sendCreatePasswordOtpController(req, res, next) {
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

    if (user.password) {
      const err = new Error("A password is already set for this account. Use Forgot Password to reset it.");
      err.statusCode = 400;
      return next(err);
    }

    const otp = await createOtp(`create-password:${email}`);

    await sendEmail(createPasswordEmail({ email, username: user.username, otp }));

    return res.status(200).json({
      message: "Verification code sent successfully to your email."
    });
  } catch (err) {
    console.error(err);
    err.statusCode = err.statusCode || 500;
    err.message = err.message || "Something went wrong while sending verification code.";
    return next(err);
  }
}

export async function createPasswordController(req, res, next) {
  try {
    const { email, otp, password } = req.body;

    if (!email || !otp || !password) {
      const err = new Error("Email, verification code and new password are required.");
      err.statusCode = 400;
      return next(err);
    }

    const otpStatus = await checkOtp(`create-password:${email}`, otp);
    if (otpStatus !== "valid") {
      const err = new Error("Invalid or expired verification code.");
      err.statusCode = 400;
      return next(err);
    }

    const user = await userModel.findOne({ email });
    if (!user) {
      const err = new Error("No account found with this email address.");
      err.statusCode = 404;
      return next(err);
    }

    if (user.password) {
      const err = new Error("A password is already set for this account.");
      err.statusCode = 400;
      return next(err);
    }

    // Set the password (hashing will happen in pre-save middleware)
    user.password = password;
    await user.save();

    await deleteOtp(`create-password:${email}`);

    // Automatically log user in after setting password
    const token = jsonwebtoken.sign(
      { id: user._id, username: user.username },
      process.env.JWT_SECRET,
      { expiresIn: "1d" },
    );

    res.cookie("token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 24 * 60 * 60 * 1000, // 1 day
    });

    const userResponse = user.toObject();
    delete userResponse.password;

    return res.status(200).json({
      message: "Password created successfully. You are now logged in.",
      user: userResponse
    });
  } catch (err) {
    console.error(err);
    err.statusCode = err.statusCode || 500;
    err.message = err.message || "Something went wrong while creating password.";
    return next(err);
  }
}
