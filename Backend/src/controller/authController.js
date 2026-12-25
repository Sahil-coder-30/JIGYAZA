import userModel from "../models/user.model.js";
import jsonwebtoken from "jsonwebtoken";
import { sendEmail } from "../services/mail.service.js";
import redis from "../config/dgCache.js";
import { FRONTEND_URL } from "../config/urls.js";
import { createOtp } from "../services/otp.service.js";
import { verificationEmail } from "../templates/email.template.js";

export async function authRegisterController(req, res, next) {
  try {
    const { username, email, password } = req.body;

    const findUser = await userModel.findOne({
      $or: [{ username }, { email }],
    });

    if (findUser) {
      const err = new Error(
        `The user already exist with this ${
          findUser.email == email
            ? findUser.username == username
              ? `email: ${email} and username: ${username}`
              : email
            : `username: ${username}`
        }...`,
      );
      err.statusCode = 400;
      return next(err);
    }

    const user = await userModel.create({
      username,
      email,
      password,
      // verified defaults to false in the schema, and will be set to true
      // when the user clicks the verification link sent via email.
    });

    // The purpose claim keeps this token usable only on the verify link, never as a login token
    const token = jsonwebtoken.sign(
      { id: user._id, purpose: "verify-email" },
      process.env.JWT_SECRET,
      { expiresIn: "1h" },
    );

    const verificationUrl = `${FRONTEND_URL}/verify?token=${token}`;

    // ─────────────────────────────────────────────────────────────────────────────
    // jigyazaAi — Verification Email
    // Two verification paths:
    //   1. Click the magic link  → instant verify, no typing
    //   2. Enter the 6-digit OTP → verify on the /verify page manually
    // Same variables: email, username, verificationUrl, otp
    // ─────────────────────────────────────────────────────────────────────────────

    const otp = await createOtp(email);

    await sendEmail(verificationEmail({ email, username, otp, verificationUrl }));

    const userResponse = user.toObject();
    delete userResponse.password;

    return res.status(201).json({
      message:
        "User created successfully. Check your email to verify your account.",
      user: userResponse,
    });
  } catch (err) {
    console.error(err);
    err.statusCode = err.statusCode || 500;
    err.message =
      err.message || "Something went wrong while registering the user.";
    return next(err);
  }
}

export async function authLoginController(req, res, next) {
  try {
    const { email, username, password } = req.body;

    if (!password || (!email && !username)) {
      const err = new Error("Email or username and password are required.");
      err.statusCode = 400;
      return next(err);
    }

    const user = await userModel.findOne({
      $or: [{ email }, { username }],
    });

    if (!user) {
      const err = new Error("No user found with provided credentials.");
      err.statusCode = 404;
      return next(err);
    }

    if (!user.password) {
      return res.status(200).json({
        redirect: "/create-password",
        email: user.email,
        message: "Your account does not have a password. Please verify your email to create a password."
      });
    }

    const passwordMatch = await user.comparePassword(password);
    if (!passwordMatch) {
      const err = new Error("Wrong Password Entered...");
      err.statusCode = 401;
      return next(err);
    }

    if (!user.verified) {
      const err = new Error("Please verify your email before logging in.");
      err.statusCode = 403;
      return next(err);
    }

    const token = jsonwebtoken.sign(
      { id: user._id, username: user.username },
      process.env.JWT_SECRET,
      { expiresIn: "1d" },
    );

    // Use res.cookie() (singular) to set an HTTP cookie.
    // Configure options as needed (secure, httpOnly, sameSite, etc.).
    res.cookie("token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 24 * 60 * 60 * 1000, // 1 day
    });

    const userResponse = user.toObject();
    delete userResponse.password;

    return res.status(200).json({
      message: "Login successful.",
      user: userResponse,
    });
  } catch (err) {
    console.error(err);
    err.statusCode = err.statusCode || 500;
    err.message = err.message || "Something went wrong while logging in.";
    return next(err);
  }
}

export async function authGetMeController(req, res, next) {
  try {
    const user = await userModel.findById(req.user.id).select("-password");
    if (!user) {
      const err = new Error("User not found.");
      err.statusCode = 404;
      return next(err);
    }
    return res.status(200).json({ user });
  } catch (err) {
    console.error(err);
    err.statusCode = err.statusCode || 500;
    err.message =
      err.message || "Something went wrong while fetching user data.";
    return next(err);
  }
}

export async function authLogoutController(req, res, next) {
  try {
    const token = req.cookies.token;
    if (!token) {
      const err = new Error("No active session found.");
      err.statusCode = 400;
      return next(err);
    }
    await redis.set(`blacklist:${token}`, "true", "EX", 24 * 60 * 60 * 7); // blacklist token for 7 days

    res.clearCookie("token", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
    });
    return res.status(200).json({ message: "Logout successful." });
  } catch (err) {
    console.error(err);
    err.statusCode = err.statusCode || 500;
    err.message = err.message || "Something went wrong while logging out.";
    return next(err);
  }
}
