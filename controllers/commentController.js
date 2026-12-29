import Comment from "../models/commentModel.js";
import Notification from "../models/notificationModel.js";
import Post, { PUBLIC } from "../models/postModel.js";
import { AUTHOR_FIELDS } from "../models/userModel.js";
import { pageOf } from "../services/pages.js";
import { removeComment } from "../services/remove.js";

const PAGE_SIZE = 20;

const publicPost = (_id) => Post.findOne({ _id, ...PUBLIC }).select("author");

// A deleted comment keeps its place, but not its author or text
const show = ({ _id, author, text, parent, createdAt, editedAt, deletedAt }) =>
  deletedAt
    ? { _id, parent, createdAt, deleted: true }
    : { _id, author, text, parent, createdAt, editedAt };

/** Newest comments first, each with its replies, oldest first. */
export const getComments = async (req, res) => {
  const { id, page } = req.valid;
  if (!(await publicPost(id))) return res.status(404).json({ message: "Post not found" });
  const [{ items, pagination }, total] = await Promise.all([
    pageOf(Comment, { post: id, parent: null }, {
      page,
      limit: PAGE_SIZE,
      build: (find) => find.sort({ createdAt: -1, _id: -1 }).populate("author", AUTHOR_FIELDS),
    }),
    Comment.countDocuments({ post: id, deletedAt: null }),
  ]);
  const replies = await Comment.find({ parent: { $in: items.map((c) => c._id) } })
    .sort({ createdAt: 1, _id: 1 })
    .populate("author", AUTHOR_FIELDS);
  res.json({
    comments: items.map((comment) => ({
      ...show(comment),
      replies: replies.filter((reply) => reply.parent.equals(comment._id)).map(show),
    })),
    total,
    pagination,
  });
};

export const createComment = async (req, res) => {
  const { id, text, parent: parentId } = req.valid;
  const post = await publicPost(id);
  if (!post) return res.status(404).json({ message: "Post not found" });
  const answered = parentId && (await Comment.findOne({ _id: parentId, post: id, deletedAt: null }));
  if (parentId && !answered) return res.status(404).json({ message: "Comment not found" });

  const comment = await Comment.create({
    post: id,
    author: req.user._id,
    text,
    parent: answered ? (answered.parent ?? answered._id) : null,
  });
  // The person who is answered hears of a reply, and the post's author of any comment
  const notify = new Map([[String(post.author), "comment"]]);
  if (answered) notify.set(String(answered.author), "reply");
  notify.delete(String(req.user._id));
  await Notification.create(
    [...notify].map(([user, type]) => ({
      user, type, actor: req.user._id, post: id, comment: comment._id,
    }))
  );
  await comment.populate("author", AUTHOR_FIELDS);
  res.status(201).json({ ...show(comment), replies: [] });
};

export const updateComment = async (req, res) => {
  const comment = await Comment.findOne({ _id: req.valid.id, deletedAt: null });
  if (!comment) return res.status(404).json({ message: "Comment not found" });
  if (!comment.author.equals(req.user._id)) return res.status(403).json({ message: "Not authorized" });
  comment.set({ text: req.valid.text, editedAt: new Date() });
  await comment.save();
  await comment.populate("author", AUTHOR_FIELDS);
  res.json(show(comment));
};

export const deleteComment = async (req, res) => {
  const comment = await Comment.findOne({ _id: req.valid.id, deletedAt: null });
  if (!comment) return res.status(404).json({ message: "Comment not found" });
  if (!comment.author.equals(req.user._id)) return res.status(403).json({ message: "Not authorized" });
  await removeComment(comment);
  res.json({ message: "Comment deleted" });
};
