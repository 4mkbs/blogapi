import express from "express";
import {
  countUnread,
  getNotifications,
  markAllRead,
} from "../controllers/notificationController.js";
import { protect } from "../middleware/authMiddleware.js";
import { validatePaging } from "../middleware/validate.js";

const router = express.Router();

router.use(protect);
router.get("/", validatePaging, getNotifications);
router.get("/unread", countUnread);
router.post("/read", markAllRead);

export default router;
