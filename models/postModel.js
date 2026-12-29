import { randomBytes } from "node:crypto";
import mongoose from "mongoose";
import { plainText } from "../services/text.js";

const EXCERPT_LENGTH = 180;

/** Every query that visitors can see must use this. Posts from before drafts have no status. */
export const PUBLIC = { status: { $nin: ["draft", "hidden"] } };

// Keeps letters of every script. \p{M} covers Bangla vowel signs.
const slugify = (title) =>
  title
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s-]/gu, "")
    .trim()
    .replace(/[\s-]+/g, "-") || "post";

function isNotDraft() {
  return this.status !== "draft";
}

const postSchema = new mongoose.Schema(
  {
    title: { type: String, required: [isNotDraft, "Title is required"], trim: true },
    slug: { type: String, unique: true, index: true },
    excerpt: { type: String },
    content: { type: String, required: [isNotDraft, "Content is required"] },
    coverImage: { type: String }, // URL to cover image
    category: { type: String, index: true },
    tags: [{ type: String, index: true }],
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    // Posts by one author with the same series name belong together, oldest first
    series: { type: String },
    // A moderator can hide a post. Only its author still sees it.
    status: { type: String, enum: ["draft", "published", "hidden"], default: "published" },
    // When it was first published. Going back to a draft keeps it.
    publishedAt: { type: Date },
  },
  { timestamps: true }
);

postSchema.pre("save", async function () {
  if (this.status === "draft") {
    // Slugs are unique, so a draft needs one before its title is final
    this.slug ??= `draft-${randomBytes(12).toString("hex")}`;
    return;
  }
  if (!this.publishedAt) {
    // The first publication gives a draft its real address. It never changes again.
    if (!this.isNew && this.isModified("status")) this.slug = undefined;
    this.publishedAt = (this.isNew || !this.isModified("status")) && this.createdAt
      ? this.createdAt
      : new Date();
  }
  if (!this.slug) {
    const slug = slugify(this.title);
    const taken = await this.constructor.exists({ slug });
    this.slug = taken ? `${slug}-${randomBytes(3).toString("hex")}` : slug;
  }
  if (!this.excerpt) {
    const text = plainText(this.content);
    this.excerpt = text.slice(0, EXCERPT_LENGTH).trim() + (text.length > EXCERPT_LENGTH ? "..." : "");
  }
});

// The public list, and an author's own list
postSchema.index({ publishedAt: -1, _id: -1 });
postSchema.index({ author: 1, series: 1, publishedAt: 1 });
postSchema.index({ author: 1, updatedAt: -1 });

// Add text index for search functionality
postSchema.index({
  title: "text",
  excerpt: "text",
  content: "text",
  tags: "text",
  category: "text",
});

export default mongoose.model("Post", postSchema);
