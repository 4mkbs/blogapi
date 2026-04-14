import User from "../models/userModel.js";
import Post from "../models/postModel.js";
import jwt from "jsonwebtoken";

const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: "30d" });
};

// POST /api/users/register
export const registerUser = async (req, res) => {
  const { name, email, password, username } = req.body;

  try {
    const userExists = await User.findOne({ email });
    if (userExists) {
      return res.status(400).json({ message: "User already exists" });
    }

    // Generate unique username
    let finalUsername = username;
    if (!finalUsername) {
      finalUsername = name
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, "")
        .trim()
        .replace(/\s+/g, "-")
        .slice(0, 25);
    }

    // Ensure username is unique
    let existing = await User.findOne({ username: finalUsername });
    let suffix = 1;
    const baseUsername = finalUsername;
    while (existing) {
      finalUsername = `${baseUsername}-${suffix}`;
      existing = await User.findOne({ username: finalUsername });
      suffix++;
    }

    const user = await User.create({
      name,
      email,
      password,
      username: finalUsername,
    });

    res.status(201).json({
      _id: user._id,
      name: user.name,
      username: user.username,
      email: user.email,
      avatar: user.avatar,
      bio: user.bio,
      token: generateToken(user._id),
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// POST /api/users/login
export const loginUser = async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email });

  if (user && (await user.matchPassword(password))) {
    res.json({
      _id: user._id,
      name: user.name,
      username: user.username,
      email: user.email,
      avatar: user.avatar,
      bio: user.bio,
      followersCount: user.followersCount,
      followingCount: user.followingCount,
      token: generateToken(user._id),
    });
  } else {
    res.status(401).json({ message: "Invalid email or password" });
  }
};

// GET /api/users/profile — get own profile
export const getProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select("-password");
    if (!user) return res.status(404).json({ message: "User not found" });
    res.json(user);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// PUT /api/users/profile — update own profile
export const updateProfile = async (req, res) => {
  try {
    const { name, avatar, bio, about, website, social } = req.body;
    const updates = {};
    if (name !== undefined) updates.name = name;
    if (avatar !== undefined) updates.avatar = avatar;
    if (bio !== undefined) updates.bio = bio;
    if (about !== undefined) updates.about = about;
    if (website !== undefined) updates.website = website;
    if (social !== undefined) updates.social = social;

    const user = await User.findByIdAndUpdate(req.user._id, updates, {
      new: true,
      runValidators: true,
    }).select("-password");

    if (!user) return res.status(404).json({ message: "User not found" });
    res.json(user);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// GET /api/users/:username — public profile
export const getPublicProfile = async (req, res) => {
  try {
    const user = await User.findOne({ username: req.params.username }).select(
      "-password -email"
    );
    if (!user) return res.status(404).json({ message: "User not found" });

    // Count published posts
    const postCount = await Post.countDocuments({
      author: user._id,
      status: "published",
    });

    res.json({
      ...user.toJSON(),
      postCount,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
