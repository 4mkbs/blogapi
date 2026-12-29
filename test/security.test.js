import assert from "node:assert/strict";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import User from "../models/userModel.js";
import { plainText } from "../services/text.js";
import { address, call, createPosts, createUser, useApi } from "./support/api.js";

useApi("security");

before(async () => {
  process.env.UPLOAD_DIR = await mkdtemp(path.join(tmpdir(), "blog-security-"));
});
after(() => rm(process.env.UPLOAD_DIR, { recursive: true }));

const PNG = Buffer.from("\x89PNG\r\n\x1a\n", "latin1");
const upload = async (token) => {
  const res = await fetch(`${address.api}/media`, {
    method: "POST",
    headers: { "Content-Type": "image/png", Authorization: `Bearer ${token}` },
    body: PNG,
  });
  return { status: res.status, url: (await res.json()).url };
};
const files = async () => (await readdir(process.env.UPLOAD_DIR)).length;
const post = (token, body) => call("POST", "/posts", { token, body: { title: "t", content: "c", ...body } });

test("a post full of unfinished tags does not hold up the server", () => {
  const start = performance.now();
  plainText("<a".repeat(50000));
  assert.ok(performance.now() - start < 1000);
  assert.equal(plainText('<p class="x">a &lt; b</p><br/>c'), "a < b c");
});

test("answers carry safe headers and do not name the software", async () => {
  const { headers } = await fetch(`${address.api}/posts`);
  assert.equal(headers.get("x-powered-by"), null);
  assert.equal(headers.get("x-content-type-options"), "nosniff");
  assert.match(headers.get("content-security-policy"), /frame-ancestors 'none'/);
});

test("one account cannot be guessed from many addresses", async () => {
  const { user } = await createUser();
  const login = (i, password = "wrong-password") =>
    fetch(`${address.api}/users/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Forwarded-For": `10.0.0.${i}` },
      body: JSON.stringify({ email: user.email, password }),
    }).then((res) => res.status);
  for (let i = 0; i < 49; i++) assert.equal(await login(i), 401);
  assert.equal(await login(60, "password123"), 200); // starts the count again
  for (let i = 0; i < 50; i++) assert.equal(await login(100 + i), 401);
  assert.equal(await login(200), 429);
});

test("capital letters do not make a second account", async () => {
  await createUser("same");
  const body = { name: "x", email: "SAME@Example.com", password: "password123" };
  assert.equal((await call("POST", "/users/register", { body })).status, 400);
  assert.equal((await call("POST", "/users/login", { body })).status, 200);
});

test("a person can make 50 posts a day", async () => {
  const [one, other] = [await createUser("one"), await createUser("other")];
  const made = await Promise.all(Array.from({ length: 52 }, () => post(one.token, { status: "draft" })));
  assert.equal(made.filter(({ status }) => status === 201).length, 50);
  assert.equal(made.filter(({ status }) => status === 429).length, 2);
  assert.equal((await post(other.token)).status, 201);
});

test("without a page the list has at most 50 posts", async () => {
  const { user } = await createUser();
  await createPosts(user._id, 55);
  assert.equal((await call("GET", "/posts")).body.length, 50);
});

test("only a confirmed account can upload", async () => {
  const { user, token } = await createUser();
  await User.updateOne({ _id: user._id }, { emailVerified: false });
  assert.equal((await upload(token)).status, 403);
});

test("pictures go with the post or account, unless they are used elsewhere or belong to someone else", async () => {
  const [mine, thief] = [await createUser("mine"), await createUser("thief")];
  const start = await files();
  const [cover, inside, shared, unused] = await Promise.all([1, 2, 3, 4].map(() => upload(mine.token)));
  const content = `<img src="${inside.url}"><img src="${shared.url}">`;
  const first = (await post(mine.token, { content, coverImage: cover.url })).body;
  await post(mine.token, { coverImage: shared.url });
  assert.ok(unused.url);

  const stolen = (await post(thief.token, { content, coverImage: unused.url })).body;
  await call("DELETE", `/posts/${stolen._id}`, { token: thief.token });
  assert.equal(await files(), start + 4);

  await call("DELETE", `/posts/${first._id}`, { token: mine.token });
  assert.equal(await files(), start + 2);
  await call("DELETE", "/users/me", { token: mine.token, body: { password: "password123" } });
  assert.equal(await files(), start);
});

test("a request with very many tags is refused at once", async () => {
  const { token } = await createUser();
  const start = performance.now();
  assert.equal((await post(token, { tags: Array(150000).fill("x") })).status, 400);
  assert.equal((await post(token, { tags: { a: "x" } })).status, 400);
  assert.ok(performance.now() - start < 2000);
});

test("a character that MongoDB cannot search for is refused", async () => {
  assert.equal((await call("GET", "/posts?search=%00")).status, 400);
});

test("a notification does not tell the title of a post that became a draft", async () => {
  const [author, reader] = [await createUser("author"), await createUser("reader")];
  const { _id } = (await post(author.token, { title: "Old" })).body;
  const comment = (await call("POST", `/posts/${_id}/comments`, { token: reader.token, body: { text: "q" } })).body;
  await call("POST", `/posts/${_id}/comments`, { token: author.token, body: { text: "a", parent: comment._id } });
  await call("PUT", `/posts/${_id}`, { token: author.token, body: { title: "Private", status: "draft" } });
  const { notifications } = (await call("GET", "/notifications", { token: reader.token })).body;
  assert.equal(notifications.length, 1);
  assert.equal(notifications[0].post, null);
});
