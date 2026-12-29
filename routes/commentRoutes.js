import express from "express";
import { deleteComment, updateComment } from "../controllers/commentController.js";
import { protect } from "../middleware/authMiddleware.js";
import { validateCommentId, validateCommentUpdate } from "../middleware/validate.js";

const router = express.Router();

router
  .route("/:id")
  .put(protect, validateCommentUpdate, updateComment)
  .delete(protect, validateCommentId, deleteComment);

export default router;
