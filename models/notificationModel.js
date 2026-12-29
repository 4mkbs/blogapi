import mongoose from "mongoose";

const { ObjectId } = mongoose.Schema.Types;
const KEEP_DAYS = 90;

const notificationSchema = new mongoose.Schema({
  user: { type: ObjectId, ref: "User", required: true },
  type: { type: String, enum: ["comment", "reply", "follow"], required: true },
  actor: { type: ObjectId, ref: "User", required: true },
  post: { type: ObjectId, ref: "Post" },
  comment: { type: ObjectId, ref: "Comment" },
  readAt: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now, expires: KEEP_DAYS * 24 * 60 * 60 },
});

notificationSchema.index({ user: 1, createdAt: -1 });
notificationSchema.index({ comment: 1 });

export default mongoose.model("Notification", notificationSchema);
