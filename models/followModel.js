import mongoose from "mongoose";

const followSchema = new mongoose.Schema(
  {
    follower: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    following: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  { timestamps: true }
);

// Each user can only follow another user once
followSchema.index({ follower: 1, following: 1 }, { unique: true });

// Fast lookups
followSchema.index({ follower: 1 });
followSchema.index({ following: 1 });

export default mongoose.model("Follow", followSchema);
