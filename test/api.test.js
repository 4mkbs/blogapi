import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import createApp from "../config/createApp.js";
import Post from "../models/postModel.js";
import Session from "../models/sessionModel.js";
import User from "../models/userModel.js";
import { startSession } from "../services/sessions.js";

process.env.JWT_SECRET = "test-secret";
const ORIGIN = "http://localhost:5173";
const DB_URL = process.env.MONGODB_TEST_URI || "mongodb://127.0.0.1:27017";

let server;
let url;

before(async () => {
  // Fixed name, so a test can never drop the real database
  await mongoose.connect(DB_URL, { dbName: "blogapi_test" });
  await Post.init();
  server = createApp().listen(0);
  url = `http://127.0.0.1:${server.address().port}/api`;
});

after(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  server.close();
});

beforeEach(async () => {
  await Promise.all([Post.deleteMany({}), User.deleteMany({}), Session.deleteMany({})]);
});

const call = async (method, path, { body, token, cookie, origin } = {}) => {
  const res = await fetch(url + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token && { Authorization: `Bearer ${token}` }),
      ...(cookie && { Cookie: cookie }),
      ...(origin && { Origin: origin }),
    },
    body: body && JSON.stringify(body),
  });
  const setCookie = res.headers.get("set-cookie") || "";
  return { status: res.status, body: await res.json(), setCookie };
};

const createUser = async (name = "writer") => {
  const user = await User.create({ name, email: `${name}@example.com`, password: "password123" });
  const { accessToken, refreshToken } = await startSession(user);
  return { user, token: accessToken, cookie: `refreshToken=${refreshToken}` };
};

const createPosts = (author, count) =>
  Post.create(
    Array.from({ length: count }, (_, i) => ({ title: `Post ${i}`, content: "text", author })),
    { ordered: true }
  );

test("register validates input, and login works", async () => {
  const good = { name: "Sakib", email: "sakib@example.com", password: "password123" };
  for (const bad of [{ email: "nope" }, { password: "short" }, { name: "  " }]) {
    const res = await call("POST", "/users/register", { body: { ...good, ...bad } });
    assert.equal(res.status, 400);
    assert.equal(res.body.errors[0].field, Object.keys(bad)[0]);
  }
  assert.equal((await call("POST", "/users/register", { body: good })).status, 201);
  const login = await call("POST", "/users/login", { body: good });
  assert.equal(login.status, 200);
  assert.ok(login.body.token);
});

test("login rejects a query object in place of an email", async () => {
  await createUser();
  const res = await call("POST", "/users/login", {
    body: { email: { $ne: null }, password: "password123" },
  });
  assert.equal(res.status, 400);
});

test("a deleted user's token stops working", async () => {
  const { user, token } = await createUser();
  await user.deleteOne();
  assert.equal((await call("GET", "/users/profile", { token })).status, 401);
});

test("the profile form can send empty optional fields", async () => {
  const { token } = await createUser();
  const res = await call("PUT", "/users/profile", {
    token,
    body: { name: "New", avatar: "", bio: "" },
  });
  assert.equal(res.status, 200);
  assert.equal(res.body.name, "New");
});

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

const refresh = (cookie, origin = ORIGIN) => call("POST", "/users/refresh", { cookie, origin });
const cookieFrom = (res) => res.setCookie.split(";")[0];

test("the refresh token is only in an httpOnly cookie", async () => {
  await createUser();
  const res = await call("POST", "/users/login", {
    body: { email: "writer@example.com", password: "password123" },
  });
  assert.match(res.setCookie, /^refreshToken=.+; Path=\/api\/users;.*HttpOnly; SameSite=Lax/);
  assert.ok(!JSON.stringify(res.body).includes(cookieFrom(res).split("=")[1]));
  assert.equal(res.body.password, undefined);
  assert.equal((await call("GET", "/users/profile", { token: res.body.token })).status, 200);
});

test("a refresh token works once, and reuse ends the session", async () => {
  const { cookie } = await createUser();
  const first = await refresh(cookie);
  assert.equal(first.status, 200);
  assert.equal(first.body.name, "writer");
  assert.equal((await call("GET", "/users/profile", { token: first.body.token })).status, 200);

  assert.equal((await refresh(cookie)).status, 401);
  assert.equal((await refresh(cookieFrom(first))).status, 401);
  assert.equal((await call("GET", "/users/profile", { token: first.body.token })).status, 401);
});

test("only one of several simultaneous refreshes succeeds", async () => {
  const { cookie } = await createUser();
  const results = await Promise.all([1, 2, 3, 4].map(() => refresh(cookie)));
  assert.equal(results.filter((r) => r.status === 200).length, 1);
});

test("signing out ends this session and no other", async () => {
  const { user, token, cookie } = await createUser();
  const other = await startSession(user);
  assert.equal((await call("POST", "/users/logout", { cookie, origin: ORIGIN })).status, 200);
  assert.equal((await call("GET", "/users/profile", { token })).status, 401);
  assert.equal((await refresh(cookie)).status, 401);
  assert.equal((await call("GET", "/users/profile", { token: other.accessToken })).status, 200);
});

test("cookie routes reject other origins without using up the token", async () => {
  const { cookie } = await createUser();
  for (const origin of ["https://evil.example", null]) {
    assert.equal((await refresh(cookie, origin)).status, 403);
    assert.equal((await call("POST", "/users/logout", { cookie, origin })).status, 403);
  }
  const login = await call("POST", "/users/login", {
    origin: "https://evil.example",
    body: { email: "writer@example.com", password: "password123" },
  });
  assert.equal(login.status, 403);
  assert.equal((await refresh(cookie)).status, 200);
});

test("refresh tokens and old 30-day tokens do not work as access tokens", async () => {
  const { user, cookie } = await createUser();
  const old = jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: "30d" });
  for (const token of [cookie.split("=")[1], old]) {
    assert.equal((await call("GET", "/users/profile", { token })).status, 401);
  }
  assert.equal((await refresh(undefined)).status, 401);
});
