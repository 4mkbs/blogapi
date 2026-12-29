import assert from "node:assert/strict";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { sign } from "../services/storage/cloudinary.js";
import { address, call, createUser, useApi } from "./support/api.js";

useApi("media");

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64"
);

before(async () => {
  process.env.UPLOAD_DIR = await mkdtemp(path.join(tmpdir(), "blog-media-"));
});
after(() => rm(process.env.UPLOAD_DIR, { recursive: true }));

const upload = async (body, { token, type = "image/png" } = {}) => {
  const res = await fetch(`${address.api}/media`, {
    method: "POST",
    headers: { "Content-Type": type, ...(token && { Authorization: `Bearer ${token}` }) },
    body,
  });
  return { status: res.status, body: await res.json() };
};

test("a signed-in person can upload a picture and use it", async () => {
  const { token } = await createUser();
  assert.equal((await upload(PNG)).status, 401);
  const { status, body } = await upload(PNG, { token });
  assert.equal(status, 201);
  const file = await fetch(address.root + new URL(body.url).pathname);
  assert.equal(file.headers.get("content-type"), "image/png");
  assert.deepEqual(Buffer.from(await file.arrayBuffer()), PNG);
  const post = await call("POST", "/posts", {
    token,
    body: { title: "With picture", content: "x", coverImage: body.url },
  });
  assert.equal(post.status, 201);
});

test("files that are not pictures or are too large are refused", async () => {
  const { token } = await createUser();
  const count = (await readdir(process.env.UPLOAD_DIR)).length;
  assert.equal((await upload("<script>alert(1)</script>", { token })).status, 400);
  assert.equal((await upload("<svg/>", { token, type: "image/svg+xml" })).status, 400);
  assert.equal((await upload(PNG, { token, type: "text/html" })).status, 400);
  assert.equal((await upload("", { token })).status, 400);
  const large = Buffer.concat([PNG, Buffer.alloc(4 * 1024 * 1024)]);
  assert.equal((await upload(large, { token })).status, 413);
  assert.equal((await readdir(process.env.UPLOAD_DIR)).length, count);
});

test("Cloudinary signatures match the example in its documentation", () => {
  const params = {
    timestamp: 1315060510,
    public_id: "sample_image",
    eager: "w_400,h_300,c_pad|w_260,h_200,c_crop",
  };
  assert.equal(sign(params, "abcd"), "bfd09f95f331f558cbd1320e67aa8d488770583e");
});
