import assert from "node:assert/strict";
import { test } from "node:test";
import express from "express";
import mongoose from "mongoose";
import { waitForDB } from "../config/db.js";

test("the server recovers when the database could not be reached at first", async (t) => {
  const server = express()
    .use(waitForDB)
    .get("/", (req, res) => res.send("ok"))
    .listen(0);
  t.after(async () => {
    server.close();
    await mongoose.disconnect();
    delete process.env.MONGO_URI;
  });
  const get = () => fetch(`http://127.0.0.1:${server.address().port}/`);

  process.env.MONGO_URI = "mongodb://127.0.0.1:1/x?serverSelectionTimeoutMS=200";
  assert.equal((await get()).status, 503);
  const base = process.env.MONGODB_TEST_URI || "mongodb://127.0.0.1:27017";
  process.env.MONGO_URI = `${base}/blogapi_test_db`;
  const answers = await Promise.all([get(), get(), get()]);
  assert.deepEqual(answers.map((answer) => answer.status), [200, 200, 200]);
});
