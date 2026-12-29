import mongoose from "mongoose";

const { ObjectId } = mongoose.Schema.Types;

export const REACTIONS = ["like", "bookmark"];

const reactionSchema = new mongoose.Schema(
  {
    user: { type: ObjectId, ref: "User", required: true },
    post: { type: ObjectId, ref: "Post", required: true },
    type: { type: String, enum: REACTIONS, required: true },
  },
  { timestamps: true }
);

// A double click cannot count twice
reactionSchema.index({ user: 1, type: 1, post: 1 }, { unique: true });
reactionSchema.index({ post: 1, type: 1 });

export default mongoose.model("Reaction", reactionSchema);
