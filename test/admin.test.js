import assert from "node:assert/strict";
import { test } from "node:test";
import Post from "../models/postModel.js";
import { call, createPosts, createUser, useApi } from "./support/api.js";

useApi("admin");

const staff = async (role) => {
  const person = await createUser(role);
  await person.user.updateOne({ role });
  return person;
};

test("each role can do exactly its own part", async () => {
  const { user, token } = await createUser();
  const [editor, admin] = [await staff("editor"), await staff("admin")];
  const [post] = await createPosts(user, 1);
  const id = "a".repeat(24);
  const statuses = async (method, path, body) => [
    (await call(method, path, { body })).status,
    ...(await Promise.all([token, editor.token, admin.token].map((t) => call(method, path, { token: t, body }))))
      .map((r) => r.status),
  ];
  for (const [method, path, body, forEditor, forAdmin] of [
    ["GET", "/admin/reports", undefined, 200, 200],
    ["POST", `/admin/reports/${id}/resolve`, undefined, 404, 404],
    ["GET", "/admin/posts", undefined, 200, 200],
    ["PATCH", `/admin/posts/${post.id}`, { hidden: false }, 200, 200],
    ["DELETE", `/admin/comments/${id}`, undefined, 404, 404],
    ["GET", "/admin/categories", undefined, 200, 200],
    ["DELETE", `/admin/categories/${id}`, undefined, 404, 404],
    ["GET", "/admin/users", undefined, 403, 200],
    ["PATCH", `/admin/users/${user.id}`, { role: "user" }, 403, 200],
    ["GET", "/messages", undefined, 403, 200],
  ]) {
    assert.deepEqual(await statuses(method, path, body), [401, 403, forEditor, forAdmin], `${method} ${path}`);
  }
});

test("moderators hide posts and see no drafts", async () => {
  const { user } = await createUser();
  const { token } = await staff("editor");
  const [post] = await createPosts(user, 1);
  const draft = await Post.create({ title: "Private", status: "draft", author: user });
  const list = async (query = "") =>
    (await call("GET", `/admin/posts${query}`, { token })).body.posts.map((p) => p.title);
  const hide = (id, hidden) => call("PATCH", `/admin/posts/${id}`, { token, body: { hidden } });
  assert.deepEqual(await list(), ["Post 0"]);
  assert.equal((await hide(post.id, true)).body.status, "hidden");
  assert.equal((await call("GET", `/posts/${post.id}`)).status, 404);
  assert.deepEqual([await list("?status=hidden"), await list("?search=nothing")], [["Post 0"], []]);
  await hide(post.id, false);
  assert.equal((await call("GET", `/posts/${post.id}`)).status, 200);
  assert.equal((await hide(draft.id, false)).status, 404);
  assert.equal((await Post.findById(draft.id)).status, "draft");
});

test("reports reach moderators once per person, and close together", async () => {
  const { user, token } = await createUser();
  const other = await createUser("other");
  const editor = await staff("editor");
  const [post] = await createPosts(user, 1);
  const { body: comment } = await call("POST", `/posts/${post.id}/comments`, { token, body: { text: "rude" } });
  const report = (who, body) => call("POST", "/reports", { token: who, body });
  const about = { type: "Post", target: post.id, reason: "spam", note: "look" };
  assert.equal((await report(undefined, about)).status, 401);
  assert.equal((await report(token, { ...about, reason: "boring" })).status, 400);
  assert.equal((await report(token, { ...about, type: "User" })).status, 400);
  assert.equal((await report(token, { ...about, target: "a".repeat(24) })).status, 404);
  for (const who of [token, token, other.token]) assert.equal((await report(who, about)).status, 201);
  await report(other.token, { type: "Comment", target: comment._id, reason: "abuse" });

  const open = async () => (await call("GET", "/admin/reports", { token: editor.token })).body.reports;
  const reports = await open();
  assert.equal(reports.length, 3);
  assert.deepEqual([reports[0].target.text, reports[0].target.post.title], ["rude", "Post 0"]);
  assert.ok(!JSON.stringify(reports).includes("@example.com"));
  await call("POST", `/admin/reports/${reports[1]._id}/resolve`, { token: editor.token });
  assert.equal((await open()).length, 1);
  await call("DELETE", `/admin/comments/${comment._id}`, { token: editor.token });
  assert.equal((await open()).length, 0);
});

test("a banned person is out at once and cannot come back until allowed", async () => {
  const { user, token, cookie } = await createUser();
  const admin = await staff("admin");
  const update = (id, body) => call("PATCH", `/admin/users/${id}`, { token: admin.token, body });
  const signIn = () =>
    call("POST", "/users/login", { body: { email: "writer@example.com", password: "password123" } });
  assert.equal((await update(user.id, { banned: true })).status, 200);
  assert.equal((await call("GET", "/users/profile", { token })).status, 401);
  const refresh = await call("POST", "/users/refresh", { cookie, origin: "http://localhost:5173" });
  assert.equal(refresh.status, 401);
  assert.equal((await signIn()).status, 403);
  await update(user.id, { banned: false });
  assert.equal((await signIn()).status, 200);

  const promoted = await update(user.id, { role: "editor" });
  assert.deepEqual([promoted.body.role, promoted.body.password], ["editor", undefined]);
  assert.equal((await update(user.id, { role: "owner" })).status, 400);
  assert.equal((await update(admin.user.id, { role: "user" })).status, 400);
  const found = await call("GET", "/admin/users?search=WRITER@", { token: admin.token });
  assert.deepEqual(found.body.users.map((u) => u.name), ["writer"]);
});

test("authors choose from the category list once there is one", async () => {
  const { user, token } = await createUser();
  const editor = await staff("editor");
  const manage = (method, path, name) =>
    call(method, `/admin/categories${path}`, { token: editor.token, body: name && { name } });
  const write = (category) => call("POST", "/posts", { token, body: { title: "T", content: "x", category } });
  assert.equal((await write("যা খুশি")).status, 201);
  const { body } = await manage("POST", "", "ইতিহাস");
  assert.deepEqual(body.unlisted, [{ name: "যা খুশি", count: 1 }]);
  assert.equal((await manage("POST", "", "ইতিহাস")).status, 400);
  assert.deepEqual([(await write("অন্য")).status, (await write("")).status], [400, 201]);
  const post = (await write("ইতিহাস")).body;

  const { _id } = body.categories[0];
  await manage("PUT", `/${_id}`, "ইতিহাস ও ঐতিহ্য");
  assert.equal((await Post.findById(post._id)).category, "ইতিহাস ও ঐতিহ্য");
  await manage("POST", "", "বই");
  assert.equal((await manage("PUT", `/${_id}`, "বই")).status, 400);
  await manage("DELETE", `/${_id}`);
  assert.deepEqual((await call("GET", "/posts/categories/list")).body, ["বই"]);
  // A post can keep a category that is gone, but no other post can take it
  const edit = (category) => call("PUT", `/posts/${post._id}`, { token, body: { title: "New", category } });
  assert.equal((await edit("ইতিহাস ও ঐতিহ্য")).status, 200);
  assert.equal((await edit("ইতিহাস")).status, 400);
  assert.equal(String(user._id), post.author);
});
