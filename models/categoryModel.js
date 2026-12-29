import mongoose from "mongoose";

// The categories that authors can choose from. Posts store the name.
const categorySchema = new mongoose.Schema(
  { name: { type: String, required: true, unique: true, trim: true, maxlength: 50 } },
  { timestamps: true }
);

export default mongoose.model("Category", categorySchema);
