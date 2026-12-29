import express from "express";
import { uploadPicture } from "../controllers/mediaController.js";
import { protect, requireVerified } from "../middleware/authMiddleware.js";
import { uploadLimiter } from "../middleware/rateLimit.js";

const router = express.Router();

// Vercel refuses requests over 4.5 MB
router.post(
  "/",
  protect,
  requireVerified,
  uploadLimiter,
  express.raw({ type: "image/*", limit: "4mb" }),
  uploadPicture
);

// Only for pictures kept in a local folder
router.use("/files", (req, res, next) => {
  if (!process.env.UPLOAD_DIR) return next();
  express.static(process.env.UPLOAD_DIR, {
    index: false,
    setHeaders: (response) => response.set("X-Content-Type-Options", "nosniff"),
  })(req, res, next);
});

export default router;
