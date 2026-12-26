import { randomBytes } from "node:crypto";
import mongoose from "mongoose";

// Keeps letters of every script. \p{M} covers Bangla vowel signs.
const slugify = (title) =>
  title
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s-]/gu, "")
    .trim()
    .replace(/[\s-]+/g, "-") || "post";

const postSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    slug: { type: String, unique: true, index: true },
    excerpt: { type: String },
    content: { type: String, required: true },
    coverImage: { type: String }, // URL to cover image
    category: { type: String, index: true },
    tags: [{ type: String, index: true }],
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  { timestamps: true }
);

// Generate slug & excerpt before save if missing
postSchema.pre("save", async function () {
  if (!this.slug && this.title) {
    const slug = slugify(this.title);
    const taken = await this.constructor.exists({ slug });
    this.slug = taken ? `${slug}-${randomBytes(3).toString("hex")}` : slug;
  }
  if (!this.excerpt && this.content) {
    this.excerpt = this.content
      .replace(/<[^>]+>/g, "") // strip html if any
      .slice(0, 180)
      .trim();
    if (this.content.length > 180) this.excerpt += "...";
  }
});

// Add text index for search functionality
postSchema.index({
  title: "text",
  excerpt: "text",
  content: "text",
  tags: "text",
  category: "text",
});

export default mongoose.model("Post", postSchema);
