import assert from "node:assert/strict";
import { test } from "node:test";
import mongoose from "mongoose";
import Post from "../models/postModel.js";
import { call, createPosts, createUser, useApi } from "./support/api.js";

useApi("posts");

test("a new post ignores fields the client may not set", async () => {
  const { user, token } = await createUser();
  const res = await call("POST", "/posts", {
    token,
    body: {
      title: "Hello, World!",
      content: "text",
      excerpt: "",
      category: "",
      coverImage: "",
      author: new mongoose.Types.ObjectId(),
      slug: "chosen",
      createdAt: "2000-01-01",
    },
  });
  assert.equal(res.status, 201);
  assert.equal(res.body.author, user.id);
  assert.equal(res.body.slug, "hello-world");
  assert.ok(!res.body.createdAt.startsWith("2000"));
});

test("posts reject missing titles, unsafe URLs and bad tags", async () => {
  const { token } = await createUser();
  const good = { title: "Title", content: "text" };
  for (const bad of [
    { title: "" },
    { coverImage: "javascript:alert(1)" },
    { tags: "not-a-list" },
    { tags: [{ $gt: "" }] },
  ]) {
    const res = await call("POST", "/posts", { token, body: { ...good, ...bad } });
    assert.equal(res.status, 400, JSON.stringify(bad));
  }
  const res = await call("POST", "/posts", { token, body: { ...good, tags: ["node"] } });
  assert.deepEqual(res.body.tags, ["node"]);
});

test("Bangla titles get readable, unique slugs", async () => {
  const { token } = await createUser();
  const body = { title: "আমার প্রথম পোস্ট!", content: "লেখা" };
  const first = await call("POST", "/posts", { token, body });
  const second = await call("POST", "/posts", { token, body });
  assert.equal(first.body.slug, "আমার-প্রথম-পোস্ট");
  assert.equal(second.status, 201);
  assert.match(second.body.slug, /^আমার-প্রথম-পোস্ট-[0-9a-f]{6}$/);
  const found = await call("GET", `/posts/slug/${encodeURIComponent(first.body.slug)}`);
  assert.equal(found.body._id, first.body._id);
});

test("posts with the same title can be published at the same moment", async () => {
  const { token } = await createUser();
  const body = { title: "Same", content: "x" };
  const results = await Promise.all(Array.from({ length: 6 }, () => call("POST", "/posts", { token, body })));
  assert.deepEqual(new Set(results.map((r) => r.status)), new Set([201]));
  assert.equal(new Set(results.map((r) => r.body.slug)).size, 6);
});

test("only the author can change or delete a post", async () => {
  const owner = await createUser("owner");
  const other = await createUser("other");
  const [post] = await createPosts(owner.user, 1);
  const path = `/posts/${post.id}`;
  const body = { title: "Changed" };
  assert.equal((await call("PUT", path, { body })).status, 401);
  assert.equal((await call("PUT", path, { body, token: other.token })).status, 403);
  assert.equal((await call("DELETE", path, { token: other.token })).status, 403);
  const updated = await call("PUT", path, { body, token: owner.token });
  assert.equal(updated.body.title, "Changed");
  assert.equal(updated.body.content, "text");
  assert.equal((await call("DELETE", path, { token: owner.token })).status, 200);
});

test("pages cover every post once, and no page keeps the old array", async () => {
  const { user } = await createUser();
  await createPosts(user, 7);
  const pages = await Promise.all(
    [1, 2, 3].map((page) => call("GET", `/posts?page=${page}&limit=3`))
  );
  const ids = pages.flatMap((p) => p.body.posts.map((post) => post._id));
  assert.equal(new Set(ids).size, 7);
  assert.deepEqual(pages[2].body.pagination, {
    page: 3, limit: 3, total: 7, totalPages: 3, hasNext: false,
  });
  assert.equal((await call("GET", "/posts")).body.length, 7);
  assert.equal((await call("GET", "/posts?page=0")).status, 400);
  assert.equal((await call("GET", "/posts?page=1&limit=1000")).status, 400);
});

test("filters combine, and search finds words and parts of words", async () => {
  const { user } = await createUser();
  await Post.create([
    { title: "Learning Linux", content: "x", category: "Tech", tags: ["os"], author: user },
    { title: "Linux history", content: "x", category: "History", tags: ["os"], author: user },
    { title: "Price (USD)", content: "x", category: "Tech", tags: [], author: user },
  ]);
  const titles = async (query) =>
    (await call("GET", `/posts?${query}`)).body.map((p) => p.title).sort();
  assert.deepEqual(await titles("search=linux"), ["Learning Linux", "Linux history"]);
  assert.deepEqual(await titles("search=linux&category=Tech"), ["Learning Linux"]);
  assert.deepEqual(await titles("search=learn&tag=os"), ["Learning Linux"]);
  assert.deepEqual(await titles("search=ric"), ["Price (USD)"]);
  assert.deepEqual(await titles("search=(U"), ["Price (USD)"]);
});

test("public responses do not reveal author emails", async () => {
  const { user } = await createUser();
  await createPosts(user, 1);
  const { body } = await call("GET", "/posts");
  assert.equal(body[0].author.name, "writer");
  assert.equal(body[0].author.email, undefined);
});

test("categories are listed with counts, without empty ones", async () => {
  const { user } = await createUser();
  const categories = ["প্রযুক্তি", "প্রযুক্তি", "ইতিহাস", "", undefined];
  await Post.create(
    categories.map((category, i) => ({ title: `P${i}`, content: "x", category, author: user }))
  );
  assert.deepEqual((await call("GET", "/posts/categories")).body, [
    { name: "প্রযুক্তি", count: 2 },
    { name: "ইতিহাস", count: 1 },
  ]);
});
