import express from "express";
import { getTags, searchTags, getTagBySlug } from "../controllers/tagController.js";

const router = express.Router();

router.get("/", getTags);
router.get("/search", searchTags);
router.get("/:slug", getTagBySlug);

export default router;
