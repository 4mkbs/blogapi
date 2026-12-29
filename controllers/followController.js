import Follow from "../models/followModel.js";
import Notification from "../models/notificationModel.js";
import Post, { PUBLIC } from "../models/postModel.js";
import User from "../models/userModel.js";

const MAX_FOLLOWS = 1000;

export const getFollows = async (req, res) => {
  const follows = await Follow.find({ follower: req.user._id }).sort({ createdAt: -1 });
  const targets = (type) => follows.filter((f) => f.type === type).map((f) => f.target);
  res.json({ authors: targets("author"), tags: targets("tag") });
};

export const follow = async (req, res) => {
  const { type, target } = req.valid;
  const mine = { follower: req.user._id, type, target };
  if (type === "author") {
    if (target === req.user.id) return res.status(400).json({ message: "You cannot follow yourself" });
    if (!(await User.exists({ _id: target }))) return res.status(404).json({ message: "User not found" });
  }
  if ((await Follow.countDocuments({ follower: req.user._id })) >= MAX_FOLLOWS) {
    return res.status(400).json({ message: "You follow too many authors and tags" });
  }
  const isNew = await Follow.create(mine).then(
    () => true,
    (error) => {
      if (error.code !== 11000) throw error;
      return false; // already following
    }
  );
  if (isNew && type === "author") {
    // Following again and again leaves one notification
    const notice = { user: target, type: "follow", actor: req.user._id };
    await Notification.updateOne(notice, { $setOnInsert: notice }, { upsert: true });
  }
  await getFollows(req, res);
};

export const unfollow = async (req, res) => {
  const { type, target } = req.valid;
  await Follow.deleteOne({ follower: req.user._id, type, target });
  await getFollows(req, res);
};

/** What anyone may know about a person. Never the email address. */
export const getAuthor = async (req, res) => {
  const author = await User.findById(req.valid.id).select("name avatar bio createdAt");
  if (!author) return res.status(404).json({ message: "User not found" });
  const [followers, posts] = await Promise.all([
    Follow.countDocuments({ type: "author", target: author.id }),
    Post.countDocuments({ author: author._id, ...PUBLIC }),
  ]);
  res.json({ ...author.toObject(), followers, posts });
};
