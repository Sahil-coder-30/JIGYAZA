import { jest } from "@jest/globals";
import RedisMock from "ioredis-mock";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";

// Redis, mail and AI are replaced, MongoDB runs in memory. Nothing real is touched.
export const redis = new RedisMock();
export const sendEmail = jest.fn(async () => {});

async function* fakeStream() {
  yield { event: "on_chat_model_stream", data: { chunk: { content: "Hi" } } };
}
export const ai = {
  createChatTitle: jest.fn(async () => "Test Chat"),
  generateResponse: jest.fn(async () => "AI answer"),
  generateStreamResponse: jest.fn(async () => fakeStream()),
};

jest.unstable_mockModule("../../src/config/dgCache.js", () => ({ default: redis }));
jest.unstable_mockModule("../../src/services/mail.service.js", () => ({ sendEmail }));
jest.unstable_mockModule("../../src/services/ai.service.js", () => ai);

export const { default: app } = await import("../../src/app.js");
export const { default: userModel } = await import("../../src/models/user.model.js");

let mongo;
export async function startDb() {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
}

export async function stopDb() {
  await mongoose.disconnect();
  await mongo?.stop();
  redis.disconnect();
}

export async function clearDb() {
  await redis.flushall();
  await mongoose.connection.db.dropDatabase();
  sendEmail.mockClear();
}
