import assert from "node:assert/strict";
import { test } from "node:test";
import Comment from "../models/commentModel.js";
import Notification from "../models/notificationModel.js";
import Post from "../models/postModel.js";
import Reaction from "../models/reactionModel.js";
import { call, createPosts, createUser, useApi } from "./support/api.js";

useApi("community");

const setup = async () => {
  const [writer, reader, third] = await Promise.all(["writer", "reader", "third"].map(createUser));
  const [post] = await createPosts(writer.user, 1);
  const comment = (who, text, parent) =>
    call("POST", `/posts/${post.id}/comments`, { token: who.token, body: { text, parent } });
  const list = async () => (await call("GET", `/posts/${post.id}/comments`)).body;
  return { writer, reader, third, post, comment, list };
};

const kinds = async (who) =>
  (await call("GET", "/notifications", { token: who.token })).body.notifications.map((n) => [
    n.type, n.actor.name,
  ]);

test("comments have replies one level deep, and the right people hear of them", async () => {
  const { writer, reader, third, comment, list } = await setup();
  const first = await comment(reader, "ভালো লেখা <b>");
  assert.equal(first.status, 201);
  const reply = await comment(writer, "ধন্যবাদ", first.body._id);
  const deeper = await comment(third, "একমত", reply.body._id);
  assert.equal(deeper.body.parent, first.body._id);

  const { comments, total } = await list();
  assert.equal(total, 3);
  assert.deepEqual(comments.map((c) => [c.text, c.replies.map((r) => r.text)]), [
    ["ভালো লেখা <b>", ["ধন্যবাদ", "একমত"]],
  ]);
  assert.deepEqual(Object.keys(comments[0].author).sort(), ["_id", "avatar", "name"]);

  // Nobody hears of their own comment, and nobody hears twice of one
  assert.deepEqual(await kinds(writer), [["reply", "third"], ["comment", "reader"]]);
  assert.deepEqual(await kinds(reader), [["reply", "writer"]]);
  assert.deepEqual(await kinds(third), []);
  const { token } = writer;
  assert.equal((await call("GET", "/notifications/unread", { token })).body.unread, 2);
  await call("POST", "/notifications/read", { token });
  assert.equal((await call("GET", "/notifications/unread", { token })).body.unread, 0);
  assert.equal((await call("GET", "/notifications/unread", { token: reader.token })).body.unread, 1);
});

test("comments need an account, text and a public post", async () => {
  const { writer, reader, post, comment } = await setup();
  const path = `/posts/${post.id}/comments`;
  assert.equal((await call("POST", path, { body: { text: "x" } })).status, 401);
  for (const text of ["  ", "x".repeat(2001), { $ne: "" }, undefined]) {
    assert.equal((await comment(reader, text)).status, 400);
  }
  const [other] = await createPosts(writer.user, 1);
  const elsewhere = await call("POST", `/posts/${other.id}/comments`, { token: reader.token, body: { text: "x" } });
  assert.equal((await comment(reader, "x", elsewhere.body._id)).status, 404);
  await post.updateOne({ status: "hidden" });
  assert.equal((await comment(reader, "x")).status, 404);
  assert.equal((await call("GET", path)).status, 404);
});

test("only the writer of a comment can change it, and a deleted one keeps its replies", async () => {
  const { writer, reader, comment, list } = await setup();
  const { _id } = (await comment(reader, "first")).body;
  const reply = (await comment(writer, "reply", _id)).body;
  const path = `/comments/${_id}`;
  assert.equal((await call("PUT", path, { token: writer.token, body: { text: "x" } })).status, 403);
  assert.equal((await call("DELETE", path, { token: writer.token })).status, 403);
  const edited = await call("PUT", path, { token: reader.token, body: { text: "better" } });
  assert.equal(edited.body.text, "better");
  assert.ok(edited.body.editedAt);

  assert.equal((await call("DELETE", path, { token: reader.token })).status, 200);
  const [left] = (await list()).comments;
  assert.deepEqual([left.deleted, left.text, left.author, left.replies.length], [true, undefined, undefined, 1]);
  assert.equal((await Comment.findById(_id)).text, undefined);
  assert.equal((await call("PUT", path, { token: reader.token, body: { text: "back" } })).status, 404);
  assert.deepEqual(await kinds(writer), []);

  await call("DELETE", `/comments/${reply._id}`, { token: writer.token });
  assert.equal(await Comment.countDocuments(), 0);
});

test("simultaneous likes count once, and bookmarks are private", async () => {
  const { writer, reader, post } = await setup();
  const path = `/posts/${post.id}/reactions`;
  const { token } = reader;
  await Promise.all(Array.from({ length: 8 }, () => call("PUT", `${path}/like`, { token })));
  const saved = await call("PUT", `${path}/bookmark`, { token });
  assert.deepEqual(saved.body, { likes: 1, liked: true, bookmarked: true });
  assert.deepEqual((await call("GET", path)).body, { likes: 1, liked: false, bookmarked: false });
  assert.equal((await call("PUT", `${path}/like`)).status, 401);
  assert.equal((await call("PUT", `${path}/clap`, { token })).status, 400);

  const bookmarks = async (who) =>
    (await call("GET", "/posts/bookmarks", { token: who.token })).body.posts.length;
  assert.deepEqual([await bookmarks(reader), await bookmarks(writer)], [1, 0]);
  await post.updateOne({ status: "draft" });
  assert.equal(await bookmarks(reader), 0);
  assert.equal((await call("DELETE", `${path}/like`, { token })).body.likes, 0);
});

test("the feed has posts by followed authors and with followed tags", async () => {
  const { writer, reader, third } = await setup();
  await Post.create([
    { title: "Tagged", content: "x", tags: ["বই"], author: third.user },
    { title: "Other", content: "x", author: third.user },
    { title: "Draft", status: "draft", author: writer.user },
  ]);
  const { token } = reader;
  const feed = async () => (await call("GET", "/posts/feed", { token })).body.posts.map((p) => p.title).sort();
  assert.deepEqual(await feed(), []);
  const author = `/follows/author/${writer.user.id}`;
  await call("PUT", author, { token });
  const follows = await call("PUT", `/follows/tag/${encodeURIComponent("বই")}`, { token });
  assert.deepEqual(follows.body, { authors: [writer.user.id], tags: ["বই"] });
  assert.deepEqual(await feed(), ["Post 0", "Tagged"]);

  await call("DELETE", author, { token });
  assert.deepEqual(await feed(), ["Tagged"]);
  await call("PUT", author, { token });
  assert.deepEqual(await kinds(writer), [["follow", "reader"]]);

  assert.equal((await call("PUT", `/follows/author/${reader.user.id}`, { token })).status, 400);
  assert.equal((await call("PUT", "/follows/author/nobody", { token })).status, 400);
  assert.equal((await call("PUT", `/follows/author/${"a".repeat(24)}`, { token })).status, 404);
});

test("an author page shows public facts and no email", async () => {
  const { writer, reader } = await setup();
  await Post.create({ title: "Draft", status: "draft", author: writer.user });
  await call("PUT", `/follows/author/${writer.user.id}`, { token: reader.token });
  const { body } = await call("GET", `/users/${writer.user.id}/public`);
  assert.deepEqual([body.name, body.posts, body.followers], ["writer", 1, 1]);
  assert.deepEqual(Object.keys(body).sort(), ["_id", "avatar", "bio", "createdAt", "followers", "name", "posts"]);
});

test("deleting a post removes its comments, likes and notifications", async () => {
  const { writer, reader, post, comment } = await setup();
  const [kept] = await createPosts(writer.user, 1);
  await comment(reader, "x");
  for (const id of [post.id, kept.id]) {
    await call("PUT", `/posts/${id}/reactions/like`, { token: reader.token });
  }
  await call("DELETE", `/posts/${post.id}`, { token: writer.token });
  const counts = await Promise.all([Comment, Notification, Reaction, Post].map((m) => m.countDocuments()));
  assert.deepEqual(counts, [0, 0, 1, 1]);
});
