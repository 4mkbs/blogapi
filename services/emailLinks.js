import { createHash, randomBytes } from "node:crypto";
import Token from "../models/tokenModel.js";
import { sendMail } from "./mailer.js";

const LIFE_MS = 60 * 60 * 1000;
const PAUSE_MS = 60 * 1000;

const MAILS = {
  reset: {
    path: "/reset-password",
    subject: "mkbs.media: নতুন পাসওয়ার্ড",
    text: "নতুন পাসওয়ার্ড দিতে এই লিংকে যান। আপনি না চেয়ে থাকলে এই ইমেইল উপেক্ষা করুন।",
  },
  verify: {
    path: "/verify-email",
    subject: "mkbs.media: ইমেইল নিশ্চিত করুন",
    text: "আপনার ইমেইল ঠিকানা নিশ্চিত করতে এই লিংকে যান।",
  },
};

const hash = (value) => createHash("sha256").update(value).digest("hex");

const siteUrl = () => (process.env.CLIENT_URL || "https://mkbsblog.vercel.app").replace(/\/$/, "");

/** Emails a link that works once, for an hour. At most one email a minute per person. */
export const sendLink = async (user, type) => {
  const recent = { user: user._id, type, createdAt: { $gt: new Date(Date.now() - PAUSE_MS) } };
  if (await Token.exists(recent)) return;
  const secret = randomBytes(32).toString("hex");
  await Token.deleteMany({ user: user._id, type });
  await Token.create({
    user: user._id,
    type,
    tokenHash: hash(secret),
    expiresAt: new Date(Date.now() + LIFE_MS),
  });
  const { path, subject, text } = MAILS[type];
  // After "#", so the secret does not reach server logs or other sites
  const link = `${siteUrl()}${path}#${secret}`;
  await sendMail({ to: user.email, subject, text: `${text}\n\n${link}\n\nলিংকটি ১ ঘণ্টা কাজ করবে।` });
};

/** The id of the person the link was for, or null. A link works once. */
export const useLink = async (secret, type) => {
  const token = await Token.findOneAndDelete({
    tokenHash: hash(secret),
    type,
    expiresAt: { $gt: new Date() },
  });
  return token && token.user;
};
