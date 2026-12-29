import mongoose from "mongoose";

/** Who uploaded which picture, so that nobody can remove a picture of someone else. */
const uploadSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    url: { type: String, required: true },
  },
  { timestamps: true }
);

export default mongoose.model("Upload", uploadSchema);
