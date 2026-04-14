import mongoose from "mongoose";

const likeSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    targetType: {
      type: String,
      required: true,
      enum: ["Post", "Comment"],
    },
    targetId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
  },
  { timestamps: true }
);

// Each user can only like a specific target once
likeSchema.index({ user: 1, targetType: 1, targetId: 1 }, { unique: true });

// Fast lookups: all likes for a target
likeSchema.index({ targetType: 1, targetId: 1 });

export default mongoose.model("Like", likeSchema);
