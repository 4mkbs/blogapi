// Makes a registered person an admin: messages, users, categories and moderation.
//   pnpm make:admin person@example.com
import dotenv from "dotenv";
import mongoose from "mongoose";
import User from "../models/userModel.js";

dotenv.config({ quiet: true });
const email = process.argv[2];
if (!email) {
  console.error("Usage: pnpm make:admin <email>");
  process.exit(1);
}
await mongoose.connect(process.env.MONGO_URI, { autoIndex: false, autoCreate: false });
const user = await User.findOneAndUpdate({ email }, { role: "admin" });
await mongoose.disconnect();
if (!user) {
  console.error("Nobody is registered with that email. Register on the site first.");
  process.exit(1);
}
console.log(`${user.name} is now an admin`);
