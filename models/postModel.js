import mongoose from "mongoose";

// Block-based content schema (Medium-style)
const contentBlockSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      required: true,
      enum: ["paragraph", "heading", "image", "video", "code", "blockquote", "divider"],
    },
    data: {
      text: { type: String, default: "" },
      level: { type: Number, default: 2 }, // for headings: 2 or 3
      url: { type: String, default: "" }, // for image/video
      caption: { type: String, default: "" }, // for image/video
      language: { type: String, default: "javascript" }, // for code
      code: { type: String, default: "" }, // for code blocks
    },
  },
  { _id: false }
);

const postSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    slug: { type: String, unique: true, index: true },
    excerpt: { type: String, default: "" },
    content: [contentBlockSchema], // Block-based content
    coverImage: { type: String, default: "" },
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Category",
      default: null,
      index: true,
    },
    tags: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Tag",
      },
    ],
    status: {
      type: String,
      enum: ["draft", "published"],
      default: "draft",
      index: true,
    },
    readingTime: { type: Number, default: 1 }, // minutes
    viewCount: { type: Number, default: 0 },
    likesCount: { type: Number, default: 0 },
    commentsCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

// Generate slug from title before save
postSchema.pre("save", function (next) {
  if (!this.slug && this.title) {
    this.slug = this.title
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, "")
      .trim()
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-");
    // Append a short random suffix to avoid collisions
    this.slug += "-" + Math.random().toString(36).slice(2, 8);
  }

  // Auto-generate excerpt from content blocks
  if (!this.excerpt && this.content && this.content.length) {
    const textBlocks = this.content.filter(
      (b) => b.type === "paragraph" || b.type === "blockquote"
    );
    const plainText = textBlocks
      .map((b) => ((b.data && b.data.text) || "").replace(/<[^>]+>/g, ""))
      .join(" ");
    this.excerpt = plainText.slice(0, 180).trim();
    if (plainText.length > 180) this.excerpt += "...";
  }

  // Calculate reading time (avg 200 words/min)
  if (this.content && this.content.length) {
    const totalWords = this.content.reduce((count, block) => {
      const text = (block.data && block.data.text) || (block.data && block.data.code) || "";
      return count + text.split(/\s+/).filter(Boolean).length;
    }, 0);
    this.readingTime = Math.max(1, Math.ceil(totalWords / 200));
  }

  next();
});

// Full-text search index
postSchema.index({
  title: "text",
  excerpt: "text",
});

export default mongoose.model("Post", postSchema);
