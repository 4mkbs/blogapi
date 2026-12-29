import mongoose from "mongoose";
import bcrypt from "bcrypt";

/** What visitors may see of a post's author. */
export const AUTHOR_FIELDS = "name avatar";

/** Each role can do everything the ones before it can. */
export const ROLES = ["user", "editor", "admin"];

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    avatar: { type: String, default: null },
    bio: { type: String, default: null },
    // The first admin is made with `pnpm make:admin`. Later ones in the admin panel.
    role: { type: String, enum: ROLES, default: "user" },
    // People from before verification existed count as verified
    emailVerified: { type: Boolean, default: true },
    bannedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

userSchema.pre("save", async function (next) {
  if (!this.isModified("password")) return next();
  this.password = await bcrypt.hash(this.password, 10);
  next();
});

userSchema.methods.matchPassword = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

export default mongoose.model("User", userSchema);
