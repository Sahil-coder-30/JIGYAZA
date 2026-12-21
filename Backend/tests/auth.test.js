import request from "supertest";
import jwt from "jsonwebtoken";
import { app, redis, sendEmail, userModel, startDb, stopDb, clearDb } from "./helpers/setup.js";

const password = "Strong@123";
const newPassword = "Another@456";
const email = "john.doe@gmail.com";

const post = (path, body) => request(app).post(`/api/auth${path}`).send(body);
const createUser = (data = {}) =>
  userModel.create({ username: "john", email, verified: true, ...(data.googleId ? {} : { password }), ...data });
const wrongOtp = (otp) => (otp === "111111" ? "222222" : "111111");

beforeAll(startDb);
afterAll(stopDb);
beforeEach(clearDb);

describe("register, verify and login", () => {
  test("a mixed case Gmail address with dots can register, verify and log in", async () => {
    const register = await post("/register", { username: "john", email: "John.Doe@Gmail.com", password });
    expect(register.status).toBe(201);
    expect(register.body.user.email).toBe(email);
    expect(register.body.user.password).toBeUndefined();

    const otp = await redis.get(`otp:${email}`);
    expect(otp).toMatch(/^\d{6}$/);
    expect(await redis.ttl(`otp:${email}`)).toBeGreaterThan(0);
    expect(sendEmail.mock.calls[0][0].html).toContain(otp);

    expect((await post("/login", { email, password })).status).toBe(403);
    expect((await post("/verify-otp", { email: "JOHN.DOE@gmail.com", otp })).status).toBe(200);
    expect(await redis.get(`otp:${email}`)).toBeNull();

    const login = await post("/login", { email: "John.Doe@gmail.com", password });
    expect(login.status).toBe(200);
    const me = await request(app).get("/api/auth/getMe").set("Cookie", login.headers["set-cookie"]);
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe(email);
  });

  test("the username is escaped in the email", async () => {
    await post("/register", { username: "<b>john</b>", email, password });
    expect(sendEmail.mock.calls[0][0].html).not.toContain("<b>john</b>");
  });

  test("getMe needs a login, and logout kills the token", async () => {
    expect((await request(app).get("/api/auth/getMe")).status).toBe(401);

    await createUser();
    const cookie = (await post("/login", { email, password })).headers["set-cookie"];
    await request(app).post("/api/auth/logout").set("Cookie", cookie).expect(200);
    expect((await request(app).get("/api/auth/getMe").set("Cookie", cookie)).status).toBe(401);
  });
});

describe("verification token", () => {
  test("verifies the email but does not work as a login token", async () => {
    await post("/register", { username: "john", email, password });
    const token = sendEmail.mock.calls[0][0].text.match(/token=(\S+)/)[1];

    const me = await request(app).get("/api/auth/getMe").set("Cookie", `token=${token}`);
    expect(me.status).toBe(401);

    expect((await request(app).get(`/api/auth/verify?token=${token}`)).status).toBe(200);
    expect((await userModel.findOne({ email })).verified).toBe(true);
  });

  test("a login token does not work on the verify link", async () => {
    const user = await createUser({ verified: false });
    const token = jwt.sign({ id: user._id, username: "john" }, process.env.JWT_SECRET);
    expect((await request(app).get(`/api/auth/verify?token=${token}`)).status).toBe(400);
    expect((await userModel.findOne({ email })).verified).toBe(false);
  });
});

describe("OTP attempt limit", () => {
  const flows = [
    ["verify-otp", "", { verified: false }, "/resend-otp"],
    ["reset-password", "reset:", {}, "/forget-password"],
    ["create-password", "create-password:", { googleId: "g1" }, "/send-create-password-otp"],
  ];

  test.each(flows)("%s locks the code after 5 wrong attempts", async (route, prefix, userData, sendRoute) => {
    await createUser(userData);
    expect((await post(sendRoute, { email })).status).toBe(200);
    const otp = await redis.get(`otp:${prefix}${email}`);
    const attempt = (code) => post(`/${route}`, { email, otp: code, password: newPassword });

    for (let i = 0; i < 4; i++) {
      expect([400, 401]).toContain((await attempt(wrongOtp(otp))).status);
    }
    expect((await attempt(wrongOtp(otp))).status).toBe(429);
    // The right code is dead now
    expect((await attempt(otp)).status).toBe(400);

    // A new code works again
    await post(sendRoute, { email });
    expect((await attempt(await redis.get(`otp:${prefix}${email}`))).status).toBe(200);
  });

  test("parallel guesses cannot skip the limit", async () => {
    await createUser();
    await post("/forget-password", { email });
    const otp = await redis.get(`otp:reset:${email}`);
    const results = await Promise.all(
      Array.from({ length: 12 }, () => post("/reset-password", { email, otp: wrongOtp(otp), password: newPassword })),
    );
    expect(results.filter((r) => r.body.message === "Invalid or expired OTP.").length).toBeGreaterThan(0);
    expect((await post("/reset-password", { email, otp, password: newPassword })).status).toBe(400);
    await post("/login", { email, password }).expect(200);
  });
});

describe("rate limiting", () => {
  test("login is blocked after 20 requests from one IP, other IPs still work", async () => {
    await createUser();
    const login = (ip) => post("/login", { email, password }).set("X-Forwarded-For", ip);
    for (let i = 0; i < 20; i++) expect((await login("1.1.1.1")).status).toBe(200);

    const blocked = await login("1.1.1.1");
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers["retry-after"])).toBeGreaterThan(0);
    expect((await login("2.2.2.2")).status).toBe(200);
  });

  test("only 3 codes per email every 10 minutes, whatever the IP", async () => {
    await createUser();
    const send = (ip) => post("/forget-password", { email }).set("X-Forwarded-For", ip);
    for (let i = 0; i < 3; i++) expect((await send(`3.3.3.${i}`)).status).toBe(200);
    expect((await send("3.3.3.9")).status).toBe(429);
    expect(sendEmail).toHaveBeenCalledTimes(3);
  });
});

test("email must be a plain string", async () => {
  await createUser();
  expect((await post("/forget-password", { email: { $ne: null } })).status).toBe(400);
  expect(sendEmail).not.toHaveBeenCalled();
});
