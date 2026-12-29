import assert from "node:assert/strict";
import { createServer } from "node:http";
import { test } from "node:test";
import Post from "../models/postModel.js";
import { migratePosts } from "../scripts/migratePosts.js";
import { address, call, createUser, useApi } from "./support/api.js";

useApi("drafts");

const text = { content: "secret words", category: "Secret", tags: ["secret"] };

test("drafts and hidden posts are not public anywhere", async (t) => {
  const client = createServer((req, res) => res.end("<head></head>")).listen(0);
  process.env.CLIENT_URL = `http://127.0.0.1:${client.address().port}`;
  t.after(() => {
    delete process.env.CLIENT_URL;
    client.close();
  });
  const { user, token } = await createUser();
  const other = await createUser("other");
  const open = await Post.create({ ...text, category: "Open", title: "Open", author: user });
  for (const status of ["draft", "hidden"]) {
    const post = await Post.create({ ...text, title: "Secret", status, author: user });
    const all = [open.id];
    const ids = async (path) => {
      const { body } = await call("GET", path, { token });
      return (body.posts ?? body).map((p) => p._id);
    };
    for (const query of ["", "?page=1", "?search=secret", "?search=ecre", "?tag=secret", `?author=${user.id}`]) {
      assert.deepEqual(await ids(`/posts${query}`), all, `${status} ${query}`);
    }
    assert.deepEqual(await ids("/posts?category=Secret"), []);
    assert.deepEqual(await ids(`/posts/${open.id}/related`), []);
    assert.deepEqual((await call("GET", "/posts/categories")).body, [{ name: "Open", count: 1 }]);
    for (const path of [`/posts/${post.id}`, `/posts/slug/${post.slug}`, `/posts/${post.id}/related`]) {
      assert.equal((await call("GET", path, { token })).status, 404, `${status} ${path}`);
    }
    const page = await fetch(`${address.root}/pages/post/${post.slug}`);
    assert.equal(page.status, 404);
    assert.ok(!(await page.text()).includes("Secret"));
    const sitemap = await (await fetch(`${address.root}/sitemap.xml`)).text();
    assert.ok(sitemap.includes(open.slug) && !sitemap.includes(post.slug));

    const rss = await (await fetch(`${address.root}/rss.xml`)).text();
    assert.ok(rss.includes(open.slug) && !rss.includes("Secret"));

    assert.equal((await call("GET", `/posts/mine/${post.id}`, { token })).body.content, text.content);
    assert.equal((await call("GET", `/posts/mine/${post.id}`, { token: other.token })).status, 404);
    await post.deleteOne();
  }
});

test("a draft can be incomplete, and gets its address when published", async () => {
  const { token } = await createUser();
  const save = (id, body) => call("PUT", `/posts/${id}`, { token, body });
  const drafts = await Promise.all(
    [1, 2].map(() => call("POST", "/posts", { token, body: { status: "draft" } }))
  );
  assert.deepEqual(drafts.map((d) => d.status), [201, 201]);
  const id = drafts[0].body._id;
  assert.equal(drafts[0].body.publishedAt, undefined);

  await save(id, { title: "First idea" });
  const early = await save(id, { status: "published" });
  assert.deepEqual([early.status, early.body.message], [400, "Content is required"]);

  const live = await save(id, {
    title: "আসল শিরোনাম",
    content: "<p>One &amp; two</p><p>three</p>",
    status: "published",
  });
  assert.equal(live.body.slug, "আসল-শিরোনাম");
  assert.equal(live.body.excerpt, "One & two three");
  assert.ok(live.body.publishedAt);
  assert.equal((await save(id, { title: "" })).status, 400);

  const again = await save(id, { status: "draft" });
  assert.equal((await call("GET", `/posts/${id}`)).status, 404);
  assert.equal(again.body.slug, live.body.slug);
  const back = await save(id, { title: "New title", status: "published" });
  assert.deepEqual([back.body.slug, back.body.publishedAt], [live.body.slug, live.body.publishedAt]);
});

test("my posts lists only my own, by status", async () => {
  const { user, token } = await createUser();
  const other = await createUser("other");
  await Post.create([
    { title: "Mine", content: "x", author: user },
    { title: "Draft", status: "draft", author: user },
    { title: "Hidden", content: "x", status: "hidden", author: user },
    { title: "Theirs", content: "x", author: other.user },
  ]);
  const titles = async (status) =>
    (await call("GET", `/posts/mine?status=${status}`, { token })).body.posts.map((p) => p.title).sort();
  assert.deepEqual(await titles("all"), ["Draft", "Hidden", "Mine"]);
  assert.deepEqual(await titles("draft"), ["Draft"]);
  assert.deepEqual(await titles("published"), ["Mine"]);
  assert.equal((await call("GET", "/posts/mine")).status, 401);
});

test("an author cannot show a post that a moderator has hidden", async () => {
  const { user, token } = await createUser();
  const post = await Post.create({ title: "Bad", content: "x", status: "hidden", author: user });
  for (const status of ["draft", "published"]) {
    const res = await call("PUT", `/posts/${post.id}`, { token, body: { title: "Better", status } });
    assert.deepEqual([res.body.title, res.body.status], ["Better", "hidden"]);
  }
  const chosen = await call("POST", "/posts", { token, body: { title: "a", content: "b", status: "hidden" } });
  assert.equal(chosen.status, 400);
});

test("a long Bangla post can be saved", async () => {
  const { token } = await createUser();
  const body = { title: "দীর্ঘ", content: "ক".repeat(100_000) };
  assert.equal((await call("POST", "/posts", { token, body })).status, 201);
  body.content += "ক";
  assert.equal((await call("POST", "/posts", { token, body })).status, 400);
});

test("posts from before drafts stay public and get a publication date", async () => {
  const { user } = await createUser();
  const old = { title: "Old", slug: "old", content: "x", author: user._id, createdAt: new Date("2025-01-01") };
  const { insertedId } = await Post.collection.insertOne(old);
  await Post.create({ title: "New", content: "x", author: user });
  const titles = async () => (await call("GET", "/posts")).body.map((p) => p.title);
  assert.deepEqual(await titles(), ["New", "Old"]);

  assert.equal((await migratePosts()).dated, 1);
  assert.equal((await Post.collection.findOne({ _id: insertedId })).publishedAt, undefined);
  await migratePosts({ apply: true });
  assert.deepEqual((await Post.collection.findOne({ _id: insertedId })).publishedAt, old.createdAt);
  assert.equal((await migratePosts()).dated, 0);
});
