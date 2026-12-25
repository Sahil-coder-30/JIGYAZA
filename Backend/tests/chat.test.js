import http from "http";
import request from "supertest";
import jwt from "jsonwebtoken";
import { io as connect } from "socket.io-client";
import { app, ai, redis, startDb, stopDb, clearDb, userModel } from "./helpers/setup.js";

const { default: chatModel } = await import("../src/models/chat.model.js");
const { default: messageModel } = await import("../src/models/message.model.js");
const { initSocket, getId } = await import("../src/sockets/server.socket.js");

let server, url, owner, attacker, chat;
const sockets = [];

const login = async (username) => {
  const user = await userModel.create({
    username, email: `${username}@test.com`, password: "Strong@123", verified: true,
  });
  const token = jwt.sign({ id: user._id, username }, process.env.JWT_SECRET);
  return { id: user._id, token, cookie: `token=${token}` };
};

// Resolves with the connected socket, rejects when the server refuses it
const openSocket = (cookie) =>
  new Promise((resolve, reject) => {
    const socket = connect(url, { forceNew: true, extraHeaders: cookie ? { cookie } : {} });
    sockets.push(socket);
    socket.on("connect", () => resolve(socket));
    socket.on("connect_error", reject);
  });

const send = (user, body) =>
  request(server).post("/api/chats/messages").set("Cookie", user.cookie).send(body);

beforeAll(async () => {
  await startDb();
  server = http.createServer(app);
  await initSocket(server);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  url = `http://127.0.0.1:${server.address().port}`;
});

afterAll(async () => {
  await getId().close();
  await stopDb();
});

beforeEach(async () => {
  await clearDb();
  Object.values(ai).forEach((fn) => fn.mockClear());
  owner = await login("owner");
  attacker = await login("attacker");
  chat = await chatModel.create({ user: owner.id, title: "Private" });
  await messageModel.create({ chat: chat._id, content: "secret", role: "user" });
});

afterEach(() => sockets.splice(0).forEach((socket) => socket.disconnect()));

describe("chat ownership", () => {
  test("every chat route needs a login", async () => {
    await request(server).get("/api/chats").expect(401);
    await request(server).post("/api/chats/messages").send({ messages: "hi" }).expect(401);
    await request(server).get(`/api/chats/${chat._id}/messages`).expect(401);
    await request(server).delete(`/api/chats/${chat._id}/deleteChat`).expect(401);
  });

  test("another user cannot post into, read or delete the chat", async () => {
    await send(attacker, { messages: "hi", chatId: chat._id }).expect(404);
    expect(ai.generateResponse).not.toHaveBeenCalled();
    await request(server).get(`/api/chats/${chat._id}/messages`).set("Cookie", attacker.cookie).expect(404);
    await request(server).delete(`/api/chats/${chat._id}/deleteChat`).set("Cookie", attacker.cookie).expect(400);

    expect(await chatModel.countDocuments()).toBe(1);
    expect(await messageModel.countDocuments({ chat: chat._id })).toBe(1);
  });

  test("the owner can post, read and delete", async () => {
    await send(owner, { messages: "hi", chatId: chat._id }).expect(200);
    const res = await request(server).get(`/api/chats/${chat._id}/messages`).set("Cookie", owner.cookie);
    expect(res.body.allMessage.map((m) => m.content)).toEqual(["secret", "hi", "AI answer"]);

    await request(server).delete(`/api/chats/${chat._id}/deleteChat`).set("Cookie", owner.cookie).expect(201);
    expect(await messageModel.countDocuments()).toBe(0);
  });
});

describe("socket auth", () => {
  test("refuses missing, invalid and logged out tokens", async () => {
    await expect(openSocket()).rejects.toThrow("token is required");
    await expect(openSocket("token=wrong")).rejects.toThrow("Unauthorized");
    await redis.set(`blacklist:${owner.token}`, "true");
    await expect(openSocket(owner.cookie)).rejects.toThrow("blacklisted token");
  });

  test("streams the answer to the user's own socket", async () => {
    const socket = await openSocket(owner.cookie);
    const done = new Promise((resolve) => socket.on("chat_done", resolve));
    await send(owner, { messages: "hi", chatId: chat._id, socketId: socket.id }).expect(201);
    expect((await done).content).toBe("Hi");
  });

  test("cannot stream into someone else's socket", async () => {
    const socket = await openSocket(owner.cookie);
    await send(attacker, { messages: "hi", socketId: socket.id }).expect(403);
    expect(await chatModel.countDocuments({ user: attacker.id })).toBe(0);
  });
});
