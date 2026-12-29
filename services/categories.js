import Category from "../models/categoryModel.js";

/** Any name is allowed until an admin makes a list. A post may keep the category it has. */
export const isAllowedCategory = async (name, current) =>
  !name ||
  name === current ||
  Boolean(await Category.exists({ name })) ||
  !(await Category.exists({}));
