import assert from "node:assert/strict";
import { test } from "node:test";
import mongoose from "mongoose";
import Post from "../models/postModel.js";
import User from "../models/userModel.js";
import { migratePosts } from "../scripts/migratePosts.js";
import { address, useApi } from "./support/api.js";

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
  await migratePosts({ apply: true, backup: (posts) => saved.push(...posts) });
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
