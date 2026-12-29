import assert from "node:assert/strict";
import { test } from "node:test";
import Message from "../models/messageModel.js";
import RateLimit from "../models/rateLimitModel.js";
import User from "../models/userModel.js";
import { MongoRateLimitStore } from "../services/rateLimitStore.js";
import { call, createUser, useApi } from "./support/api.js";

useApi("messages");

const letter = { name: "Rahim", email: "rahim@example.com", subject: "Hello", message: "Nice blog" };

test("anyone can send a message, but only an admin can read it", async () => {
  const sent = await call("POST", "/messages", { body: { ...letter, readAt: "2020-01-01" } });
  assert.equal(sent.status, 201);
  assert.equal((await call("POST", "/messages", { body: { ...letter, message: " " } })).status, 400);

  const { user, token } = await createUser();
  const { _id } = await Message.findOne();
  for (const [method, path, body] of [
    ["GET", "/messages"],
    ["PATCH", `/messages/${_id}`, { read: true }],
    ["DELETE", `/messages/${_id}`],
  ]) {
    assert.equal((await call(method, path, { body })).status, 401);
    assert.equal((await call(method, path, { body, token })).status, 403);
  }

  // Nobody can make themselves an admin
  await call("PUT", "/users/profile", { token, body: { name: "Me", role: "admin", emailVerified: true } });
  assert.equal((await User.findById(user._id)).role, "user");

  await user.updateOne({ role: "admin" });
  const inbox = (await call("GET", "/messages", { token })).body;
  assert.equal(inbox.unread, 1);
  assert.equal(inbox.messages[0].message, letter.message);
  await call("PATCH", `/messages/${_id}`, { token, body: { read: true } });
  assert.equal((await call("GET", "/messages", { token })).body.unread, 0);
  assert.equal((await call("DELETE", `/messages/${_id}`, { token })).status, 200);
  assert.equal((await call("DELETE", `/messages/${_id}`, { token })).status, 404);
});

test("one visitor can send five messages an hour", async () => {
  const statuses = [];
  for (let i = 0; i < 6; i += 1) {
    statuses.push((await call("POST", "/messages", { body: letter })).status);
  }
  assert.deepEqual(statuses, [201, 201, 201, 201, 201, 429]);
  assert.equal(await Message.countDocuments(), 5);
});

test("rate limits count parallel requests once each and start again later", async () => {
  // Two stores stand for two server instances
  const stores = [new MongoRateLimitStore("t"), new MongoRateLimitStore("t")];
  stores.forEach((store) => store.init({ windowMs: 60_000 }));
  const results = await Promise.all(
    Array.from({ length: 20 }, (_, i) => stores[i % 2].increment("ip"))
  );
  assert.deepEqual(
    results.map((r) => r.totalHits).sort((a, b) => a - b),
    Array.from({ length: 20 }, (_, i) => i + 1)
  );
  await RateLimit.updateOne({ _id: "t:ip" }, { resetAt: new Date(Date.now() - 1) });
  assert.equal((await stores[0].increment("ip")).totalHits, 1);
});
