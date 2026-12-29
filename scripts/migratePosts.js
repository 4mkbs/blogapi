// Repairs data written by the reverted April 2026 version. It stored content as
// a list of blocks, and categories and tags as ids, which this version cannot
// read. It also left a unique index on usernames, so only one person without a
// username could register. Posts from before drafts get a publication date.
//
//   pnpm migrate:posts            shows what would change
//   pnpm migrate:posts --apply    saves a backup file, then makes the changes
//
// Safe to run again: posts that are already repaired are left alone.
import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import dotenv from "dotenv";
import mongoose from "mongoose";
import Post, { PUBLIC } from "../models/postModel.js";
import User from "../models/userModel.js";

const escapeHtml = (value) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// The client removes unsafe HTML when it shows a post
const blockToHtml = ({ type, data = {} }) => {
  const { text = "", level, url = "", caption = "", code = "" } = data;
  const note = caption && `<p><em>${caption}</em></p>`;
  switch (type) {
    case "paragraph":
      return `<p>${text}</p>`;
    case "heading":
      return level === 3 ? `<h3>${text}</h3>` : `<h2>${text}</h2>`;
    case "blockquote":
      return `<blockquote>${text}</blockquote>`;
    case "code":
      return `<pre><code>${escapeHtml(code)}</code></pre>`;
    case "image":
      return `<img src="${escapeHtml(url)}" alt="${escapeHtml(caption)}">${note}`;
    case "video":
      return `<p><a href="${escapeHtml(url)}">${caption || escapeHtml(url)}</a></p>`;
    case "divider":
      return "<br>";
    default:
      throw new Error(`Unknown content block "${type}"`);
  }
};

const isId = (value) => /^[0-9a-f]{24}$/.test(String(value));

/** Returns the changes. Saves them only with `apply`, after `backup(posts)`. */
export const migratePosts = async ({ apply = false, backup = () => {} } = {}) => {
  // The driver is used directly, because the models cannot read the old shape
  const { db } = mongoose.connection;
  const namesOf = async (collection) =>
    new Map((await db.collection(collection).find().toArray()).map((d) => [String(d._id), d.name]));
  const [categories, tags] = [await namesOf("categories"), await namesOf("tags")];

  const old = [];
  const updates = [];
  const missing = [];
  const nameOf = (names, id) => {
    if (!isId(id)) return id;
    if (!names.has(String(id))) missing.push(String(id));
    return names.get(String(id));
  };

  for (const post of await db.collection("posts").find().toArray()) {
    const set = {};
    if (Array.isArray(post.content)) set.content = post.content.map(blockToHtml).join("");
    if (isId(post.category)) set.category = nameOf(categories, post.category) ?? null;
    if (post.tags?.some(isId)) set.tags = post.tags.map((id) => nameOf(tags, id)).filter(Boolean);
    if (Object.keys(set).length === 0) continue;
    old.push(post);
    updates.push({ updateOne: { filter: { _id: post._id }, update: { $set: set } } });
  }
  // Published posts from before drafts existed are sorted by the day they were written
  const undated = { publishedAt: null, createdAt: { $type: "date" }, ...PUBLIC };
  const dated = await db.collection("posts").countDocuments(undated);

  const indexes = [];
  for (const model of [Post, User]) {
    if (!(await db.listCollections({ name: model.collection.name }).hasNext())) continue;
    const { toDrop, toCreate } = await model.diffIndexes();
    if (toDrop.length || toCreate.length) indexes.push({ model, toDrop, toCreate });
  }

  if (apply) {
    if (old.length) {
      await backup(old);
      await db.collection("posts").bulkWrite(updates);
    }
    await db.collection("posts").updateMany(undated, [{ $set: { publishedAt: "$createdAt" } }]);
    for (const { model } of indexes) await model.syncIndexes();
  }
  return {
    posts: old.map(({ title }) => title),
    missing,
    dated,
    indexesToDrop: indexes.flatMap(({ model, toDrop }) => toDrop.map((i) => `${model.modelName}.${i}`)),
    drafts: await db.collection("posts").countDocuments({ status: "draft" }),
  };
};

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  dotenv.config({ quiet: true });
  const apply = process.argv.includes("--apply");
  // Building indexes is part of the change, so it must not start by itself
  await mongoose.connect(process.env.MONGO_URI, { autoIndex: false, autoCreate: false });
  const file = `posts-backup-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
  const backup = (posts) => {
    writeFileSync(file, mongoose.mongo.BSON.EJSON.stringify(posts, null, 2), { flag: "wx" });
    console.log(`Backup saved to ${file}`);
  };
  const { posts, missing, dated, indexesToDrop, drafts } = await migratePosts({ apply, backup });
  console.log(`${apply ? "Repaired" : "Would repair"} ${posts.length} posts`);
  posts.forEach((title) => console.log(`  ${title}`));
  console.log(`Publication date ${apply ? "added" : "to add"}: ${dated} posts`);
  console.log(`Old indexes ${apply ? "removed" : "to remove"}: ${indexesToDrop.join(", ") || "none"}`);
  if (missing.length) console.log(`Names not found, left out: ${missing.join(", ")}`);
  if (drafts) console.log(`Note: ${drafts} drafts are visible to their authors only`);
  if (!apply) console.log("Nothing was changed. Add --apply to make these changes.");
  await mongoose.disconnect();
}
