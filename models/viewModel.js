import mongoose from "mongoose";

/** How often a post was opened on one day. */
const viewSchema = new mongoose.Schema({
  post: { type: mongoose.Schema.Types.ObjectId, ref: "Post", required: true },
  day: { type: String, required: true }, // YYYY-MM-DD in Dhaka
  count: { type: Number, default: 0 },
});

viewSchema.index({ post: 1, day: 1 }, { unique: true });

export default mongoose.model("View", viewSchema);
