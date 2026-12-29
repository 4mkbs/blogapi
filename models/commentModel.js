import mongoose from "mongoose";

const { ObjectId } = mongoose.Schema.Types;

const commentSchema = new mongoose.Schema(
  {
    post: { type: ObjectId, ref: "Post", required: true },
    author: { type: ObjectId, ref: "User", required: true },
    // Replies are one level deep: a reply always points to a top-level comment
    parent: { type: ObjectId, ref: "Comment", default: null },
    text: { type: String, required: [function () { return !this.deletedAt; }, "Comment is required"] },
    editedAt: { type: Date },
    // A deleted comment stays, without its text, while it has replies
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

commentSchema.index({ post: 1, parent: 1, createdAt: -1 });
commentSchema.index({ parent: 1, createdAt: 1 });
commentSchema.index({ author: 1 });

export default mongoose.model("Comment", commentSchema);
