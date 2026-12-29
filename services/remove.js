import Comment from "../models/commentModel.js";
import Notification from "../models/notificationModel.js";
import Post from "../models/postModel.js";
import Reaction from "../models/reactionModel.js";

/** Removes posts and everything that belongs to them. The posts go last, so it can be repeated. */
export const removePosts = async (ids) => {
  const post = { $in: ids };
  await Promise.all([Comment, Reaction, Notification].map((model) => model.deleteMany({ post })));
  await Post.deleteMany({ _id: post });
};

/** Removes a comment. With replies it stays as an empty "deleted" comment. */
export const removeComment = async (comment) => {
  await Notification.deleteMany({ comment: comment._id });
  if (await Comment.exists({ parent: comment._id })) {
    await comment.updateOne({ $set: { deletedAt: new Date() }, $unset: { text: 1 } });
    return;
  }
  await comment.deleteOne();
  if (comment.parent && !(await Comment.exists({ parent: comment.parent }))) {
    await Comment.deleteOne({ _id: comment.parent, deletedAt: { $ne: null } });
  }
};
