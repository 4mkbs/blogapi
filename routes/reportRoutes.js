import express from "express";
import { createReport } from "../controllers/reportController.js";
import { protect } from "../middleware/authMiddleware.js";
import { reportLimiter } from "../middleware/rateLimit.js";
import { validateReport } from "../middleware/validate.js";

const router = express.Router();

router.post("/", protect, validateReport, reportLimiter, createReport);

export default router;
