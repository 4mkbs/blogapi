import express from "express";
import {
  createMessage,
  deleteMessage,
  getMessages,
  markMessage,
} from "../controllers/messageController.js";
import { adminOnly, protect } from "../middleware/authMiddleware.js";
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
  .get(protect, adminOnly, validatePaging, getMessages);
router
  .route("/:id")
  .patch(protect, adminOnly, validateMessageUpdate, markMessage)
  .delete(protect, adminOnly, validateMessageId, deleteMessage);

export default router;
