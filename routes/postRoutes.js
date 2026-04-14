import express from "express";
import {
  createPost,
  getPosts,
  getPost,
  getPostBySlug,
  getRelatedPosts,
  updatePost,
  deletePost,
  getFeed,
  getPostsByUser,
} from "../controllers/postController.js";
import { protect, optionalAuth } from "../middleware/authMiddleware.js";

const router = express.Router();

router.route("/").get(getPosts).post(protect, createPost);
router.get("/feed", protect, getFeed);
router.get("/slug/:slug", optionalAuth, getPostBySlug);
router.get("/user/:username", getPostsByUser);
router.get("/:id/related", getRelatedPosts);
router
  .route("/:id")
  .get(optionalAuth, getPost)
  .put(protect, updatePost)
  .delete(protect, deletePost);

export default router;
