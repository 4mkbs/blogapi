import assert from "node:assert/strict";
import { test } from "node:test";
import mongoose from "mongoose";
import Post from "../models/postModel.js";
import User from "../models/userModel.js";
import { migratePosts } from "../scripts/migratePosts.js";
import { address, call, createUser, useApi } from "./support/api.js";

useApi("migrate");

test("the April data is repaired once, and only with apply", async () => {
  const { db } = mongoose.connection;
  const id = () => new mongoose.Types.ObjectId();
  const [category, tag, unknownTag, author] = [id(), id(), id(), id()];
  await db.collection("categories").insertOne({ _id: category, name: "Technology" });
  await db.collection("tags").insertOne({ _id: tag, name: "python" });
  await db.collection("users").createIndex({ username: 1 }, { unique: true });
  await User.create({ name: "First", email: "first@example.com", password: "password123" });
  const old = {
    title: "Old post",
    slug: "old-post",
    author,
    category,
    tags: [tag, unknownTag],
    content: [
      { type: "heading", data: { text: "Start", level: 2 } },
      { type: "paragraph", data: { text: "Some <b>bold</b> text" } },
      { type: "code", data: { code: "if (a < b) {\n}" } },
      { type: "divider", data: {} },
    ],
  };
  const { insertedId } = await db.collection("posts").insertOne(old);
  const plain = await Post.create({ title: "New post", content: "x", category: "প্রযুক্তি", tags: ["a"], author });
  const raw = (_id) => db.collection("posts").findOne({ _id });
  const before = [await raw(insertedId), await raw(plain._id)];

  const preview = await migratePosts();
  assert.deepEqual(preview.posts, ["Old post"]);
  assert.deepEqual(preview.missing, [String(unknownTag)]);
  assert.deepEqual(preview.indexesToDrop, ["User.username_1"]);
  assert.deepEqual([await raw(insertedId), await raw(plain._id)], before);

  const saved = [];
  // If the backup fails, nothing may change
  await assert.rejects(migratePosts({ apply: true, backup: () => Promise.reject(new Error("disk")) }));
  assert.deepEqual(await raw(insertedId), before[0]);
  await migratePosts({ apply: true, backup: ({ posts }) => saved.push(...posts) });
  assert.deepEqual(saved, [before[0]]);

  const res = await fetch(`${address.api}/posts/slug/old-post`);
  const post = await res.json();
  assert.equal(post.category, "Technology");
  assert.deepEqual(post.tags, ["python"]);
  assert.equal(
    post.content,
    "<h2>Start</h2><p>Some <b>bold</b> text</p><pre><code>if (a &lt; b) {\n}</code></pre><br>"
  );
  assert.deepEqual(await raw(plain._id), before[1]);
  await User.create({ name: "Second", email: "second@example.com", password: "password123" });

  const again = await migratePosts({ apply: true, backup: () => assert.fail("nothing to back up") });
  assert.deepEqual([again.posts, again.indexesToDrop], [[], []]);
});

test("April comments, follows and likes work in this version", async () => {
  const { db } = mongoose.connection;
  const [a, b, c] = await Promise.all(["a", "b", "c"].map((name) => createUser(name)));
  const post = await Post.create({ title: "Post", content: "x", author: a.user });
  const at = (minute) => new Date(Date.UTC(2026, 3, 14, 10, minute));
  const comment = (author, content, minute, parentComment = null) => ({
    _id: new mongoose.Types.ObjectId(), post: post._id, author: author.user._id, content, parentComment, likesCount: 0, createdAt: at(minute),
  });
  const first = comment(b, "first", 1);
  const reply = comment(a, "reply", 2, first._id);
  const deep = comment(c, "deep", 3, reply._id);
  await db.collection("comments").insertMany([first, reply, deep]);
  await db.collection("follows").createIndex({ follower: 1, following: 1 }, { unique: true });
  await db.collection("categories").createIndex({ slug: 1 }, { unique: true });
  await db.collection("follows").dropIndex("follower_1_type_1_target_1");
  await db.collection("follows").insertMany(
    [a, c].map((person) => ({ follower: b.user._id, following: person.user._id, createdAt: at(1) }))
  );
  await db.collection("likes").insertMany([
    { user: b.user._id, targetType: "Post", targetId: post._id, createdAt: at(1) },
    { user: b.user._id, targetType: "Comment", targetId: reply._id, createdAt: at(1) },
  ]);

  const preview = await migratePosts();
  assert.deepEqual([preview.comments, preview.follows, preview.likes], [3, 2, 1]);
  assert.equal((await db.collection("comments").findOne({ _id: first._id })).text, undefined);
  let saved;
  await migratePosts({ apply: true, backup: (changed) => (saved = changed) });
  assert.deepEqual(saved.comments, [first, reply, deep]);

  const { body } = await call("GET", `/posts/${post.id}/comments`);
  assert.deepEqual(body.comments.map((x) => [x.text, x.replies.map((r) => r.text)]), [["first", ["reply", "deep"]]]);
  const follows = await call("GET", "/follows", { token: b.token });
  assert.deepEqual(new Set(follows.body.authors), new Set([a.user.id, c.user.id]));
  // The old unique indexes would refuse the second of each
  for (const tag of ["one", "two"]) {
    assert.equal((await call("PUT", `/follows/tag/${tag}`, { token: b.token })).status, 200);
    await db.collection("categories").insertOne({ name: tag });
  }
  const like = `/posts/${post.id}/reactions/like`;
  assert.equal((await call("DELETE", like, { token: b.token })).body.likes, 0);
  const again = await migratePosts({ apply: true, backup: () => assert.fail("nothing to back up") });
  assert.deepEqual([again.comments, again.follows, again.likes, again.indexesToDrop], [0, 0, 0, []]);
  assert.equal((await call("GET", `/posts/${post.id}/reactions`)).body.likes, 0);
});
