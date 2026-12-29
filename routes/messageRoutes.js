import express from "express";
import {
  createMessage,
  deleteMessage,
  getMessages,
  markMessage,
} from "../controllers/messageController.js";
import { protect, requireRole } from "../middleware/authMiddleware.js";
import { messageLimiter } from "../middleware/rateLimit.js";
import {
  validateMessage,
  validateMessageId,
  validateMessageUpdate,
  validatePaging,
} from "../middleware/validate.js";

const router = express.Router();

router
  .route("/")
  // Validation first, so a typing mistake does not use up the limit
  .post(validateMessage, messageLimiter, createMessage)
  .get(protect, requireRole("admin"), validatePaging, getMessages);
router
  .route("/:id")
  .patch(protect, requireRole("admin"), validateMessageUpdate, markMessage)
  .delete(protect, requireRole("admin"), validateMessageId, deleteMessage);

export default router;
