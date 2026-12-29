import express from "express";
import { follow, getFollows, unfollow } from "../controllers/followController.js";
import { protect } from "../middleware/authMiddleware.js";
import { validateFollow } from "../middleware/validate.js";

const router = express.Router();

router.get("/", protect, getFollows);
router
  .route("/:type/:target")
  .put(protect, validateFollow, follow)
  .delete(protect, validateFollow, unfollow);

export default router;
