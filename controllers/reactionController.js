import Post, { PUBLIC } from "../models/postModel.js";
import Reaction from "../models/reactionModel.js";
import { AUTHOR_FIELDS } from "../models/userModel.js";
import { pageOf } from "../services/pages.js";

const summary = async (post, user) => {
  const [likes, mine] = await Promise.all([
    Reaction.countDocuments({ post, type: "like" }),
    user ? Reaction.distinct("type", { post, user: user._id }) : [],
  ]);
  return { likes, liked: mine.includes("like"), bookmarked: mine.includes("bookmark") };
};

export const getReactions = async (req, res) => res.json(await summary(req.valid.id, req.user));

export const addReaction = async (req, res) => {
  const { id, type } = req.valid;
  if (!(await Post.exists({ _id: id, ...PUBLIC }))) {
    return res.status(404).json({ message: "Post not found" });
  }
  await Reaction.create({ user: req.user._id, post: id, type }).catch((error) => {
    if (error.code !== 11000) throw error; // already there
  });
  res.json(await summary(id, req.user));
};

export const removeReaction = async (req, res) => {
  const { id, type } = req.valid;
  await Reaction.deleteOne({ user: req.user._id, post: id, type });
  res.json(await summary(id, req.user));
};

/** Bookmarked posts, last saved first. Posts that are no longer public are left out. */
export const getBookmarks = async (req, res) => {
  const { items, pagination } = await pageOf(Reaction, { user: req.user._id, type: "bookmark" }, {
    page: req.valid.page,
    limit: req.valid.limit,
    build: (find) =>
      find.sort({ createdAt: -1, _id: -1 }).populate({
        path: "post",
        match: PUBLIC,
        populate: { path: "author", select: AUTHOR_FIELDS },
      }),
  });
  res.json({ posts: items.map((item) => item.post).filter(Boolean), pagination });
};
