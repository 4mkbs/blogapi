import mongoose from "mongoose";

const followSchema = new mongoose.Schema(
  {
    follower: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    type: { type: String, enum: ["author", "tag"], required: true },
    // A user id or the name of a tag
    target: { type: String, required: true },
  },
  { timestamps: true }
);

followSchema.index({ follower: 1, type: 1, target: 1 }, { unique: true });
followSchema.index({ type: 1, target: 1 });

export default mongoose.model("Follow", followSchema);
