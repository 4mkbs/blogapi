import mongoose from "mongoose";

const { ObjectId } = mongoose.Schema.Types;

export const REASONS = ["spam", "abuse", "false", "copied", "other"];

const reportSchema = new mongoose.Schema(
  {
    reporter: { type: ObjectId, ref: "User", required: true },
    type: { type: String, enum: ["Post", "Comment"], required: true },
    target: { type: ObjectId, refPath: "type", required: true },
    reason: { type: String, enum: REASONS, required: true },
    note: { type: String },
    resolvedAt: { type: Date, default: null },
    resolvedBy: { type: ObjectId, ref: "User" },
  },
  { timestamps: true }
);

reportSchema.index({ reporter: 1, target: 1 }, { unique: true });
reportSchema.index({ resolvedAt: 1, createdAt: -1 });
reportSchema.index({ target: 1 });

export default mongoose.model("Report", reportSchema);
