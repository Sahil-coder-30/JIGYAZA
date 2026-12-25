import express from "express";
import passport from "passport";
import {
  authRegisterController,
  authLoginController,
  authGetMeController,
  authLogoutController
} from "../controller/authController.js";
import {
  authVerifyController,
  authVerifyOtpController,
  authResendOtpController,
  authCheckAutoVerifyController
} from "../controller/verifyController.js";
import {
  authForgetPasswordController,
  authResetPasswordController,
  sendCreatePasswordOtpController,
  createPasswordController
} from "../controller/passwordController.js";
import { googleCallbackController } from "../controller/googleController.js";
import { registerValidator } from "../validators/registerValidator.js";
import { identifyUser } from "../middleware/auth.middleware.js";
import { loginValidator } from "../validators/loginValidator.js";
import { emailValidator } from "../validators/emailValidator.js";
import { authLimiter, autoVerifyLimiter, otpEmailLimiter } from "../middleware/rateLimiter.js";
import { FRONTEND_URL } from "../config/urls.js";

const authRouter = express.Router();

authRouter.post("/register", authLimiter("register"), registerValidator, authRegisterController);
authRouter.post("/login", authLimiter("login"), loginValidator, authLoginController);
authRouter.get("/verify", authLimiter("verify"), authVerifyController);
authRouter.get("/getMe", identifyUser, authGetMeController);
authRouter.post("/verify-otp", authLimiter("verify-otp"), emailValidator, authVerifyOtpController);
authRouter.post("/resend-otp", authLimiter("resend-otp"), emailValidator, otpEmailLimiter("resend-otp"), authResendOtpController);
authRouter.post("/forget-password", authLimiter("forget-password"), emailValidator, otpEmailLimiter("forget-password"), authForgetPasswordController);
authRouter.post("/reset-password", authLimiter("reset-password"), emailValidator, authResetPasswordController);
authRouter.post("/auto-verify", autoVerifyLimiter, emailValidator, authCheckAutoVerifyController);
authRouter.get("/logout" , identifyUser , authLogoutController);
authRouter.post("/logout" , identifyUser , authLogoutController);

// Google OAuth routes
authRouter.get(
  "/google",
  passport.authenticate("google", { scope: ["profile", "email"], session: false })
);

authRouter.get(
  "/google/callback",
  (req, res, next) => {
    passport.authenticate("google", { session: false }, (err, user, info) => {
      if (err) {
        const errMsg = err.message === "email_has_password"
          ? "This email is registered with a password. Please sign in with your email and password."
          : err.message || "Google authentication failed";
        return res.redirect(`${FRONTEND_URL}/login?error=${encodeURIComponent(errMsg)}`);
      }
      if (!user) {
        const errMsg = (info && info.message) || "Google authentication failed";
        return res.redirect(`${FRONTEND_URL}/login?error=${encodeURIComponent(errMsg)}`);
      }
      req.user = user;
      next();
    })(req, res, next);
  },
  googleCallbackController
);

// Password creation routes for accounts without a password (e.g. Google OAuth signups)
authRouter.post("/send-create-password-otp", authLimiter("send-create-password-otp"), emailValidator, otpEmailLimiter("send-create-password-otp"), sendCreatePasswordOtpController);
authRouter.post("/create-password", authLimiter("create-password"), emailValidator, createPasswordController);

export default authRouter;
