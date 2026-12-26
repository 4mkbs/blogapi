import express from "express";
import {
  registerUser,
  loginUser,
  getProfile,
  updateProfile,
} from "../controllers/userController.js";
import { protect } from "../middleware/authMiddleware.js";

import { authLimiter } from "../middleware/rateLimit.js";
import {
  validateLogin,
  validateProfile,
  validateRegister,
} from "../middleware/validate.js";

const router = express.Router();

router.post("/register", authLimiter, validateRegister, registerUser);
router.post("/login", authLimiter, validateLogin, loginUser);
router.get("/profile", protect, getProfile);
router.put("/profile", protect, validateProfile, updateProfile);

export default router;
