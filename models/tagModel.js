import mongoose from "mongoose";

const tagSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, unique: true, lowercase: true },
    slug: { type: String, unique: true, lowercase: true, index: true },
    postCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

// Auto-generate slug from name
tagSchema.pre("validate", function (next) {
  if (this.isModified("name") || !this.slug) {
    this.slug = this.name
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, "")
      .trim()
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-");
  }
  next();
});

export default mongoose.model("Tag", tagSchema);
