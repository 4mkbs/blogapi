import express from "express";
import {
  registerUser,
  loginUser,
  getProfile,
  updateProfile,
  getPublicProfile,
} from "../controllers/userController.js";
import { toggleFollow, getFollowers, getFollowing, getFollowStatus } from "../controllers/followController.js";
import { protect, optionalAuth } from "../middleware/authMiddleware.js";

const router = express.Router();

router.post("/register", registerUser);
router.post("/login", loginUser);
router.get("/profile", protect, getProfile);
router.put("/profile", protect, updateProfile);

// Public profile
router.get("/:username", getPublicProfile);

// Follow routes
router.post("/:id/follow", protect, toggleFollow);
router.get("/:id/followers", getFollowers);
router.get("/:id/following", getFollowing);
router.get("/:id/follow/status", optionalAuth, getFollowStatus);

export default router;
