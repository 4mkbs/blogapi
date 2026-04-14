import express from "express";
import {
  getComments,
  createComment,
  updateComment,
  deleteComment,
} from "../controllers/commentController.js";
import { toggleCommentLike } from "../controllers/likeController.js";
import { protect } from "../middleware/authMiddleware.js";

const router = express.Router();

// Post-scoped comment routes
router.get("/post/:postId", getComments);
router.post("/post/:postId", protect, createComment);

// Individual comment routes
router.put("/:id", protect, updateComment);
router.delete("/:id", protect, deleteComment);

// Comment like
router.post("/:id/like", protect, toggleCommentLike);

export default router;
