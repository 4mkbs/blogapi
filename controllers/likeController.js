import Like from "../models/likeModel.js";
import Post from "../models/postModel.js";
import Comment from "../models/commentModel.js";

// POST /api/posts/:id/like — toggle like on a post
export const togglePostLike = async (req, res) => {
  try {
    const postId = req.params.id;
    const userId = req.user._id;

    const post = await Post.findById(postId);
    if (!post) return res.status(404).json({ message: "Post not found" });

    const existing = await Like.findOne({
      user: userId,
      targetType: "Post",
      targetId: postId,
    });

    if (existing) {
      // Unlike
      await existing.deleteOne();
      await Post.findByIdAndUpdate(postId, { $inc: { likesCount: -1 } });
      res.json({ liked: false, likesCount: Math.max(0, (post.likesCount || 1) - 1) });
    } else {
      // Like
      await Like.create({ user: userId, targetType: "Post", targetId: postId });
      await Post.findByIdAndUpdate(postId, { $inc: { likesCount: 1 } });
      res.json({ liked: true, likesCount: (post.likesCount || 0) + 1 });
    }
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// POST /api/comments/:id/like — toggle like on a comment
export const toggleCommentLike = async (req, res) => {
  try {
    const commentId = req.params.id;
    const userId = req.user._id;

    const comment = await Comment.findById(commentId);
    if (!comment) return res.status(404).json({ message: "Comment not found" });

    const existing = await Like.findOne({
      user: userId,
      targetType: "Comment",
      targetId: commentId,
    });

    if (existing) {
      await existing.deleteOne();
      await Comment.findByIdAndUpdate(commentId, { $inc: { likesCount: -1 } });
      res.json({ liked: false, likesCount: Math.max(0, (comment.likesCount || 1) - 1) });
    } else {
      await Like.create({ user: userId, targetType: "Comment", targetId: commentId });
      await Comment.findByIdAndUpdate(commentId, { $inc: { likesCount: 1 } });
      res.json({ liked: true, likesCount: (comment.likesCount || 0) + 1 });
    }
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// GET /api/posts/:id/like/status — check if current user liked
export const getPostLikeStatus = async (req, res) => {
  try {
    if (!req.user) return res.json({ liked: false });

    const existing = await Like.findOne({
      user: req.user._id,
      targetType: "Post",
      targetId: req.params.id,
    });

    res.json({ liked: !!existing });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
