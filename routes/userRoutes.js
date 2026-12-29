import express from "express";
import {
  registerUser,
  loginUser,
  logoutUser,
  refresh,
  getProfile,
  updateProfile,
} from "../controllers/userController.js";
import {
  changePassword,
  deleteAccount,
  forgotPassword,
  resendVerification,
  resetPassword,
  verifyEmail,
} from "../controllers/accountController.js";
import { getAuthor } from "../controllers/followController.js";
import { protect } from "../middleware/authMiddleware.js";

import {
  accountLimiter,
  authLimiter,
  emailLimiter,
  inboxLimiter,
  registerLimiter,
} from "../middleware/rateLimit.js";
import { rejectUntrustedOrigin, requireTrustedOrigin } from "../middleware/verifyOrigin.js";
import {
  validateAccountDelete,
  validateEmail,
  validateLogin,
  validatePasswordChange,
  validateProfile,
  validateRegister,
  validateReset,
  validateToken,
  validateUserId,
} from "../middleware/validate.js";

const router = express.Router();

router.post("/register", authLimiter, rejectUntrustedOrigin, validateRegister, registerLimiter, registerUser);
router.post("/login", authLimiter, rejectUntrustedOrigin, validateLogin, accountLimiter, loginUser);
router.post("/refresh", requireTrustedOrigin, refresh);
router.post("/logout", requireTrustedOrigin, logoutUser);
router.get("/profile", protect, getProfile);
router.get("/:id/public", validateUserId, getAuthor);
// Passwords can be guessed here too, so these share the sign-in limit
router.put("/password", protect, authLimiter, validatePasswordChange, changePassword);
router.delete("/me", protect, authLimiter, validateAccountDelete, deleteAccount);
router.post("/password/forgot", validateEmail, emailLimiter, inboxLimiter, forgotPassword);
router.post("/password/reset", authLimiter, validateReset, resetPassword);
router.post("/verify", authLimiter, validateToken, verifyEmail);
router.post("/verify/resend", protect, emailLimiter, inboxLimiter, resendVerification);
router.put("/profile", protect, validateProfile, updateProfile);

export default router;
