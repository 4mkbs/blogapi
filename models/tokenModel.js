import mongoose from "mongoose";

/** A link sent by email. Only the hash is stored, so the database alone opens no account. */
const tokenSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    type: { type: String, enum: ["reset", "verify"], required: true },
    tokenHash: { type: String, required: true, unique: true },
    // MongoDB removes the document once this time has passed
    expiresAt: { type: Date, required: true, expires: 0 },
  },
  { timestamps: true }
);

tokenSchema.index({ user: 1, type: 1 });

export default mongoose.model("Token", tokenSchema);
