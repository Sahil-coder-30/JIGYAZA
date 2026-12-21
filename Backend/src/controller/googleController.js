import jsonwebtoken from "jsonwebtoken";
import { FRONTEND_URL } from "../config/urls.js";

export async function googleCallbackController(req, res, next) {
  try {
    const user = req.user;
    if (!user) {
      return res.redirect(`${FRONTEND_URL}/login?error=Google authentication failed`);
    }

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

    return res.redirect(`${FRONTEND_URL}/dashboard`);
  } catch (err) {
    console.error("Google OAuth callback error:", err);
    return res.redirect(`${FRONTEND_URL}/login?error=Google authentication failed`);
  }
}
