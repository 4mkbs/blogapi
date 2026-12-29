import Category from "../models/categoryModel.js";
import Comment from "../models/commentModel.js";
import Post from "../models/postModel.js";
import User, { AUTHOR_FIELDS } from "../models/userModel.js";
import { pageOf } from "../services/pages.js";
import { removeComment } from "../services/remove.js";
import { endSessions } from "../services/sessions.js";
import { matching } from "../services/text.js";

const PAGE_SIZE = 20;
const USER_FIELDS = "name email avatar role emailVerified bannedAt createdAt";

/** Published and hidden posts. Drafts stay private, also from moderators. */
export const getPosts = async (req, res) => {
  const { page, search, status } = req.valid;
  const filter = { status: status === "hidden" ? "hidden" : { $ne: "draft" } };
  if (search) filter.title = matching(search);
  const { items, pagination } = await pageOf(Post, filter, {
    page,
    limit: PAGE_SIZE,
    build: (find) =>
      find
        .select("title slug status publishedAt category author")
        .sort({ publishedAt: -1, _id: -1 })
        .populate("author", AUTHOR_FIELDS),
  });
  res.json({ posts: items, pagination });
};

export const setPostHidden = async (req, res) => {
  const { id, hidden } = req.valid;
  const post = await Post.findOneAndUpdate(
    { _id: id, status: { $ne: "draft" } },
    { status: hidden ? "hidden" : "published" },
    { returnDocument: "after", timestamps: false }
  ).select("title slug status");
  if (!post) return res.status(404).json({ message: "Post not found" });
  res.json(post);
};

export const deleteComment = async (req, res) => {
  const comment = await Comment.findOne({ _id: req.valid.id, deletedAt: null });
  if (!comment) return res.status(404).json({ message: "Comment not found" });
  await removeComment(comment);
  res.json({ message: "Comment deleted" });
};

export const getUsers = async (req, res) => {
  const { page, search } = req.valid;
  const filter = search ? { $or: [{ name: matching(search) }, { email: matching(search) }] } : {};
  const { items, pagination } = await pageOf(User, filter, {
    page,
    limit: PAGE_SIZE,
    build: (find) => find.select(USER_FIELDS).sort({ createdAt: -1, _id: -1 }),
  });
  res.json({ users: items, pagination });
};

export const updateUser = async (req, res) => {
  const { id, role, banned } = req.valid;
  // So that a site always keeps an admin
  if (id === req.user.id) return res.status(400).json({ message: "You cannot change your own account here" });
  const user = await User.findById(id).select(USER_FIELDS);
  if (!user) return res.status(404).json({ message: "User not found" });
  if (role) user.role = role;
  if (banned !== undefined) user.bannedAt = banned ? (user.bannedAt ?? new Date()) : null;
  await user.save();
  if (user.bannedAt) await endSessions(user._id);
  res.json(user);
};

const listCategories = async () => {
  const [listed, used] = await Promise.all([
    Category.find().sort({ createdAt: 1, _id: 1 }),
    Post.aggregate([
      { $match: { status: { $ne: "draft" }, category: { $nin: [null, ""] } } },
      { $group: { _id: "$category", count: { $sum: 1 } } },
      { $sort: { count: -1, _id: 1 } },
    ]),
  ]);
  const counts = new Map(used.map(({ _id, count }) => [_id, count]));
  const names = new Set(listed.map(({ name }) => name));
  return {
    categories: listed.map(({ _id, name }) => ({ _id, name, count: counts.get(name) ?? 0 })),
    // Used by posts, but no longer something an author can choose
    unlisted: used.filter(({ _id }) => !names.has(_id)).map(({ _id, count }) => ({ name: _id, count })),
  };
};

export const getCategories = async (req, res) => res.json(await listCategories());

/** For the editor: only the names. */
export const getCategoryNames = async (req, res) =>
  res.json((await Category.find().sort({ createdAt: 1, _id: 1 })).map(({ name }) => name));

const TAKEN = { message: "This category already exists" };

export const addCategory = async (req, res) => {
  if (await Category.exists({ name: req.valid.name })) return res.status(400).json(TAKEN);
  await Category.create({ name: req.valid.name });
  res.status(201).json(await listCategories());
};

/** Also renames it on every post that uses it. */
export const renameCategory = async (req, res) => {
  const { id, name } = req.valid;
  if (await Category.exists({ name, _id: { $ne: id } })) return res.status(400).json(TAKEN);
  const old = await Category.findByIdAndUpdate(id, { name });
  if (!old) return res.status(404).json({ message: "Category not found" });
  await Post.updateMany({ category: old.name }, { category: name }, { timestamps: false });
  res.json(await listCategories());
};

/** Posts keep the name, but authors can no longer choose it. */
export const deleteCategory = async (req, res) => {
  if (!(await Category.findByIdAndDelete(req.valid.id))) {
    return res.status(404).json({ message: "Category not found" });
  }
  res.json(await listCategories());
};
