import assert from "node:assert/strict";
import { test } from "node:test";
import jwt from "jsonwebtoken";
import { startSession } from "../services/sessions.js";
import { ORIGIN, call, createUser, useApi } from "./support/api.js";

useApi("auth");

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
