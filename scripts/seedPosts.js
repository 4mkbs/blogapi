// Adds the demo posts to the database in MONGO_URI. Safe to run again: posts
// whose slug already exists are left alone, and nothing is deleted.
// Run with: pnpm seed:posts
import { randomUUID } from "node:crypto";
import dotenv from "dotenv";
import mongoose from "mongoose";
import Category from "../models/categoryModel.js";
import Post from "../models/postModel.js";
import User from "../models/userModel.js";
import { demoPosts } from "./demoPosts.js";

dotenv.config();
await mongoose.connect(process.env.MONGO_URI);

let added = 0;
for (const { _id, author, ...post } of demoPosts) {
  if (await Post.exists({ slug: post.slug })) continue;

  const user =
    (await User.findOne({ email: author.email })) ??
    // Nobody needs to sign in as a demo author, so the password is random
    (await User.create({ name: author.name, email: author.email, password: randomUUID() }));
  await Post.create({ ...post, author: user._id });
  added += 1;
}

// Only for a new site: a list that an admin has made is left alone
if (!(await Category.exists({}))) {
  await Category.insertMany([...new Set(demoPosts.map((p) => p.category))].map((name) => ({ name })));
}

console.log(`Added ${added} of ${demoPosts.length} demo posts`);
await mongoose.disconnect();
