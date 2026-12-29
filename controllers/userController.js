import bcrypt from "bcrypt";
import { accountLimiter } from "../middleware/rateLimit.js";
import User from "../models/userModel.js";
import { sendLink } from "../services/emailLinks.js";
import { canSendMail } from "../services/mailer.js";
import { endSession, rotateSession, startSession } from "../services/sessions.js";

const COOKIE = "refreshToken";

const cookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/api/users",
});

/** What people may see of their own account. */
const account = ({ _id, name, email, avatar, bio, role, emailVerified }) => ({
  _id, name, email, avatar, bio, role, emailVerified,
});

const sendSession = (res, status, user, tokens) => {
  res.cookie(COOKIE, tokens.refreshToken, { ...cookieOptions(), expires: tokens.expiresAt });
  res.status(status).json({
    ...account(user),
    token: tokens.accessToken,
  });
};

export const registerUser = async (req, res) => {
  const { name, email, password } = req.valid;

  try {
    const userExists = await User.findOne({ email });
    if (userExists) {
      return res.status(400).json({ message: "User already exists" });
    }

    // A site that cannot send email must not ask for a verified address
    const user = await User.create({ name, email, password, emailVerified: !canSendMail() });
    if (!user.emailVerified) {
      // The account works without it, and the person can ask for the email again
      await sendLink(user, "verify").catch((error) => console.error(error));
    }
    sendSession(res, 201, user, await startSession(user));
  } catch (error) {
    res.status(500).json({ message: "Something went wrong" });
  }
};

// Compared when there is no account, so the answer takes as long as for a wrong password
const NOBODY = bcrypt.hash("nobody", 10);

export const loginUser = async (req, res) => {
  const { email, password } = req.valid;
  const user = await User.findOne({ email });

  const matches = await (user ? user.matchPassword(password) : bcrypt.compare(password, await NOBODY));
  if (!user || !matches) {
    return res.status(401).json({ message: "Invalid email or password" });
  }
  if (user.bannedAt) return res.status(403).json({ message: "This account is suspended" });
  await accountLimiter.resetKey(email);
  sendSession(res, 200, user, await startSession(user));
};

export const refresh = async (req, res) => {
  const session = await rotateSession(req.cookies[COOKIE]);
  if (!session) {
    res.clearCookie(COOKIE, cookieOptions());
    return res.status(401).json({ message: "Please sign in again" });
  }
  sendSession(res, 200, session.user, session.tokens);
};

export const logoutUser = async (req, res) => {
  await endSession(req.cookies[COOKIE]);
  res.clearCookie(COOKIE, cookieOptions());
  res.json({ message: "Signed out" });
};

export const getProfile = (req, res) => res.json(account(req.user));

export const updateProfile = async (req, res) => {
  const { name, avatar, bio } = req.valid;
  const user = await User.findByIdAndUpdate(req.user._id, { name, avatar, bio }, { returnDocument: "after" });
  res.json(account(user));
};
