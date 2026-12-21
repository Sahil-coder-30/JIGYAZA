// Runs before every test file. Fake values only, so a real .env is never used.
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test_secret";
process.env.FRONTEND_URL = "http://frontend.test";
process.env.MONGO_URI = "";
process.env.GOOGLE_AUTH_CLIENT_ID = "test";
process.env.GOOGLE_AUTH_CLIENT_SECRET = "test";
