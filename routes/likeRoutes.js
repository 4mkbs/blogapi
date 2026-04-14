import express from "express";
import { togglePostLike, getPostLikeStatus } from "../controllers/likeController.js";
import { protect, optionalAuth } from "../middleware/authMiddleware.js";

const router = express.Router();

// Post like routes
router.post("/post/:id", protect, togglePostLike);
router.get("/post/:id/status", optionalAuth, getPostLikeStatus);

export default router;
