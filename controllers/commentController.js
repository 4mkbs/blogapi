import Comment from "../models/commentModel.js";
import Post from "../models/postModel.js";

// GET /api/posts/:postId/comments — list comments for a post (with nested replies)
export const getComments = async (req, res) => {
  try {
    const { postId } = req.params;

    // Get all comments for the post
    const comments = await Comment.find({ post: postId })
      .sort({ createdAt: -1 })
      .populate("author", "name username avatar");

    // Organize into tree: top-level comments with nested replies
    const topLevel = [];
    const repliesMap = {};

    comments.forEach((c) => {
      const comment = c.toObject();
      comment.replies = [];
      if (!comment.parentComment) {
        topLevel.push(comment);
      } else {
        const parentId = comment.parentComment.toString();
        if (!repliesMap[parentId]) repliesMap[parentId] = [];
        repliesMap[parentId].push(comment);
      }
    });

    // Attach replies to their parents
    topLevel.forEach((comment) => {
      comment.replies = repliesMap[comment._id.toString()] || [];
      // Sort replies oldest first
      comment.replies.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
    });

    res.json(topLevel);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// POST /api/posts/:postId/comments — create comment
export const createComment = async (req, res) => {
  try {
    const { postId } = req.params;
    const { content, parentComment } = req.body;

    if (!content || !content.trim()) {
      return res.status(400).json({ message: "Content is required" });
    }

    // Verify post exists
    const post = await Post.findById(postId);
    if (!post) return res.status(404).json({ message: "Post not found" });

    // If replying, verify parent comment exists
    if (parentComment) {
      const parent = await Comment.findById(parentComment);
      if (!parent) return res.status(404).json({ message: "Parent comment not found" });
    }

    const comment = await Comment.create({
      post: postId,
      author: req.user._id,
      content: content.trim(),
      parentComment: parentComment || null,
    });

    // Increment post comments count
    await Post.findByIdAndUpdate(postId, { $inc: { commentsCount: 1 } });

    const populated = await Comment.findById(comment._id).populate(
      "author",
      "name username avatar"
    );

    res.status(201).json(populated);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// PUT /api/comments/:id — edit own comment
export const updateComment = async (req, res) => {
  try {
    const comment = await Comment.findById(req.params.id);
    if (!comment) return res.status(404).json({ message: "Comment not found" });
    if (comment.author.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: "Not authorized" });
    }

    const { content } = req.body;
    if (!content || !content.trim()) {
      return res.status(400).json({ message: "Content is required" });
    }

    comment.content = content.trim();
    await comment.save();

    const populated = await Comment.findById(comment._id).populate(
      "author",
      "name username avatar"
    );

    res.json(populated);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// DELETE /api/comments/:id — delete own comment
export const deleteComment = async (req, res) => {
  try {
    const comment = await Comment.findById(req.params.id);
    if (!comment) return res.status(404).json({ message: "Comment not found" });
    if (comment.author.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: "Not authorized" });
    }

    const postId = comment.post;

    // Count this comment + its replies
    const replyCount = await Comment.countDocuments({ parentComment: comment._id });

    // Delete replies too
    await Comment.deleteMany({ parentComment: comment._id });
    await comment.deleteOne();

    // Decrement post comments count
    await Post.findByIdAndUpdate(postId, {
      $inc: { commentsCount: -(1 + replyCount) },
    });

    res.json({ message: "Comment deleted" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
