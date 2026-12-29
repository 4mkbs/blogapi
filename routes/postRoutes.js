import express from "express";
import { getCategoryNames } from "../controllers/adminController.js";
import {
  createPost,
  getPosts,
  getMyPosts,
  getMyPost,
  getSeries,
  getFeed,
  getCategories,
  getPost,
  getPostBySlug,
  getRelatedPosts,
  updatePost,
  deletePost,
} from "../controllers/postController.js";
import { createComment, getComments } from "../controllers/commentController.js";
import {
  addReaction,
  getBookmarks,
  getReactions,
  removeReaction,
} from "../controllers/reactionController.js";
import { addView, getStats } from "../controllers/statsController.js";
import { optionalUser, protect, requireVerified } from "../middleware/authMiddleware.js";
import { commentLimiter, postLimiter, viewLimiter } from "../middleware/rateLimit.js";

import {
  validateCreatePost,
  validateComments,
  validateMyPosts,
  validateNewComment,
  validatePaging,
  validatePostId,
  validatePostQuery,
  validateReaction,
  validateUpdatePost,
} from "../middleware/validate.js";

const router = express.Router();

router
  .route("/")
  .get(validatePostQuery, getPosts)
  .post(protect, validateCreatePost, postLimiter, createPost);
// In use, for readers. The list authors choose from is /categories/list.
router.get("/categories", getCategories);
router.get("/categories/list", getCategoryNames);
router.get("/mine", protect, validateMyPosts, getMyPosts);
router.get("/mine/:id", protect, validatePostId, getMyPost);
router.get("/feed", protect, validatePaging, getFeed);
router.get("/bookmarks", protect, validatePaging, getBookmarks);
router.get("/stats", protect, getStats);
router.get("/slug/:slug", getPostBySlug);
router.get("/:id/related", validatePostId, getRelatedPosts);
router.get("/:id/series", validatePostId, getSeries);
router.post("/:id/view", validatePostId, viewLimiter, optionalUser, addView);
router
  .route("/:id/comments")
  .get(validateComments, getComments)
  .post(protect, requireVerified, validateNewComment, commentLimiter, createComment);
router.get("/:id/reactions", optionalUser, validatePostId, getReactions);
router
  .route("/:id/reactions/:type")
  .put(protect, validateReaction, addReaction)
  .delete(protect, validateReaction, removeReaction);
router
  .route("/:id")
  .get(validatePostId, getPost)
  .put(protect, validateUpdatePost, updatePost)
  .delete(protect, validatePostId, deletePost);

export default router;
