import assert from "node:assert/strict";
import { test } from "node:test";
import Post from "../models/postModel.js";
import View from "../models/viewModel.js";
import { address, call, createPosts, createUser, useApi } from "./support/api.js";

useApi("reading");

test("a series lists one author's public posts in reading order", async () => {
  const { user } = await createUser();
  const other = await createUser("other");
  const series = "শেখা";
  const post = (title, day, more) => ({
    title, content: "x", series, author: user, publishedAt: new Date(`2026-01-0${day}`), ...more,
  });
  const [second] = await Post.create([
    post("Two", 2),
    post("One", 1),
    post("Hidden", 3, { status: "hidden" }),
    post("Theirs", 1, { author: other.user }),
    post("Alone", 1, { series: undefined }),
  ]);
  const titles = async (id) => (await call("GET", `/posts/${id}/series`)).body.map((p) => p.title);
  assert.deepEqual(await titles(second.id), ["One", "Two"]);
  assert.deepEqual(await titles((await Post.findOne({ title: "Alone" })).id), []);
});

test("stats count other people's views, likes and comments on my posts only", async () => {
  const [writer, reader] = [await createUser("writer"), await createUser("reader")];
  const [post, quiet] = await createPosts(writer.user, 2);
  const [theirs] = await createPosts(reader.user, 1);
  const view = (id, token) => call("POST", `/posts/${id}/view`, { token });
  await Promise.all([view(post.id), view(post.id), view(post.id, reader.token), view(post.id, writer.token), view(theirs.id)]);
  await View.create({ post: post._id, day: "2020-01-01", count: 5 });
  await call("PUT", `/posts/${post.id}/reactions/like`, { token: reader.token });
  await call("PUT", `/posts/${post.id}/reactions/bookmark`, { token: reader.token });
  await call("POST", `/posts/${post.id}/comments`, { token: reader.token, body: { text: "x" } });

  const { body } = await call("GET", "/posts/stats", { token: writer.token });
  const numbers = Object.fromEntries(body.posts.map((p) => [p._id, [p.views, p.likes, p.comments]]));
  assert.deepEqual(numbers, { [post.id]: [8, 1, 1], [quiet.id]: [0, 0, 0] });
  assert.equal(body.daily.length, 30);
  assert.equal(body.daily.at(-1).views, 3);
  assert.equal(body.daily.reduce((sum, d) => sum + d.views, 0), 3);
  assert.equal((await call("GET", "/posts/stats")).status, 401);
  assert.equal((await view("a".repeat(24))).status, 404);
});

test("the feed for readers is valid XML text", async () => {
  const { user } = await createUser();
  await Post.create({ title: "A & <B> \u0001", content: "x", author: user });
  const res = await fetch(`${address.root}/rss.xml`);
  const xml = await res.text();
  assert.match(res.headers.get("content-type"), /application\/rss\+xml/);
  assert.ok(xml.includes("<title>A &amp; &lt;B&gt; </title>"));
  assert.ok(xml.includes("<dc:creator>writer</dc:creator>") && !xml.includes("@example.com"));
});
