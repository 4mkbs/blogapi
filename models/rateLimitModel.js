import mongoose from "mongoose";

const rateLimitSchema = new mongoose.Schema({
  _id: String,
  hits: { type: Number, required: true },
  // MongoDB removes the document once this time has passed
  resetAt: { type: Date, required: true, expires: 0 },
});

export default mongoose.model("RateLimit", rateLimitSchema);
