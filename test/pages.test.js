import assert from "node:assert/strict";
import { createServer } from "node:http";
import { test } from "node:test";
import Post from "../models/postModel.js";
import { address, call, createUser, useApi } from "./support/api.js";

useApi("pages");

test("post pages carry safe preview tags, and the sitemap lists posts", async (t) => {
  const page = "<html><head><title>mkbs.media</title></head><body>app</body></html>";
  const client = createServer((req, res) => res.end(page)).listen(0);
  process.env.CLIENT_URL = `http://127.0.0.1:${client.address().port}`;
  t.after(() => {
    delete process.env.CLIENT_URL;
    client.close();
  });
  const { user } = await createUser();
  const post = await Post.create({
    title: 'বাংলা $& "</title><script>x</script>',
    content: "Hello",
    coverImage: "https://example.com/a.jpg?a=1&b=2",
    author: user._id,
  });
  const { root } = address;
  const res = await fetch(`${root}/pages/post/${encodeURIComponent(post.slug)}`);
  const html = await res.text();
  assert.equal(res.status, 200);
  assert.match(html, /<title>বাংলা \$&amp; &quot;&lt;\/title&gt;/);
  assert.ok(!html.includes("<script>"));
  assert.match(html, /og:image" content="https:\/\/example.com\/a.jpg\?a=1&amp;b=2"/);
  assert.match(html, /<body>app<\/body>/);

  const missing = await fetch(`${root}/pages/post/nothing`);
  assert.equal(missing.status, 404);
  assert.equal(await missing.text(), page);

  const sitemap = await (await fetch(`${root}/sitemap.xml`)).text();
  assert.ok(sitemap.includes(`/post/${encodeURIComponent(post.slug)}</loc>`));
});

test("unknown addresses and broken JSON get a JSON answer", async () => {
  assert.equal((await call("GET", "/nothing")).status, 404);
  const res = await fetch(`${address.api}/users/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{",
  });
  assert.equal(res.status, 400);
  assert.deepEqual(await res.json(), { message: "Invalid request" });
});
