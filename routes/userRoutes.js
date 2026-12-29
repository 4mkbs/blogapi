import express from "express";
import {
  registerUser,
  loginUser,
  logoutUser,
  refresh,
  getProfile,
  updateProfile,
} from "../controllers/userController.js";
import { getAuthor } from "../controllers/followController.js";
import { protect } from "../middleware/authMiddleware.js";

import { authLimiter } from "../middleware/rateLimit.js";
import { rejectUntrustedOrigin, requireTrustedOrigin } from "../middleware/verifyOrigin.js";
import {
  validateLogin,
  validateProfile,
  validateRegister,
  validateUserId,
} from "../middleware/validate.js";

const router = express.Router();

router.post("/register", authLimiter, rejectUntrustedOrigin, validateRegister, registerUser);
router.post("/login", authLimiter, rejectUntrustedOrigin, validateLogin, loginUser);
router.post("/refresh", requireTrustedOrigin, refresh);
router.post("/logout", requireTrustedOrigin, logoutUser);
router.get("/profile", protect, getProfile);
router.get("/:id/public", validateUserId, getAuthor);
router.put("/profile", protect, validateProfile, updateProfile);

export default router;
