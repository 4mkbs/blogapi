import User from "../models/userModel.js";
import { endSession, rotateSession, startSession } from "../services/sessions.js";

const COOKIE = "refreshToken";

const cookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/api/users",
});

const sendSession = (res, status, user, tokens) => {
  res.cookie(COOKIE, tokens.refreshToken, { ...cookieOptions(), expires: tokens.expiresAt });
  res.status(status).json({
    _id: user._id,
    name: user.name,
    email: user.email,
    avatar: user.avatar,
    bio: user.bio,
    isAdmin: user.isAdmin,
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

    const user = await User.create({ name, email, password });
    sendSession(res, 201, user, await startSession(user));
  } catch (error) {
    res.status(500).json({ message: "Something went wrong" });
  }
};

export const loginUser = async (req, res) => {
  const { email, password } = req.valid;
  const user = await User.findOne({ email });

  if (!user || !(await user.matchPassword(password))) {
    return res.status(401).json({ message: "Invalid email or password" });
  }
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

export const getProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select("-password");
    if (!user) return res.status(404).json({ message: "User not found" });
    res.json(user);
  } catch (error) {
    res.status(500).json({ message: "Something went wrong" });
  }
};

export const updateProfile = async (req, res) => {
  try {
    const { name, avatar, bio } = req.valid;
    const user = await User.findByIdAndUpdate(
      req.user._id,
      { name, avatar, bio },
      { new: true, runValidators: true }
    ).select("-password");
    if (!user) return res.status(404).json({ message: "User not found" });
    res.json(user);
  } catch (error) {
    res.status(500).json({ message: "Something went wrong" });
  }
};
