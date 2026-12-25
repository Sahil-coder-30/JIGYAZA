// Base URL of the frontend. Used for CORS, redirects and links inside emails.
export const FRONTEND_URL = (process.env.FRONTEND_URL || "http://localhost:5173").replace(/\/+$/, "");
