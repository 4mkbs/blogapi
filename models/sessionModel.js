import mongoose from "mongoose";

/**
 * One document per login. Only the hash of the newest refresh token's id is
 * stored, so rotating is one atomic compare-and-set, and any older token of the
 * same login is recognised as reuse.
 */
const sessionSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    tokenHash: { type: String, required: true },
    // MongoDB removes the document once this time has passed
    expiresAt: { type: Date, required: true, expires: 0 },
    revokedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export default mongoose.model("Session", sessionSchema);
