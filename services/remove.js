import Comment from "../models/commentModel.js";
import Follow from "../models/followModel.js";
import Notification from "../models/notificationModel.js";
import Post from "../models/postModel.js";
import Reaction from "../models/reactionModel.js";
import Report from "../models/reportModel.js";
import Session from "../models/sessionModel.js";
import Token from "../models/tokenModel.js";
import User from "../models/userModel.js";
import View from "../models/viewModel.js";
import { removeUnused, removeUploadsOf, uploadsIn } from "./uploads.js";

/** Removes posts and everything that belongs to them. The posts go after the rest, so it can be repeated. */
export const removePosts = async (ids) => {
  const post = { $in: ids };
  const comments = await Comment.distinct("_id", { post });
  const uploads = await uploadsIn(await Post.find({ _id: post }).select("author coverImage content"));
  await Report.deleteMany({ target: { $in: [...ids, ...comments] } });
  await Promise.all([Comment, Reaction, Notification, View].map((model) => model.deleteMany({ post })));
  await Post.deleteMany({ _id: post });
  await removeUnused(uploads);
};

/** Removes a comment. With replies it stays as an empty "deleted" comment. */
export const removeComment = async (comment) => {
  await Promise.all([
    Notification.deleteMany({ comment: comment._id }),
    Report.deleteMany({ target: comment._id }),
  ]);
  if (await Comment.exists({ parent: comment._id })) {
    await comment.updateOne({ $set: { deletedAt: new Date() }, $unset: { text: 1 } });
    return;
  }
  await comment.deleteOne();
  if (comment.parent && !(await Comment.exists({ parent: comment.parent }))) {
    await Comment.deleteOne({ _id: comment.parent, deletedAt: { $ne: null } });
  }
};

/** Removes a person and everything they made. The account goes last, so it can be repeated. */
export const removeUser = async (user) => {
  await removePosts(await Post.distinct("_id", { author: user }));
  // One at a time: removing a reply can also remove the comment above it
  for (const comment of await Comment.find({ author: user, deletedAt: null })) {
    await removeComment(comment);
  }
  await Promise.all([
    Reaction.deleteMany({ user }),
    Follow.deleteMany({ $or: [{ follower: user }, { type: "author", target: String(user) }] }),
    Notification.deleteMany({ $or: [{ user }, { actor: user }] }),
    Report.deleteMany({ reporter: user }),
    Session.deleteMany({ user }),
    Token.deleteMany({ user }),
  ]);
  await removeUploadsOf(user);
  await User.deleteOne({ _id: user });
};
