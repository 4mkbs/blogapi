import { after, before, beforeEach } from "node:test";
import bcrypt from "bcrypt";
import mongoose from "mongoose";
import createApp from "../../config/createApp.js";
import Post from "../../models/postModel.js";
import User from "../../models/userModel.js";
import { startSession } from "../../services/sessions.js";

process.env.JWT_SECRET = "test-secret";
export const ORIGIN = "http://localhost:5173";
const DB_URL = process.env.MONGODB_TEST_URI || "mongodb://127.0.0.1:27017";

const PASSWORD = bcrypt.hash("password123", 10);

/** Filled in before the first test: the API's address, without and with /api. */
export const address = {};

/** Starts the API with an empty database of its own, so test files can run together. */
export const useApi = (name) => {
  let server;

  before(async () => {
    // Fixed names, so a test can never drop the real database
    await mongoose.connect(DB_URL, { dbName: `blogapi_test_${name}` });
    await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
    server = createApp().listen(0);
    address.root = `http://127.0.0.1:${server.address().port}`;
    address.api = `${address.root}/api`;
  });

  after(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
    server.close();
  });

  beforeEach(() =>
    Promise.all(Object.values(mongoose.models).map((model) => model.deleteMany({})))
  );
};

export const call = async (method, path, { body, token, cookie, origin } = {}) => {
  const res = await fetch(address.api + path, {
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

export const createUser = async (name = "writer") => {
  // insertMany skips the hashing hook, which is slow on purpose
  const [user] = await User.insertMany([{ name, email: `${name}@example.com`, password: await PASSWORD }]);
  const { accessToken, refreshToken } = await startSession(user);
  return { user, token: accessToken, cookie: `refreshToken=${refreshToken}` };
};

export const createPosts = (author, count) =>
  Post.create(
    Array.from({ length: count }, (_, i) => ({ title: `Post ${i}`, content: "text", author })),
    { ordered: true }
  );
