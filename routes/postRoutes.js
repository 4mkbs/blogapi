import express from "express";
import {
  createPost,
  getPosts,
  getMyPosts,
  getMyPost,
  getCategories,
  getPost,
  getPostBySlug,
  getRelatedPosts,
  updatePost,
  deletePost,
} from "../controllers/postController.js";
import { protect } from "../middleware/authMiddleware.js";

import {
  validateCreatePost,
  validateMyPosts,
  validatePostId,
  validatePostQuery,
  validateUpdatePost,
} from "../middleware/validate.js";

const router = express.Router();

router
  .route("/")
  .get(validatePostQuery, getPosts)
  .post(protect, validateCreatePost, createPost);
router.get("/categories", getCategories);
router.get("/mine", protect, validateMyPosts, getMyPosts);
router.get("/mine/:id", protect, validatePostId, getMyPost);
router.get("/slug/:slug", getPostBySlug);
router.get("/:id/related", validatePostId, getRelatedPosts);
router
  .route("/:id")
  .get(validatePostId, getPost)
  .put(protect, validateUpdatePost, updatePost)
  .delete(protect, validatePostId, deletePost);

export default router;
