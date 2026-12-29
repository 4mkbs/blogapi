import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import Comment from "../models/commentModel.js";
import Follow from "../models/followModel.js";
import Notification from "../models/notificationModel.js";
import Post from "../models/postModel.js";
import Reaction from "../models/reactionModel.js";
import Report from "../models/reportModel.js";
import Session from "../models/sessionModel.js";
import Token from "../models/tokenModel.js";
import User from "../models/userModel.js";
import { call, createPosts, createUser, useApi } from "./support/api.js";

useApi("account");

before(() => {
  process.env.MAIL_CONSOLE = "1";
});
after(() => {
  delete process.env.MAIL_CONSOLE;
});

/** Collects the secrets of the links in the emails that `run` sends. */
const mailsOf = async (t, run) => {
  const log = t.mock.method(console, "log", () => {});
  await run();
  log.mock.restore();
  return log.mock.calls.map((c) => c.arguments[0].match(/#([0-9a-f]{64})/)[1]);
};

const signIn = (password) =>
  call("POST", "/users/login", { body: { email: "writer@example.com", password } });

test("a reset link works once, and signs out every device", async (t) => {
  const { user, token } = await createUser();
  const forgot = (email) => call("POST", "/users/password/forgot", { body: { email } });
  let answers;
  const [secret, ...more] = await mailsOf(t, async () => {
    // Sequential: the second request comes within a minute and sends nothing
    answers = [await forgot("writer@example.com"), await forgot("writer@example.com"), await forgot("nobody@example.com")];
  });
  assert.equal(more.length, 0);
  assert.deepEqual(answers[0], answers[2]);
  assert.ok(!JSON.stringify(await Token.find()).includes(secret));

  const reset = (body) => call("POST", "/users/password/reset", { body });
  assert.equal((await reset({ token: secret, password: "short" })).status, 400);
  assert.equal((await reset({ token: "0".repeat(64), password: "newpassword" })).status, 400);
  assert.equal((await call("POST", "/users/verify", { body: { token: secret } })).status, 400);
  const both = await Promise.all([1, 2].map(() => reset({ token: secret, password: "newpassword" })));
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 400]);
  assert.equal((await call("GET", "/users/profile", { token })).status, 401);
  assert.deepEqual([(await signIn("password123")).status, (await signIn("newpassword")).status], [401, 200]);

  await Token.deleteMany();
  const [old] = await mailsOf(t, () => forgot("writer@example.com"));
  await Token.updateOne({ user: user._id }, { expiresAt: new Date(Date.now() - 1) });
  assert.equal((await reset({ token: old, password: "another-one" })).status, 400);
});

test("a new person verifies the email address before publishing or commenting", async (t) => {
  const { user: writer } = await createUser("other");
  const [post] = await createPosts(writer, 1);
  let person;
  const [secret] = await mailsOf(t, async () => {
    person = await call("POST", "/users/register", {
      body: { name: "New", email: "new@example.com", password: "password123", emailVerified: true },
    });
  });
  const { token } = person.body;
  assert.equal(person.body.emailVerified, false);
  const body = { title: "Hi", content: "x" };
  const draft = await call("POST", "/posts", { token, body: { ...body, status: "draft" } });
  assert.equal(draft.status, 201);
  const attempts = () =>
    Promise.all([
      call("POST", "/posts", { token, body }),
      call("PUT", `/posts/${draft.body._id}`, { token, body: { status: "published" } }),
      call("POST", `/posts/${post.id}/comments`, { token, body: { text: "x" } }),
    ]).then((results) => results.map((r) => r.status));
  assert.deepEqual(await attempts(), [403, 403, 403]);
  assert.equal((await call("POST", "/users/verify", { body: { token: secret } })).status, 200);
  assert.deepEqual(await attempts(), [201, 200, 201]);
  assert.equal((await call("POST", "/users/verify", { body: { token: secret } })).status, 400);
});

test("a site without email does not ask for a verified address", async () => {
  delete process.env.MAIL_CONSOLE;
  try {
    const body = { name: "New", email: "new@example.com", password: "password123" };
    assert.equal((await call("POST", "/users/register", { body })).body.emailVerified, true);
    assert.equal((await call("POST", "/users/password/forgot", { body })).status, 503);
  } finally {
    process.env.MAIL_CONSOLE = "1";
  }
  const { insertedId } = await User.collection.insertOne({ name: "Old", email: "old@example.com", password: "x" });
  const old = await User.findById(insertedId);
  assert.deepEqual([old.emailVerified, old.role], [true, "user"]);
});

test("changing the password needs the old one and keeps only this session", async () => {
  const { token } = await createUser();
  const other = (await signIn("password123")).body.token;
  const change = (currentPassword) =>
    call("PUT", "/users/password", { token, body: { currentPassword, password: "newpassword" } });
  assert.equal((await change("wrong")).status, 400);
  assert.equal((await change("password123")).status, 200);
  assert.equal((await call("GET", "/users/profile", { token })).status, 200);
  assert.equal((await call("GET", "/users/profile", { token: other })).status, 401);
  assert.equal((await signIn("newpassword")).status, 200);
});

test("deleting an account removes what the person made and nothing else", async () => {
  const [leaving, staying] = [await createUser("leaving"), await createUser("staying")];
  const [mine] = await createPosts(leaving.user, 1);
  const [theirs] = await createPosts(staying.user, 1);
  const say = async (who, post, text, parent) =>
    (await call("POST", `/posts/${post.id}/comments`, { token: who.token, body: { text, parent } })).body._id;
  await say(staying, mine, "on the deleted post");
  const answered = await say(leaving, theirs, "secret words");
  await say(staying, theirs, "a reply", answered);
  await say(leaving, theirs, "no reply");
  for (const [who, other, post] of [[leaving, staying, theirs], [staying, leaving, mine]]) {
    await call("PUT", `/posts/${post.id}/reactions/like`, { token: who.token });
    await call("PUT", `/follows/author/${other.user.id}`, { token: who.token });
    await call("POST", "/reports", { token: who.token, body: { type: "Post", target: post.id, reason: "spam" } });
  }
  const remove = (password) => call("DELETE", "/users/me", { token: leaving.token, body: { password } });
  assert.equal((await remove("wrong")).status, 400);
  assert.equal(await User.countDocuments(), 2);
  assert.equal((await remove("password123")).status, 200);

  assert.equal((await call("GET", "/users/profile", { token: leaving.token })).status, 401);
  const models = [User, Post, Session, Reaction, Follow, Report, Notification];
  assert.deepEqual(await Promise.all(models.map((m) => m.countDocuments())), [1, 1, 1, 0, 0, 0, 0]);
  const comments = await Comment.find().sort({ createdAt: 1 });
  assert.deepEqual(comments.map((c) => c.text), [undefined, "a reply"]);

  await staying.user.updateOne({ role: "admin" });
  const last = await call("DELETE", "/users/me", { token: staying.token, body: { password: "password123" } });
  assert.equal(last.status, 400);
});
