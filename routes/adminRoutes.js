import express from "express";
import {
  addCategory,
  deleteCategory,
  deleteComment,
  getCategories,
  getPosts,
  getUsers,
  renameCategory,
  setPostHidden,
  updateUser,
} from "../controllers/adminController.js";
import { getReports, resolveReport } from "../controllers/reportController.js";
import { protect, requireRole } from "../middleware/authMiddleware.js";
import {
  validateAdminPosts,
  validateAdminUsers,
  validateCategory,
  validateCategoryUpdate,
  validateId,
  validatePaging,
  validatePostHidden,
  validateUserUpdate,
} from "../middleware/validate.js";

const router = express.Router();

router.use(protect, requireRole("editor"));

router.get("/reports", validatePaging, getReports);
router.post("/reports/:id/resolve", validateId, resolveReport);
router.get("/posts", validateAdminPosts, getPosts);
router.patch("/posts/:id", validatePostHidden, setPostHidden);
router.delete("/comments/:id", validateId, deleteComment);
router.route("/categories").get(getCategories).post(validateCategory, addCategory);
router
  .route("/categories/:id")
  .put(validateCategoryUpdate, renameCategory)
  .delete(validateId, deleteCategory);

router.get("/users", requireRole("admin"), validateAdminUsers, getUsers);
router.patch("/users/:id", requireRole("admin"), validateUserUpdate, updateUser);

export default router;
