import { accountLimiter } from "../middleware/rateLimit.js";
import User from "../models/userModel.js";
import { sendLink, useLink } from "../services/emailLinks.js";
import { canSendMail } from "../services/mailer.js";
import { removeUser } from "../services/remove.js";
import { endSessions } from "../services/sessions.js";

const NO_MAIL = "This site cannot send email yet. Please use the contact page";
const BAD_LINK = "This link has expired or was already used. Please ask for a new one";

export const forgotPassword = async (req, res) => {
  if (!canSendMail()) return res.status(503).json({ message: NO_MAIL });
  const user = await User.findOne({ email: req.valid.email });
  // An error here would also tell that the account exists
  if (user) await sendLink(user, "reset").catch((error) => console.error(error));
  // The same answer for everyone, so it does not tell who has an account
  res.json({ message: "If the address has an account, an email is on its way" });
};

export const resetPassword = async (req, res) => {
  const user = await User.findById(await useLink(req.valid.token, "reset"));
  if (!user) return res.status(400).json({ message: BAD_LINK });
  // Opening the link also proves that the address is theirs
  user.set({ password: req.valid.password, emailVerified: true });
  await user.save();
  await endSessions(user._id);
  await accountLimiter.resetKey(user.email);
  res.json({ message: "Password changed. Please sign in" });
};

export const verifyEmail = async (req, res) => {
  const id = await useLink(req.valid.token, "verify");
  const user = id && (await User.findByIdAndUpdate(id, { emailVerified: true }));
  if (!user) return res.status(400).json({ message: BAD_LINK });
  res.json({ message: "Email verified" });
};

export const resendVerification = async (req, res) => {
  if (!canSendMail()) return res.status(503).json({ message: NO_MAIL });
  if (!req.user.emailVerified) await sendLink(req.user, "verify");
  res.json({ message: "An email is on its way" });
};

const confirmPassword = async (req, password) => {
  const user = await User.findById(req.user._id);
  return (await user.matchPassword(password)) ? user : null;
};

export const changePassword = async (req, res) => {
  const user = await confirmPassword(req, req.valid.currentPassword);
  if (!user) return res.status(400).json({ message: "Your current password is not right" });
  user.password = req.valid.password;
  await user.save();
  await endSessions(user._id, req.user.$locals.sessionId);
  res.json({ message: "Password changed. Other devices are signed out" });
};

export const deleteAccount = async (req, res) => {
  const user = await confirmPassword(req, req.valid.password);
  if (!user) return res.status(400).json({ message: "Your password is not right" });
  if (user.role === "admin" && (await User.countDocuments({ role: "admin" })) === 1) {
    return res.status(400).json({ message: "Make another person an admin first" });
  }
  await removeUser(user._id);
  res.json({ message: "Account deleted" });
};
